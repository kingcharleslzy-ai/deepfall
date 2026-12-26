import AppKit
import AVFoundation
import CryptoKit
import IOKit

// Install, account and permission state behind the onboarding cards. The key
// check, permission polling and hidden main menu follow Freefall (MIT, see
// third-party/LICENSE.Freefall): KeyCheck.swift, PermissionsModel, main.swift.
final class Setup: ObservableObject {
    enum Install: Equatable { case idle, running, done, failed(String) }
    enum Key: Equatable { case none, checking, saved, rejected(String) }
    static let service = "app.deepfall.api-key"
    // One model company, or one side of Kimi's membership (two addresses, two kinds of key): its keychain
    // item, its free list-models check and its pages. The model's own name comes from the host.
    struct Vendor {
        let id, name, company, list, about: String
        let links: [(title: String, url: String)]
        var header = "Authorization"
        // The id the host knows: both Kimi sides are one choice.
        var maker: String { id == "kimi-intl" ? "kimi" : id }
        var side: String { id == "kimi-intl" ? tr("海外") : tr("国内") }
        var item: String { id == "deepseek" ? Setup.service : Setup.service + "." + id }
    }
    // The user's own companies, then the invite trial where there is one, then the user's own address.
    static var vendors: [Vendor] { own + (trial.map { [$0] } ?? []) + [custom] }
    static var own: [Vendor] { [
        Vendor(id: "deepseek", name: "DeepSeek", company: "DeepSeek", list: "https://api.deepseek.com/models",
               about: tr("默认用它，花得最少。填 DeepSeek 平台的 Key，或者直接用本机日常 DSH 的登录。"),
               links: [(tr("去 DeepSeek 平台拿 Key"), "https://platform.deepseek.com/api_keys")]),
        Vendor(id: "openai", name: "GPT", company: "OpenAI", list: "https://api.openai.com/v1/models",
               about: tr("用你自己的 OpenAI Key，用多少付多少。ChatGPT 会员不带 Key，要在平台上另建一把。"),
               links: [(tr("去 OpenAI 平台拿 Key"), "https://platform.openai.com/api-keys")]),
        Vendor(id: "gemini", name: "Gemini", company: "Google", list: "https://generativelanguage.googleapis.com/v1beta/models",
               about: tr("用你自己的 Google Key，用多少付多少。Google AI 会员每月送额度，先领再建 Key。免费额度的 Key，Google 可能会看你发去的截图，也会拿去改进产品。"),
               links: [(tr("领每月送的额度"), "https://aistudio.google.com/prompts/new_chat?dialog=gdp-claim-credits"), (tr("去建一把 Key"), "https://aistudio.google.com/apikey")],
               header: "x-goog-api-key"),
        Vendor(id: "kimi", name: "Kimi", company: "Kimi", list: "https://api.kimi.com/coding/v1/models",
               about: tr("用 Kimi 会员自带的 Key，算在会员额度里。"), links: [(tr("去 Kimi 会员页拿 Key"), "https://www.kimi.com/code/console")]),
        Vendor(id: "kimi-intl", name: "Kimi", company: "Kimi", list: "https://api.kimi.ai/coding/v1/models",
               about: tr("用 Kimi 会员自带的 Key，算在会员额度里。"), links: [(tr("去 Kimi 会员页拿 Key"), "https://www.kimi.ai/code/console")])] }
    // The trial's relay, named in official packages alone: without it nothing of the trial shows and a stored pass is not asked for.
    // Its pass takes the key's place everywhere here, and its `list` trades an invite code for one.
    static let relay = (Bundle.main.object(forInfoDictionaryKey: "DeepfallTrialURL") as? String).flatMap { $0.hasPrefix("https://") ? $0 : nil }
    static var trial: Vendor? { relay.map {
        Vendor(id: "trial", name: tr("试用"), company: "", list: $0 + "/v1/trial/redeem",
               about: tr("试用时，截图、指令和录音会先经过 Deepfall 的中转服务器，再发给 OpenAI。中转只记用量，不留内容。"), links: [(tr("了解详情"), $0 + "/privacy")])
    } }
    // An address of the user's own, kept in one keychain item with its key: "dialect address model key". Settings alone offers it.
    static var custom: Vendor {
        Vendor(id: "custom", name: tr("自己填"), company: "", list: "",
               about: tr("接别家兼容 OpenAI 的模型，或者自己电脑上跑的。截图和指令发到你填的这个地址。它不带语音识别：连了 DeepSeek，说话的录音就发给 DeepSeek 识别；没连就先打字。"), links: [])
    }
    // The onboarding offers it outside the regions OpenAI leaves out; the settings always do.
    static let invites = relay != nil && !["CN", "HK", "MO"].contains(Locale.current.region?.identifier ?? "")
    static let support = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Deepfall")
    // The plugin in the profile the login item names, else the default one.
    static var plugin: String { (agent["DEEPFALL_HOME"] ?? support.appendingPathComponent("home").path) + "/profiles/deepfall/node_modules/dsh-flash-control" }
    static var tool: String { plugin + "/bin/deepfall" }
    static func build(_ info: [String: Any]?) -> Int { Int(info?["CFBundleVersion"] as? String ?? "") ?? 0 }
    static let ownBuild = build(Bundle.main.infoDictionary)
    // 0.14.0 and earlier carry the panel as lib/Deepfall.app.
    static var pluginBuild: Int {
        ["lib/panel-bundle", "lib/Deepfall.app"].map { build(NSDictionary(contentsOfFile: plugin + "/" + $0 + "/Contents/Info.plist") as? [String: Any]) }.first { $0 > 0 } ?? 0
    }
    // An installed Deepfall.app in an Applications folder, with its checked package.
    static var packed: Bool {
        let files = (try? FileManager.default.contentsOfDirectory(atPath: Bundle.main.resourcePath ?? "")) ?? []
        return ["/Applications", NSHomeDirectory() + "/Applications"].contains((Bundle.main.bundlePath as NSString).deletingLastPathComponent)
            && files.contains("SHA256SUMS") && files.contains { $0.hasPrefix("dsh-flash-control-") && $0.hasSuffix(".tgz") }
    }
    // Newer than the plugin it would wake: it upgrades the plugin first, or offers a retry after
    // a failure. An upgrade to this build whose new panel never reported back (upgrade.to still
    // set, the plugin of this build or unreadable) opens the same window to recover.
    static var upgradable: Bool {
        let installed = pluginBuild
        return packed && (installed > 0 && ownBuild > installed
            || UserDefaults.standard.integer(forKey: "upgrade.to") == ownBuild && [0, ownBuild].contains(installed))
    }
    static var loginDisabled: Bool { Settings.output("/bin/launchctl", ["print-disabled", "gui/\(getuid())"]).contains("\"app.deepfall.host\" => disabled") }
    static let daily = (ProcessInfo.processInfo.environment["DAILY_DSH_HOME"] ?? NSHomeDirectory() + "/.dsh") + "/.credentials.yaml"

