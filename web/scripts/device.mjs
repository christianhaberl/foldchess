// Drives the debug APK on a device or emulator through the WebView's debugging port.
// adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>; node scripts/device.mjs "<expression>"
const [t] = await (await fetch('http://localhost:9333/json')).json();
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((ok) => (ws.onopen = ok));
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) { console.log(JSON.stringify(m.result.exceptionDetails ?? m.result.result.value, null, 1)); process.exit(0); } };
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], awaitPromise: true, returnByValue: true } }));
