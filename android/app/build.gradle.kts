import groovy.json.JsonSlurper
import java.util.Properties

plugins { id("com.android.application") }

val web = rootDir.resolve("../web")
@Suppress("UNCHECKED_CAST")
val webVersion = (JsonSlurper().parse(web.resolve("package.json")) as Map<String, Any>)["version"] as String
// Signing data lives outside the repository.
val signing = Properties().apply {
    val f = File(System.getProperty("user.home"), ".config/foldchess/signing.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "wien.haberl.foldchess"
    compileSdk = 37
    defaultConfig {
        applicationId = "wien.haberl.foldchess"
        minSdk = 29
        targetSdk = 36
        versionName = webVersion
        versionCode = webVersion.split(".").map { it.toInt() }.let { (a, b, c) -> a * 10000 + b * 100 + c }
    }
    signingConfigs {
        if (signing.containsKey("storeFile")) create("release") {
            storeFile = file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("password")
            keyAlias = "foldchess"
            keyPassword = signing.getProperty("password")
        }
    }
    // Stockfish is a program, so it has to be unpacked as a file on install.
    packaging { jniLibs { useLegacyPackaging = true; keepDebugSymbols += "**/libstockfish.so" } }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
}

// The web build is the app's content; the service worker is not needed inside the APK.
val copyWeb = tasks.register<Sync>("copyWeb") {
    from(web.resolve("dist")) { exclude("sw.js", "workbox-*.js", "manifest.json", "registerSW.js") }
    into(layout.projectDirectory.dir("src/main/assets/www"))
    doFirst { check(web.resolve("dist/index.html").exists()) { "Run `npm run build` in web/ first." } }
}
val fetchStockfish = tasks.register<Exec>("fetchStockfish") { commandLine(rootDir.resolve("fetch-stockfish.sh").path) }
tasks.named("preBuild") { dependsOn(copyWeb, fetchStockfish) }

dependencies {
    implementation("androidx.activity:activity:1.11.0")
    implementation("androidx.core:core:1.17.0")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.window:window:1.5.1")
    implementation("androidx.window:window-java:1.5.1")
}