    // Started by the host through its pipe: installed, and the host answers permission questions.
    let bridged: Bool
    var emit: (String, String?) -> Void = { _, _ in }
    // The same with a number the answer carries.
    var ask: (String, String, String) -> Void = { _, _, _ in }
    var pickHotkey: (Int) -> Void = { _ in }
    var tryPrompt: (String) -> Void = { _ in }
    var installed: (Bool) -> Void = { _ in }
    // Just before the host is restarted from the login item: the microphone closes.
    var restarting: () -> Void = {}
    var hotkeys = [String]()
    @Published var install: Install
    @Published var progress = 0.0
    @Published var step = ""
    // Seconds the running install has taken, shown beside its step.
    @Published var elapsed = 0
    // Vendor ids with a key in the keychain, and those stored since the host started, which it reads only at its next start.
    @Published var saved = Set<String>()
    @Published var fresh = Set<String>()
    // A check under way or refused, by vendor id; a refused replacement leaves the stored key as it is.
    @Published var checks = [String: Key]()
    // The latest check of each vendor id: an earlier one, or one from before its key was deleted, saves nothing.
    private var asking = [String: Int]()
    func key(_ v: Vendor) -> Key { checks[v.id] ?? (saved.contains(v.id) ? .saved : .none) }
    // The host's last `state`. Without `models` it is an older host, which knows DeepSeek only.
    @Published var host = [String: Any]() { didSet { tell() } }
    var models: [[String: Any]]? { host["models"] as? [[String: Any]] }
    var vendor: String? { host["vendor"] as? String }
    // The same by vendor id: the host still holds the Kimi key it started with, whichever side was stored since.
    var using: String? { vendor == "kimi" && startedAbroad ? "kimi-intl" : vendor }
    private var startedAbroad = false
    var older: Bool { !host.isEmpty && models == nil }
    func ready(_ maker: String) -> Bool { models?.contains { $0["id"] as? String == maker && $0["ready"] as? Bool == true } ?? false }
    func model(_ maker: String?) -> String? { models?.first { $0["id"] as? String == maker }?["name"] as? String }
    // The vendor picked here, kept until the host works with it: during onboarding there may be no host
    // yet, and one without its key cannot be used before the next start.
    @Published var wanted = UserDefaults.standard.string(forKey: "model.wanted") {
        didSet { UserDefaults.standard.set(wanted, forKey: "model.wanted") }
    }
    private var told: String?
    private func tell() {
        guard let wanted else { return }
        if vendor == wanted { self.wanted = nil }
        // Once per pick: a host that stays with another vendor is not asked again with each answer.
        else if told != wanted { send(wanted) }
    }
    // Every pick goes out, whatever the host last said: it may still be on its way to the one before, and the last one holds.
    func pick(_ maker: String) { if maker != "trial" { forgo() }; if maker != "custom" { untry() }; told = nil; wanted = maker; send(maker) }
    // Skipped, gone back or another company picked while a code is still being checked: a late yes changes nothing.
    func forgo() { if checks["trial"] == .checking { asking["trial", default: 0] += 1; checks["trial"] = nil } }
    func untry() { if trying != nil { trying = nil; checks["custom"] = nil } }
    // The trial also before the host has its pass, and the user's own address: whoever has one is on it, never on another key meanwhile.
    private func send(_ maker: String) { if ready(maker) || ["trial", "custom"].contains(maker) && connected(maker) { told = maker; emit("model", maker) } }
    // The vendor on show, and Kimi's side of it. Empty: the host could not read which was picked, so none is shown as picked.
    @Published var abroad = false
    var maker: String { older ? "deepseek" : wanted ?? vendor ?? (host["trial"] is [String: Any] ? "trial" : "deepseek") }
    var shown: Vendor { Setup.vendors.first { $0.id == (maker == "kimi" && abroad ? "kimi-intl" : maker) } ?? Setup.vendors[0] }
    // The DeepSeek key counts only while it is in the keychain: the preference outlives a deleted one.
    func connected(_ maker: String) -> Bool { maker == "deepseek" && account == "daily" || Setup.vendors.contains { $0.maker == maker && saved.contains($0.id) } }
    // Kimi's other side, when that is the one in use or stored.
    func otherSide(_ v: Vendor) -> Vendor? { Setup.vendors.first { $0.maker == v.maker && $0.id != v.id && (using == $0.id || saved.contains($0.id)) } }
    // Onboarding was given a pass: no key to ask for.
    var trialing: Bool { maker == "trial" && connected("trial") }
    // The vendor onboarding goes on with: the one on show, else the one in use, else the first of the user's own connected.
    var chosen: Vendor? {
        maker.isEmpty ? nil : ([maker, vendor].compactMap { $0 } + Setup.own.map(\.maker)).first(where: connected).flatMap { id in Setup.vendors.first { $0.id == id } }
    }
    @Published var account = UserDefaults.standard.string(forKey: "onboarding.account") {
        didSet { UserDefaults.standard.set(account, forKey: "onboarding.account"); moved = true }
    }
    // The DeepSeek source was chosen in this run, so the login item must be written with it.
    private(set) var moved = false
    @Published var accessibility = false { didSet { probe() } }
    @Published var screenRecording = false { didSet { probe() } }
    // Both grants on and no frame seen yet: the host takes one through DSH Computer Use (never this app),
    // so macOS 27's second screen question comes up here. Once per opening of a permission page.
    enum Frame { case none, asking, ok, failed }
    @Published var frame: Frame = UserDefaults.standard.bool(forKey: "frame.ok") ? .ok : .none
    var frameNote: String? {
        switch frame {
        case .asking: return tr("系统如果再弹出询问，点一下「允许」，以后干活就不再问啦")
        case .failed: return tr("还没看到画面：屏上要有一个别的窗口（比如系统设置），系统再问时点「允许」，重开本页会再试一次")
        default: return nil
        }
    }
    @Published var microphone = AVCaptureDevice.authorizationStatus(for: .audio)
    @Published var hotkey = ""
    let dailyLogin = ((try? FileManager.default.attributesOfItem(atPath: Setup.daily)[.size] as? Int) ?? 0) > 0
    // An upgrade keeps the login item's keychain item name as it is.
    var keepAccount = false
    private var job: Process?, node: String?, poll: Timer?, clock: Timer?

