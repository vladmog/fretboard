import WebKit

final class WebHost: NSObject, WKURLSchemeHandler, WKNavigationDelegate, WKScriptMessageHandler {
    var webView: WKWebView!
    var onMessage: (([String:Any]) -> Void)?
    let root: URL
    init(root: URL) {
        self.root=root
        super.init()
        let config=WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback=[] // Local game prompts follow audio-input events too.
        #if os(iOS)
        config.allowsInlineMediaPlayback=true
        #endif
        if CommandLine.arguments.contains("--smoke-test") { config.websiteDataStore = .nonPersistent() }
        config.setURLSchemeHandler(self,forURLScheme:"fretboard")
        config.userContentController.add(self,name:"instrument")
        webView=WKWebView(frame:.zero,configuration:config)
        webView.navigationDelegate=self
        webView.isInspectable=true
        webView.load(URLRequest(url:URL(string:"fretboard://app/index.html")!))
    }
    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url=urlSchemeTask.request.url, url.host == "app" else { urlSchemeTask.didFailWithError(URLError(.badURL)); return }
        let file=root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path+"/"), let data=try? Data(contentsOf:file) else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let mime=["html":"text/html","js":"application/javascript","css":"text/css","json":"application/json","svg":"image/svg+xml","png":"image/png","wav":"audio/wav","m4a":"audio/mp4"]
        let response=HTTPURLResponse(url:url,statusCode:200,httpVersion:"HTTP/1.1",headerFields:[
            "Content-Type":mime[file.pathExtension] ?? "application/octet-stream",
            "Access-Control-Allow-Origin":"*",
            "Content-Security-Policy":"default-src 'self' fretboard:; script-src 'self' fretboard:; style-src 'self' fretboard: 'unsafe-inline'; img-src 'self' fretboard: data:; connect-src 'self' fretboard:; media-src 'self' fretboard: blob:; worker-src 'self' blob:"
        ])!
        urlSchemeTask.didReceive(response); urlSchemeTask.didReceive(data); urlSchemeTask.didFinish()
    }
    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.scheme == "fretboard" && action.request.url?.host == "app" ? .allow : .cancel)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.host == "app", let data=message.body as? [String:Any] else { return }
        onMessage?(data)
    }
    func send(_ data: [String:Any]) {
        guard let encoded=try? JSONSerialization.data(withJSONObject:data), let json=String(data:encoded,encoding:.utf8) else { return }
        webView.evaluateJavaScript("document.dispatchEvent(new CustomEvent('fretboard-instrument', {detail: \(json)}))",completionHandler:nil)
    }
}
