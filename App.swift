import UIKit
import WebKit

let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
let saveURL = documents.appendingPathComponent("firered.sav")

// Serves the bundled page, the save file, and sprite sheets from infinitefusion.net (no CORS block)
final class Server: NSObject, WKURLSchemeHandler {
    private var live = Set<ObjectIdentifier>()

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        live.insert(id)
        let url = task.request.url!
        let path = String(url.path.dropFirst())
        func reply(_ data: Data?, _ status: Int, _ type: String) {
            guard live.remove(id) != nil else { return }
            let head = ["Content-Type": type, "Access-Control-Allow-Origin": "*"]
            task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: head)!)
            task.didReceive(data ?? Data())
            task.didFinish()
        }
        if path.hasPrefix("sprite/"), let n = Int(url.deletingPathExtension().lastPathComponent) {
            let remote = URL(string: "https://infinitefusion.net/customsprites/spritesheets/spritesheets_custom/\(n)/\(n).png")!
            URLSession.shared.dataTask(with: remote) { data, response, _ in
                let code = (response as? HTTPURLResponse)?.statusCode ?? 502
                DispatchQueue.main.async { reply(data, code, "image/png") }
            }.resume()
        } else {
            let file = path == "save.sav" ? saveURL : Bundle.main.bundleURL.appendingPathComponent("web/" + path)
            let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8"]
            let data = try? Data(contentsOf: file)
            reply(data, data == nil ? 404 : 200, types[file.pathExtension] ?? "application/octet-stream")
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task)) }
}

final class GameController: UIViewController, WKScriptMessageHandler {
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Server(), forURLScheme: "app")
        config.userContentController.add(self, name: "save")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let web = WKWebView(frame: .zero, configuration: config)
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor)])
        web.load(URLRequest(url: URL(string: "app://game/fusion.html")!))
    }

    // Keeps the previous save as a backup
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let text = message.body as? String, let data = Data(base64Encoded: text) else { return }
        let backup = documents.appendingPathComponent("firered-backup.sav")
        if let old = try? Data(contentsOf: saveURL) { try? old.write(to: backup, options: .atomic) }
        try? data.write(to: saveURL, options: .atomic)
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = GameController()
        window?.makeKeyAndVisible()
        return true
    }
}