    init(bridged: Bool) {
        self.bridged = bridged
        install = bridged ? .done : .idle
        // Only asks whether the items exist; reading a value would prompt.
        saved = Set(Setup.vendors.filter { Setup.run("/usr/bin/security", ["find-generic-password", "-s", $0.item]) == 0 }.map(\.id))
        abroad = saved.contains("kimi-intl")
        startedAbroad = abroad
        if account == nil, saved.contains("deepseek") { account = "key" }
        NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.refresh()
        }
    }

    @discardableResult static func run(_ path: String, _ args: [String], env: [String: String]? = nil, input: String? = nil) -> Int32 {
        let p = Process(), feed = Pipe()
        p.executableURL = URL(fileURLWithPath: path)
        p.arguments = args
        if let env { p.environment = env }
        p.standardInput = feed
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return -1 }
        if let input { feed.fileHandleForWriting.write(Data(input.utf8)) }
        try? feed.fileHandleForWriting.close()
        p.waitUntilExit()
        return p.terminationStatus
    }

    // The packaged install.sh, silently, with the plugin package beside it; it
    // prints DEEPFALL_PROGRESS:<percent>:<step> lines and stops before the login item.
    func startInstall() {
        guard !bridged, job == nil, install != .done else { return }
        let res = Bundle.main.resourceURL!
        guard let script = Bundle.main.path(forResource: "install", ofType: "sh") else {
            install = .failed(tr("安装包不完整，请重新下载 Deepfall。")); installed(false); return
        }
        var args = [script, "--from-app"]
        if let tgz = (try? FileManager.default.contentsOfDirectory(atPath: res.path))?.first(where: { $0.hasPrefix("dsh-flash-control-") && $0.hasSuffix(".tgz") }) {
            args += ["--tgz", res.appendingPathComponent(tgz).path]
        }
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = args
        var env = ProcessInfo.processInfo.environment.merging(Setup.agent) { $1 }
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        env["LANG"] = "zh_CN.UTF-8"
        env["npm_config_yes"] = "true"
        p.environment = env
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = out
        p.standardError = out
        var buffer = Data(), last = ""
        out.fileHandleForReading.readabilityHandler = { [weak self] h in
            let data = h.availableData
            buffer += data
            // At the end of the output, a last line without a newline counts too.
            if data.isEmpty, !buffer.isEmpty { buffer.append(10) }
            while let nl = buffer.firstIndex(of: 10) {
                let line = String(decoding: buffer[..<nl], as: UTF8.self).trimmingCharacters(in: .whitespaces)
                buffer.removeSubrange(...nl)
                DispatchQueue.main.async { self?.parse(line, &last) }
            }
            if data.isEmpty { h.readabilityHandler = nil }
        }
        p.terminationHandler = { [weak self] p in
            // The reader gets half a second to deliver the last lines, so the real reason is the one shown.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                out.fileHandleForReading.readabilityHandler = nil
                guard let self else { return }
                self.job = nil
                self.clock?.invalidate()
                self.install = p.terminationStatus == 0 ? .done : .failed(last.isEmpty ? tr("没装成，点“重试”再来一次。") : last)
                self.installed(p.terminationStatus == 0)
            }
        }
        install = .running
        progress = 0.02
        step = tr("准备安装")
        elapsed = 0
        clock?.invalidate()
        clock = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.elapsed += 1 }
        job = p
        if (try? p.run()) == nil { job = nil; clock?.invalidate(); install = .failed(tr("无法启动安装程序。")); installed(false) }
    }
    // The running step with the time it has taken; past a minute, a word about slow networks.
    var stepLine: String {
        tr("{步骤}（{百分比}%，已用 {秒} 秒）", ["步骤": step, "百分比": Int(progress * 100), "秒": elapsed]) + (elapsed > 60 ? "\n" + tr("网速慢时可能要几分钟，别关窗口") : "")
    }
    private func parse(_ line: String, _ last: inout String) {
        let parts = line.split(separator: ":", maxSplits: 2).map(String.init)
        if parts.count == 3, parts[0] == "DEEPFALL_PROGRESS", let pct = Double(parts[1]) { progress = pct / 100; step = parts[2] }
        else if parts.count >= 2, parts[0] == "DEEPFALL_NODE" { node = parts.dropFirst().joined(separator: ":") }
        else if !line.isEmpty { last = line }
    }
    func stopInstall() { job?.terminate() }

    // Wakes the running panel, else starts the host's login item; false when nothing is installed.
    static func wake() -> Bool {
        let me = ProcessInfo.processInfo.processIdentifier
        if NSRunningApplication.runningApplications(withBundleIdentifier: "app.deepfall.panel").contains(where: { $0.processIdentifier != me }) {
            DistributedNotificationCenter.default().postNotificationName(.init("app.deepfall.show"), object: nil, userInfo: nil, deliverImmediately: true)
            return true
        }
        // A login item switched off in settings is not loaded after a restart: start the host from it.
        return run("/bin/launchctl", ["kickstart", "gui/\(getuid())/app.deepfall.host"]) == 0
            || !agent.isEmpty && run(tool, ["start"], env: ProcessInfo.processInfo.environment.merging(agent) { $1 }) == 0
    }

    static var agent: [String: String] {
        let plist = NSHomeDirectory() + "/Library/LaunchAgents/app.deepfall.host.plist"
        return (NSDictionary(contentsOfFile: plist)?["EnvironmentVariables"] as? [String: String]) ?? [:]
    }
    // The running host already uses the chosen account and has every key: nothing to restart.
    var registered: Bool { bridged && fresh.isEmpty && (Setup.agent["DEEPFALL_KEYCHAIN_SERVICE"] == Setup.service) == (account == "key") }
    // Writes the login item with the chosen account; launchd (re)starts the host from it.
    func activate(_ done: @escaping (Bool) -> Void) {
        restarting()
        var env = ProcessInfo.processInfo.environment.merging(Setup.agent) { $1 }
        env["DEEPFALL_NODE_DIR"] = node ?? Setup.agent["DEEPFALL_NODE_DIR"]
        if !keepAccount { env["DEEPFALL_KEYCHAIN_SERVICE"] = account == "key" ? Setup.service : nil }
        DispatchQueue.global(qos: .userInitiated).async {
            let ok = Setup.run(Setup.tool, ["install"], env: env) == 0
            DispatchQueue.main.async { done(ok) }
        }
    }

    // One free list-models request before saving. The key goes in a request header, never in the address,
    // and reaches `security` on its standard input only. An invite code is traded for its pass instead, which
    // is then kept as a key is, picked, and `then` says so.
    func verify(_ text: String, _ v: Vendor, then: @escaping () -> Void = {}) {
        let value = text.trimmingCharacters(in: .whitespacesAndNewlines), trial = v.id == "trial", like = "^[A-Za-z0-9_.-]{16,200}$"
        // Whatever was sent before no longer counts, also when this one goes no further.
        let turn = asking[v.id, default: 0] + 1
        asking[v.id] = turn
        guard trial ? 1...64 ~= value.count : value.range(of: like, options: .regularExpression) != nil else {
            if trial { checks[v.id] = .rejected(Setup.refusal(v, 403, Data(#"{"error":{"code":"trial_code"}}"#.utf8))!); return }
            checks[v.id] = .rejected(tr("这不像 {公司} 的 Key，请完整复制后再粘贴。", ["公司": v.company])); return
        }
        checks[v.id] = .checking
        var request = URLRequest(url: URL(string: v.list)!, timeoutInterval: 12)
        if trial {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: ["code": value, "device": Setup.device, "offset": TimeZone.current.secondsFromGMT() / 60])
        } else { request.setValue(v.header == "Authorization" ? "Bearer " + value : value, forHTTPHeaderField: v.header) }
        let session = URLSession(configuration: .ephemeral, delegate: trial ? Straight() : nil, delegateQueue: nil)
        session.dataTask(with: request) { [weak self] body, response, _ in
            let given = trial ? body.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any] : nil, secret = trial ? given?["pass"] as? String ?? "" : value
            let refused = Setup.refusal(v, (response as? HTTPURLResponse)?.statusCode ?? 0, body)
                ?? (secret.range(of: like, options: .regularExpression) == nil ? Setup.refusal(v, 0, nil) : nil)
            DispatchQueue.main.async {
                guard let self, self.asking[v.id] == turn else { return }
                if let refused { self.checks[v.id] = .rejected(refused); return }
                guard Setup.run("/usr/bin/security", ["-i"], input: "add-generic-password -U -a Deepfall -s \(v.item) -w \"\(secret)\"\n") == 0 else {
                    self.checks[v.id] = .rejected(tr("钥匙串没有保存成功，请再试一次。")); return
                }
                self.checks[v.id] = nil
                self.saved.insert(v.id)
                self.fresh.insert(v.id)
                if v.id == "deepseek" { self.account = "key" }
                // One Kimi side at a time: the host takes the address of whichever key is there.
                for other in Setup.vendors where other.maker == v.maker && other.id != v.id && self.saved.contains(other.id) {
                    self.erase(other)
                }
                if trial { self.granted = given; self.pick(v.id); then() }
            }
        }.resume()
        session.finishTasksAndInvalidate()
    }
    // The address in use, or the one stored since the host started, to fill the fields with; without `custom` it is an older host.
    @Published private var kept: (url: String, model: String)?
    var address: (url: String, model: String)? {
        kept ?? (host["custom"] as? [String: Any]).flatMap { now in (now["url"] as? String).flatMap { url in (now["model"] as? String).map { (url, $0) } } }
    }
    var customizable: Bool { host.keys.contains("custom") }
    // The host tries the address the way a task will use it; only one that works is stored, over the one before. A key left
    // empty is the stored one while the address is the stored one, and no key otherwise: a key never goes to another address.
    private var trying: (id: String, key: String, then: () -> Void)?
    func test(_ url: String, _ model: String, _ typed: String, then: @escaping () -> Void) {
        let url = url.trimmingCharacters(in: .whitespacesAndNewlines), id = UUID().uuidString
        var key = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        if key.isEmpty, saved.contains("custom") {
            let row = Settings.output("/usr/bin/security", ["find-generic-password", "-s", Setup.custom.item, "-w"]).trimmingCharacters(in: .newlines).split(separator: " ").map(String.init)
            if row.count == 4, row[1] == url { key = row[3] }
        }
        guard let text = (try? JSONSerialization.data(withJSONObject: ["url": url, "model": model, "key": key])).map({ String(decoding: $0, as: UTF8.self) }) else { return }
        checks["custom"] = .checking
        trying = (id, key.isEmpty ? "none" : key, then)
        ask("try", text, id)
    }
    func tried(_ said: [String: Any]) {
        guard let now = trying, said["id"] as? String == now.id else { return }
        trying = nil
        guard let route = said["route"] as? String else { checks["custom"] = .rejected(said["error"] as? String ?? tr("没试成，再试一次。")); return }
        let row = route + " " + now.key, parts = row.split(separator: " ").map(String.init)
        guard parts.count == 4, row.range(of: "^[ !#-\\[\\]-~]+$", options: .regularExpression) != nil,
              Setup.run("/usr/bin/security", ["-i"], input: "add-generic-password -U -a Deepfall -s \(Setup.custom.item) -w \"\(row)\"\n") == 0 else {
            checks["custom"] = .rejected(tr("钥匙串没有保存成功，请再试一次。")); return
        }
        checks["custom"] = nil
        kept = (parts[1], parts[2])
        saved.insert("custom")
        fresh.insert("custom")
        pick("custom")
        now.then()
    }
    // The relay is one address: a redirect is an answer like any other, never followed with the code in hand.
    private final class Straight: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                        completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
    }
    // Tells this Mac's trial from another's: a digest of the hardware's number, which itself never leaves.
    static var device: String {
        let expert = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOPlatformExpertDevice"))
        defer { IOObjectRelease(expert) }
        let id = IORegistryEntryCreateCFProperty(expert, kIOPlatformUUIDKey as CFString, kCFAllocatorDefault, 0)?.takeRetainedValue() as? String ?? ""
        return SHA256.hash(data: Data(("deepfall-trial:" + id).utf8)).map { String(format: "%02x", $0) }.joined()
    }

    // What came with the pass, until the host tells what is left: dollars on the code, its end, today's minutes and when they start over.
    @Published private(set) var granted: [String: Any]?
    private func count(_ of: [String: Any], _ name: String) -> Double { (of[name] as? NSNumber)?.doubleValue ?? 0 }
    // The day's time is used up, until the relay's own midnight: nothing new begins.
    var spent: String? {
        guard vendor == "trial", let now = host["trial"] as? [String: Any], now["minutes"] != nil, count(now, "minutes") <= 0, Date().timeIntervalSince1970 < count(now, "resets") else { return nil }
        return tr("今天的试用时间用完了，明天接着来。等不及就在设置里换成自己的 Key。")
    }
    private static func day(_ now: [String: Any]) -> String {
        let said = DateFormatter()
        (said.locale, said.dateFormat) = (Locale(identifier: Lang.english ? "en_US" : "zh_CN"), Lang.english ? "MMM d" : "M 月 d 日")
        return ISO8601DateFormatter().date(from: (now["ends"] as? String ?? "").prefix(19) + "Z").map(said.string) ?? ""
    }
    var welcomed: String {
        guard let now = granted else { return tr("好了，直接用吧。") }
        return tr("好了，直接用吧。每天能用 {数} 小时，到 {日期}。", ["数": Int(count(now, "minutes_limit") / 60), "日期": Setup.day(now)])
    }
    // The settings' line under the trial: why it stopped, or what is left. A pass newer than the host is no reason to ask again.
    var remaining: String? {
        guard vendor == "trial" || !fresh.contains("trial"), let now = host["trial"] as? [String: Any] else { return nil }
        if let why = now["note"] as? String ?? spent { return why }
        let m = Int(count(now, Date().timeIntervalSince1970 < count(now, "resets") ? "minutes" : "minutes_limit")), left = count(now, "left")
        let time = tr(m < 60 ? "{分} 分钟" : m % 60 == 0 ? "{时} 小时" : "{时} 小时 {分} 分", ["时": m / 60, "分": m % 60])
        return tr("今天还能用 {时间} · 这个码还剩 {钱} 美元，大家合用 · 到 {日期}", ["时间": time, "钱": left < 1 ? String(format: "%.2f", left) : String(Int(left)), "日期": Setup.day(now)])
    }
    // False when the keychain keeps the item.
    @discardableResult private func erase(_ v: Vendor) -> Bool {
        while Setup.run("/usr/bin/security", ["delete-generic-password", "-s", v.item]) == 0 {}
        guard Setup.run("/usr/bin/security", ["find-generic-password", "-s", v.item]) != 0 else { return false }
        saved.remove(v.id)
        fresh.remove(v.id)
        return true
    }
    // Deletes this vendor's key only; the host lets go of it at the restart that follows.
    func drop(_ v: Vendor) -> Bool {
        asking[v.id, default: 0] += 1
        if v.id == "custom" { untry() }
        guard erase(v) else { checks[v.id] = .rejected(tr("钥匙串没有删成功，请再试一次。")); return false }
        checks[v.id] = nil
        // DeepSeek goes back to the source the login item has, so a key stored over the daily login leaves that login in use.
        if v.id == "deepseek" {
            if account == "key", Setup.agent["DEEPFALL_KEYCHAIN_SERVICE"] != Setup.service { account = dailyLogin ? "daily" : nil }
            moved = false
        }
        if wanted == v.maker, !connected(v.maker) { wanted = nil }
        return true
    }
    // Nothing left to work with, the daily login the running host uses included.
    var bare: Bool { !Setup.vendors.contains { connected($0.maker) && (!["trial", "custom"].contains($0.id) || vendor == $0.id) } && !(ready("deepseek") && host["keychain"] as? Bool != true) }
    // Why a check failed, or nil for a good key: 402 and 429 are a valid key with no balance or at its limit.
    // Google answers a wrong key with 400 and a reason; a region a company does not serve is no fault of the key.
    static func refusal(_ v: Vendor, _ status: Int, _ body: Data?) -> String? {
        let error = (body.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any])?["error"] as? [String: Any]
        if v.id == "trial" {
            return status == 200 ? nil : tr(["trial_code": "这个邀请码用不了：可能输错了，或者已经用满、过期了。", "trial_tries": "试的次数太多了，过一会儿再来。",
                "unsupported_country_region_territory": "你所在的地区用不了试用，可以填自己的 Key。", "trial_paused": "试用暂时停了，晚点再来，或者先用自己的 Key。",
                "trial_busy": "试用这会儿有点挤，等几秒再试。"][error?["code"] as? String ?? ""] ?? "连不上试用服务器，看看网络再试。")
        }
        if [200, 402, 429].contains(status) { return nil }
        let reasons = (error?["details"] as? [[String: Any]] ?? []).compactMap { $0["reason"] as? String }
        if status == 401 || reasons.contains("API_KEY_INVALID") { return tr("{公司} 不认这把 Key，看看是不是没复制全，或者已经删掉了。", ["公司": v.company]) }
        // Google uses the one status for a region and for a project without billing: only its message tells them apart.
        let held = error?["status"] as? String == "FAILED_PRECONDITION"
        if error?["code"] as? String == "unsupported_country_region_territory" || held && (error?["message"] as? String ?? "").contains("location") {
            return tr("{公司} 说你现在的网络所在地区用不了，换个网络再试。", ["公司": v.company])
        }
        return tr(status == 403 || held ? "被 {公司} 拒绝了，去它的平台看看这把 Key 的权限。" : "连不上 {公司}，请检查网络后重试。", ["公司": v.company])
    }

    // Accessibility and screen recording belong to DSH Computer Use: only the host can tell.
    func watch(_ on: Bool) {
        poll?.invalidate()
        if on, frame == .failed { frame = .none }
        poll = on ? Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.microphone = AVCaptureDevice.authorizationStatus(for: .audio) } : nil
        if bridged { emit("permissions-watch", on ? "on" : "off") }
        refresh()
    }
    func refresh() { microphone = AVCaptureDevice.authorizationStatus(for: .audio) }
    func probe() {
        guard bridged, accessibility, screenRecording, frame == .none else { return }
        frame = .asking
        emit("frame", nil)
    }
    func framed(_ ok: Bool) {
        guard frame == .asking else { return }
        frame = ok ? .ok : .failed
        if ok { UserDefaults.standard.set(true, forKey: "frame.ok") }
    }
    // Where macOS lists the control grant: Accessibility before 27, Device Control and Data
    // Access from 27, and from 27.3 possibly the per-app System & App Protection Override.
    static var controlHint: String {
        let v = ProcessInfo.processInfo.operatingSystemVersion
        if v.majorVersion < 27 { return tr("在「辅助功能」列表里打开 DSH Computer Use。") }
        if v.majorVersion == 27, v.minorVersion < 3 { return tr("在「设备控制和数据访问」里打开 DSH Computer Use。") }
        return tr("系统可能打开「系统与 App 保护覆盖」：找到 DSH Computer Use，按需选择允许控制的应用；屏幕录制需另开。也可手动前往「系统设置 → 隐私与安全性」。")
    }
    func open(_ pane: String, answered: @escaping () -> Void = {}) {
        if pane == "Privacy_Microphone", microphone == .notDetermined {
            AVCaptureDevice.requestAccess(for: .audio) { _ in DispatchQueue.main.async { self.refresh(); answered() } }
            return
        }
        // Bridged, the host has DSH request exactly the clicked grant and show its drag guide beside
        // Settings; Settings opens here too, so the guide has a window to follow and no click is silent.
        let grant = ["Privacy_Accessibility": "accessibility", "Privacy_ScreenCapture": "screenRecording"][pane]
        if let grant, bridged { emit("permissions", grant) }
        NSWorkspace.shared.open(Setup.paneURL(pane))
    }
    // 27.3 split Accessibility and its old anchor opens nothing: land on Privacy & Security instead.
    static func paneURL(_ pane: String) -> URL {
        let v = ProcessInfo.processInfo.operatingSystemVersion
        let split = v.majorVersion > 27 || v.majorVersion == 27 && v.minorVersion >= 3
        return URL(string: pane == "Privacy_Accessibility" && split ? "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension"
            : "x-apple.systempreferences:com.apple.preference.security?" + pane)!
    }

    // An accessory app's polite activate() loses to whatever app is in front,
    // so its windows come forward by force, at a fixed size centred once in the
    // visible frame before SwiftUI has measured anything.
    static func present(_ w: NSWindow, size: NSSize, center: inout Bool) {
        if center {
            center = false
            w.setContentSize(size)
            if let area = (NSScreen.main ?? w.screen)?.visibleFrame {
                let f = w.frameRect(forContentRect: NSRect(origin: .zero, size: size))
                w.setFrameOrigin(NSPoint(x: round(area.midX - f.width / 2), y: round(area.midY - f.height / 2)))
            }
        }
        NSApp.activate(ignoringOtherApps: true)
        w.orderFrontRegardless()
        w.makeKeyAndOrderFront(nil)
    }

    // An accessory app has no menu bar, so ⌘V, ⌘C, ⌘A and ⌘Z reach no SwiftUI
    // field without a main menu that is never shown.
    static func installMainMenu() {
        let main = NSMenu(), appItem = NSMenuItem(), editItem = NSMenuItem()
        appItem.submenu = NSMenu()
        // Reaches the panel's openSettings through the responder chain; disabled where there is none.
        appItem.submenu?.addItem(withTitle: tr("设置…"), action: #selector(Deepfall.openSettings), keyEquivalent: ",")
        appItem.submenu?.addItem(withTitle: tr("关闭窗口"), action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = NSMenu(title: tr("编辑"))
        for (title, action, key) in [(tr("撤销"), Selector(("undo:")), "z"), (tr("重做"), Selector(("redo:")), "Z"),
                                     (tr("剪切"), #selector(NSText.cut(_:)), "x"), (tr("复制"), #selector(NSText.copy(_:)), "c"),
                                     (tr("粘贴"), #selector(NSText.paste(_:)), "v"), (tr("全选"), #selector(NSText.selectAll(_:)), "a")] {
            edit.addItem(withTitle: title, action: action, keyEquivalent: key)
        }
        editItem.submenu = edit
        main.addItem(appItem)
        main.addItem(editItem)
        NSApp.mainMenu = main
    }
}
