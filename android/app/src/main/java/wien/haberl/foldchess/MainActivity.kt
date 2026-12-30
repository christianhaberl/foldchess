package wien.haberl.foldchess

import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.util.Consumer
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.window.java.layout.WindowInfoTrackerCallbackAdapter
import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import androidx.window.layout.WindowLayoutInfo
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors

/** Hosts the bundled web game and tells it where the hinge is and how the device is folded. */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var tracker: WindowInfoTrackerCallbackAdapter
    private val onLayout = Consumer<WindowLayoutInfo> { info ->
        fold = info.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
        pushFold()
    }
    private var fold: FoldingFeature? = null
    private var insets = "0,0,0,0"
    private var ready = false
    private var engine: Process? = null
    private val toEngine = Executors.newSingleThreadExecutor()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // Android 15 and later draw behind transparent bars anyway.
        @Suppress("DEPRECATION")
        if (android.os.Build.VERSION.SDK_INT < 35) { window.statusBarColor = 0; window.navigationBarColor = 0 }
        // Ask for the panel's full 120 Hz; the system still lowers the rate while nothing moves.
        window.attributes = window.attributes.apply {
            @Suppress("DEPRECATION")
            preferredRefreshRate = windowManager.defaultDisplay.supportedModes.maxOf { it.refreshRate }
        }
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this).apply {
            setBackgroundColor(getColor(R.color.bg))
            overScrollMode = WebView.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = false
            settings.textZoom = 100
            addJavascriptInterface(Bridge(), "FoldNative")
        }
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/") { path -> WebViewAssetLoader.AssetsPathHandler(this).handle("www/" + path.ifEmpty { "index.html" }) }
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = assets.shouldInterceptRequest(request.url)
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != HOST
        }
        setContentView(web, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        ViewCompat.setOnApplyWindowInsetsListener(web) { _, all ->
            val i = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val d = resources.displayMetrics.density
            insets = String.format(Locale.ROOT, "%.2f,%.2f,%.2f,%.2f", i.top / d, i.right / d, i.bottom / d, i.left / d)
            js("window.__insets&&window.__insets($insets)")
            WindowInsetsCompat.CONSUMED
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() =
                web.evaluateJavascript("!!(window.__back&&window.__back())") { if (it != "true") moveTaskToBack(true) }
        })
        tracker = WindowInfoTrackerCallbackAdapter(WindowInfoTracker.getOrCreate(this))
        web.loadUrl("https://$HOST/index.html")
    }

    override fun onStart() { super.onStart(); tracker.addWindowLayoutInfoListener(this, mainExecutor, onLayout) }
    override fun onStop() { tracker.removeWindowLayoutInfoListener(onLayout); super.onStop() }
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { web.onPause(); super.onPause() }
    override fun onDestroy() { engine?.destroy(); toEngine.shutdown(); web.destroy(); super.onDestroy() }

    private fun js(code: String) { if (ready) web.evaluateJavascript(code, null) }

    /** The WebView fills the window, so window pixels divided by density are the page's CSS pixels. */
    private fun pushFold() {
        val f = fold
        val arg = if (f == null) "null" else {
            val d = resources.displayMetrics.density
            val vertical = f.orientation == FoldingFeature.Orientation.VERTICAL
            val a = (if (vertical) f.bounds.left else f.bounds.top) / d
            val b = (if (vertical) f.bounds.right else f.bounds.bottom) / d
            String.format(Locale.ROOT, "{axis:'%s',half:%b,start:%.2f,end:%.2f}", if (vertical) "vertical" else "horizontal", f.state == FoldingFeature.State.HALF_OPENED, a, b)
        }
        js("window.__fold&&window.__fold($arg)")
    }

    /** Starts Stockfish from the app's native library folder and passes its answers to the page. */
    private fun startEngine(): Boolean {
        engine?.destroy()
        val file = File(applicationInfo.nativeLibraryDir, "libstockfish.so")
        if (!file.canExecute()) return false
        val p = try { ProcessBuilder(file.path).redirectErrorStream(true).start() } catch (_: java.io.IOException) { return false }
        engine = p
        Thread({
            try {
                p.inputStream.bufferedReader().forEachLine { l ->
                    // The page only needs handshakes, scored lines and the result.
                    if (l == "uciok" || l == "readyok" || l.startsWith("bestmove") || (l.startsWith("info") && " pv " in l))
                        runOnUiThread { if (engine === p) web.evaluateJavascript("window.__uci&&window.__uci(${JSONObject.quote(l)})", null) }
                }
            } catch (_: java.io.IOException) { /* the process was ended */ }
        }, "stockfish-out").start()
        return true
    }

    private inner class Bridge {
        @JavascriptInterface fun uciStart(): Boolean = startEngine()
        @JavascriptInterface fun cores(): Int = Runtime.getRuntime().availableProcessors()
        @JavascriptInterface fun uciSend(line: String) = toEngine.execute {
            try { engine?.outputStream?.run { write((line + "\n").toByteArray()); flush() } } catch (_: java.io.IOException) { }
        }

        @JavascriptInterface fun ready() = runOnUiThread {
            ready = true
            js("window.__insets($insets)")
            pushFold()
        }

        @JavascriptInterface fun haptic(kind: String) = runOnUiThread {
            val r = android.os.Build.VERSION.SDK_INT >= 30
            web.performHapticFeedback(when (kind) {
                "move" -> HapticFeedbackConstants.CLOCK_TICK
                "bad" -> if (r) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
                else -> if (r) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
            })
        }

        @JavascriptInterface fun keepAwake(on: Boolean) = runOnUiThread {
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        @JavascriptInterface fun share(text: String) = runOnUiThread {
            startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))
        }

        @JavascriptInterface fun bars(dark: Boolean) = runOnUiThread {
            WindowCompat.getInsetsController(window, web).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
        }
    }

    private companion object { const val HOST = WebViewAssetLoader.DEFAULT_DOMAIN }
}
