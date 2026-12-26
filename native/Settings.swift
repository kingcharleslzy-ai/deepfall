import AppKit
import AVFoundation
import EventKit
import SwiftUI

// The settings window: six panes over controls the tray menu used to hold. The
// layout follows Freefall's SettingsView (MIT, third-party/LICENSE.Freefall): a
// fixed sidebar beside grouped forms. Every action reuses the
// panel's pipe messages, the onboarding's Setup and the plugin's deepfall script.
enum Pane: Int, CaseIterable, Identifiable {
    case general, account, permissions, blocklist, actions, memo, experience, about
    var id: Int { rawValue }
    var label: String { [tr("常规与唤醒"), tr("模型"), tr("系统权限"), tr("应用禁止名单"), tr("快捷动作"), tr("小本子"), tr("体验"), tr("关于与卸载")][rawValue] }
    var icon: String { ["gearshape", "cpu", "lock.shield", "hand.raised", "bolt", "book.closed", "sparkles", "info.circle"][rawValue] }
}

final class Settings: NSObject, ObservableObject, NSWindowDelegate {
    unowned let app: Deepfall
    var setup: Setup { app.onboarding.setup }
    @Published var pane: Pane? = .general
    @Published var login = false
    @Published var helper = false
    // The host's answer to `settings`: the model in use, keychain and the computer-use component.
    var host: [String: Any] { setup.host }
    @Published var busy = ""
    // Runs while a restart is under way, and the buttons that start one wait for it: this panel goes with the old host,
    // so still being here at its end means there was no restart.
    @Published var restarting: Timer?
    static let plist = NSHomeDirectory() + "/Library/LaunchAgents/app.deepfall.host.plist"
    static let job = "gui/\(getuid())/app.deepfall.host"
    lazy var window: NSWindow = {
        let w = NSWindow(contentRect: NSRect(origin: .zero, size: Settings.size),
                         styleMask: [.titled, .closable, .miniaturizable, .fullSizeContentView], backing: .buffered, defer: false)
        w.title = tr("Deepfall 设置")
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.contentViewController = NSHostingController(rootView: SettingsView(model: self, setup: setup).environment(\.window, w))
        return w
    }()
    static let size = NSSize(width: 720, height: 500)
    private var centre = true
    // Set once this window switches the account source: as after a saved key, restarting is the obvious next step.
    @Published var switched = false
    // The action being written and the notebook being edited: unsaved work an update must not cut.
    @Published var draft = Act(run: true)
    @Published var actNote = ""
    @Published var memoText: String?
    @Published var memoNote = ""
    // Imported skins (folder name, name, author, license) and the last import's outcome.
    @Published var skins = [[String]]()
    @Published var skinNote = ""
    var unsaved: Bool { !draft.name.isEmpty || !draft.text.isEmpty || memoText.map { Quick.lines($0) != app.memo } == true }
    func saveDraft() {
        actNote = Quick.problem(name: draft.name, text: draft.text, others: app.actions.filter { $0.id != draft.id }) ?? app.saveAct(draft) ?? ""
        if actNote.isEmpty { draft = Act(run: true) }
        app.render()
    }

    init(app: Deepfall) { self.app = app }
    // A normal window of an accessory app: activating it lets the fields take
    // typing and paste, while the panel keeps its own non-activating level.
    func show(_ to: Pane? = nil) {
        if let to { pane = to }
        refresh()
        app.emit("settings")
        if !window.isVisible { switched = false }
        Setup.present(window, size: Settings.size, center: &centre)
        setup.watch(true)
    }
    func windowWillClose(_ notification: Notification) {
        setup.watch(false)
        // A company only looked at, with no key: the next opening shows the one in use.
        if let maker = setup.wanted, !setup.ready(maker), !setup.connected(maker) { setup.wanted = nil }
        (draft, actNote, memoText, memoNote) = (Act(run: true), "", nil, "")
        app.render()
    }
    func changed() { objectWillChange.send() }
    // Outcomes said in the language before this one; what is under way keeps its line.
    func forget() {
        if !checking { update = "" }
        if officeJob == nil { officeNote = "" }
        (actNote, skinNote) = ("", "")
        if app.memoSaving == nil { memoNote = "" }
    }

    static func output(_ path: String, _ args: [String]) -> String {
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: path)
        p.arguments = args
        p.standardOutput = out
        p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return "" }
        let data = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return String(decoding: data, as: UTF8.self)
    }
    func refresh() {
        login = FileManager.default.fileExists(atPath: Settings.plist) && !Setup.loginDisabled
        helper = Setup.run("/usr/bin/pgrep", ["-qx", "dsh-cua-native"]) == 0
        skins = Mascot.shelved()
        if officeJob == nil { officeSize() }
        setup.refresh()
    }
    // Off leaves the running host alone and only skips the next login; on
    // writes the login item again when it was removed.
    func setLogin(_ on: Bool) {
        Setup.run("/bin/launchctl", [on ? "enable" : "disable", Settings.job])
        if on, !FileManager.default.fileExists(atPath: Settings.plist) { setup.activate { [weak self] _ in self?.refresh() } } else { refresh() }
    }

    var source: String {
        if host["keychain"] as? Bool == true { return tr("专用 API Key（已存钥匙串）") }
        switch host["provider"] as? String {
        case "deepseek-account": return tr("日常 DSH 登录")
        case "deepseek-official": return tr("日常 DSH 登录（其中的 API Key）")
        default:
            if !host.isEmpty, !setup.ready("deepseek") { return tr("未连接，请选一种账号来源") }
            return Setup.agent["DEEPFALL_KEYCHAIN_SERVICE"] == Setup.service ? tr("专用 API Key（已存钥匙串）") : tr("日常 DSH 登录")
        }
    }
    // The host closes its session first and answers `restart`; writing the login
    // item then restarts it with the chosen account, and the new panel reopens here.
    func restart(_ pane: Pane? = .account, saying: String = tr("正在重启后台…"), by action: String = "restart", of whom: String? = nil) {
        busy = saying
        leaving = action == "leave" && whom == nil
        if let pane { UserDefaults.standard.set(pane.rawValue, forKey: "settings.reopen") }
        restarting?.invalidate()
        restarting = Timer.scheduledTimer(withTimeInterval: 30, repeats: false) { [weak self] _ in self?.stayed() }
        app.emit(action, text: whom)
    }
    private func stayed() {
        restarting?.invalidate()
        restarting = nil
        setup.keepAccount = false
        UserDefaults.standard.removeObject(forKey: "settings.reopen")
        busy = tr("后台没有重启成功，请再试一次，也可以点菜单栏图标里的“重启后台”。")
        app.say(tr("后台没有重启成功，请重试"))
    }
    // Set while the host gives the trial up; the next launch says who answers from then on.
    private var leaving = false
    func relaunch() {
        if leaving { UserDefaults.standard.set(true, forKey: "trial.left") }
        setup.activate { [weak self] ok in
            self?.setup.keepAccount = false
            if !ok { self?.stayed() }
        }
    }

    // The optional office extension: the plugin's script installs or removes its own Python (bin/deepfall office), then
    // the host restarts to take it up or drop it. A run goes on while this window is closed; 取消 ends it and its downloads.
    static let officeDir = ProcessInfo.processInfo.environment["DEEPFALL_OFFICE_VENV"] ?? NSHomeDirectory() + "/.local/share/deepfall/office-venv"
    @Published var officeNote = ""
    @Published var officeSeconds = 0
    @Published var officeMB: Int?
    @Published private(set) var officeJob: Process?
    private var officeClock: Timer?
    var officeLine: String {
        if officeJob != nil { return tr("{步骤}，已用 {秒} 秒", ["步骤": officeNote, "秒": officeSeconds]) }
        if let mb = officeMB { return tr("已安装，约 {大小} MB", ["大小": mb]) }
        return officeNote.isEmpty ? tr("未安装") : officeNote
    }
    func officeSize() {
        officeMB = FileManager.default.fileExists(atPath: Settings.officeDir + "/bin/python")
            ? Int(Settings.output("/usr/bin/du", ["-sm", Settings.officeDir]).split(separator: "\t").first ?? "") ?? 0 : nil
    }
    // From the onboarding (reopen nil), which runs on a live host, the restart reopens no settings pane.
    func office(_ verb: String, reopen: Pane? = .experience) {
        guard officeJob == nil else { return }
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: Setup.tool)
        p.arguments = ["office", verb]
        p.environment = ProcessInfo.processInfo.environment.merging(Setup.agent) { $1 }.filter { !$0.key.hasSuffix("_API_KEY") }
        p.standardOutput = out
        p.standardError = out
        var last = ""
        out.fileHandleForReading.readabilityHandler = { [weak self] h in
            let lines = String(decoding: h.availableData, as: UTF8.self).split(separator: "\n").map(String.init)
            DispatchQueue.main.async {
                for line in lines {
                    if line.hasPrefix("DEEPFALL_PROGRESS:") { self?.officeNote = tr("安装中：{步骤}", ["步骤": line.split(separator: ":", maxSplits: 2).last!]) } else { last = line }
                }
            }
        }
        p.terminationHandler = { [weak self] p in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
                out.fileHandleForReading.readabilityHandler = nil
                guard let self else { return }
                self.officeJob = nil
                self.officeClock?.invalidate()
                self.officeSize()
                self.officeNote = p.terminationStatus == 0 ? "" : last.isEmpty ? tr("没装好，请重试。") : last
                // Installed or removed: the host picks the change up at its next start.
                if p.terminationStatus == 0, reopen == nil || !self.host.isEmpty { self.setup.keepAccount = true; self.restart(reopen) }
            }
        }
        officeNote = verb == "install" ? tr("安装中：选下载来源") : tr("正在卸载")
        officeSeconds = 0
        officeClock = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.officeSeconds += 1 }
        officeJob = p
        if (try? p.run()) == nil { officeJob = nil; officeClock?.invalidate(); officeNote = tr("无法启动安装程序。") }
    }

    var version: String { Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? tr("未知") }
    // The plugin the running host really loaded, when it is not this panel's build.
    var stalePlugin: String? {
        guard let build = host["pluginBuild"] as? Int, build != Setup.ownBuild else { return nil }
        return host["pluginVersion"] as? String ?? tr("未知")
    }

    // Only on the button: GitHub's latest-release redirect names the tag; nothing is downloaded.
    @Published var update = ""
    @Published var checking = false
    @Published var release: URL?
    func checkUpdate() {
        (update, checking) = (tr("正在检查…"), true)
        release = nil
        var request = URLRequest(url: URL(string: "https://github.com/kingcharleslzy-ai/deepfall/releases/latest")!, timeoutInterval: 12)
        request.httpMethod = "HEAD"
        URLSession(configuration: .ephemeral).dataTask(with: request) { [weak self] _, response, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.checking = false
                guard (response as? HTTPURLResponse)?.statusCode == 200, let url = response?.url, let tag = Settings.tag(url) else {
                    self.update = tr("暂时无法检查更新，请稍后再试"); return
                }
                let newer = Settings.newer(tag, than: self.version)
                self.update = tr(newer ? "发现新版本 v{版本}" : "已是最新版本（当前 v{版本}）", ["版本": newer ? tag : self.version])
                self.release = newer ? url : nil
            }
        }.resume()
    }
    // "0.15.0" from github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.15.0 only.
    static func tag(_ url: URL) -> String? {
        let p = url.pathComponents
        guard url.scheme == "https", url.host == "github.com", p.count == 6, Array(p[1...4]) == ["kingcharleslzy-ai", "deepfall", "releases", "tag"],
              p[5].range(of: "^v[0-9]{1,4}(\\.[0-9]{1,4}){2}$", options: .regularExpression) != nil else { return nil }
        return String(p[5].dropFirst())
    }
    // Part by part as numbers, so 0.10.0 is newer than 0.9.0.
    static func newer(_ a: String, than b: String) -> Bool {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }, y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) where (i < x.count ? x[i] : 0) != (i < y.count ? y[i] : 0) {
            return (i < x.count ? x[i] : 0) > (i < y.count ? y[i] : 0)
        }
        return false
    }
    // Three processes, and one setting, which is on or off rather than running.
    var rows: [(name: String, on: Bool, setting: Bool)] {
        [(tr("后台宿主"), !host.isEmpty, false), (tr("悬浮小窗"), true, false), (tr("电脑操作辅助程序"), helper, false), (tr("登录时自动启动"), login, true)]
    }
    static func state(_ row: (name: String, on: Bool, setting: Bool)) -> String { row.setting ? row.on ? tr("已开启") : tr("已关闭") : row.on ? tr("运行中") : tr("未运行") }
    // Versions, architecture and on/off states only: no key, user name or path.
    var diagnostics: String {
        var arch = "x86_64"
        #if arch(arm64)
        arch = "arm64"
        #endif
        let os = ProcessInfo.processInfo.operatingSystemVersion
        let item = { (name: String, value: String) in tr("{名称}：{状态}", ["名称": name, "状态": value]) }, allowed = { $0 ? tr("已允许") : tr("未允许") }
        return ([tr("Deepfall {版本}（{架构}）", ["版本": version, "架构": arch]), "macOS \(os.majorVersion).\(os.minorVersion).\(os.patchVersion)"]
            + rows.map { item($0.name, Settings.state($0)) }
            + [item(tr("电脑操作组件"), host["cua"] as? Bool == true ? tr("已就绪") : tr("未就绪")), item(tr("模型"), setup.model(setup.vendor) ?? (setup.models == nil ? "DeepSeek" : tr("未连接"))), item(tr("DeepSeek 账号来源"), source),
               item(tr("辅助功能"), allowed(setup.accessibility)), item(tr("屏幕录制"), allowed(setup.screenRecording)), item(tr("麦克风"), allowed(setup.microphone == .authorized))]).joined(separator: "\n")
    }

    // The plugin's script stops the host and its signed parent, then removes the login
    // item, Deepfall's folder and keychain item; only once it reports the host gone do
    // the app copies the dmg and the installer placed go to the Trash, so a failure
    // leaves everything to retry. The daily DSH stays as it is.
    // The script stops the host, which tells this panel to quit and closes its pipe. The app still has to go to the
    // Trash then, so while this is set neither of them ends the panel: uninstall() does, or leaves it for another try.
    static var uninstalling = false
    func uninstall() {
        Settings.uninstalling = true
        defer { Settings.uninstalling = false }
        var env = ProcessInfo.processInfo.environment
        env.merge(Setup.agent) { $1 }
        // A custom DEEPFALL_HOST or DEEPFALL_HOME in the login item names where the script really lives.
        let installed = [Setup.agent["DEEPFALL_HOST"], Setup.agent["DEEPFALL_HOME"]].compactMap { $0 }
            .map { URL(fileURLWithPath: $0).appendingPathComponent("bin/deepfall").path }
            .first { FileManager.default.isExecutableFile(atPath: $0) }
        guard Setup.run(installed ?? Setup.tool, ["uninstall", "--all"], env: env) == 0 else {
            busy = tr("卸载没有完成：后台没有退出或文件没有删掉，应用还在，请稍后重试。"); return
        }
        for path in ["/Applications/Deepfall.app", NSHomeDirectory() + "/Applications/Deepfall.app"]
            where Bundle(path: path)?.bundleIdentifier == "app.deepfall.panel" {
            try? FileManager.default.trashItem(at: URL(fileURLWithPath: path), resultingItemURL: nil)
        }
        UserDefaults.standard.removePersistentDomain(forName: "app.deepfall.panel")
        NSApp.terminate(nil)
    }
}

struct SettingsView: View {
    @ObservedObject var model: Settings
    @ObservedObject var setup: Setup
    @State private var confirming = false
    @State private var copied = false
    @AppStorage("hint.noMic") private var noMicHint = true

    var body: some View {
        // A plain HStack keeps the sidebar at 196pt: NavigationSplitView's
        // column width is overridden by AppKit, which squeezed it to 144pt and
        // cut the longer pane names.
        HStack(spacing: 0) {
            List(selection: $model.pane) {
                ForEach(Pane.allCases) { p in Label(p.label, systemImage: p.icon).tag(p) }
            }
            // The list keeps the rows it has drawn: another language draws them anew.
            .id(Lang.english)
            .listStyle(.sidebar)
            .frame(width: 196)
            Divider()
            Form {
                switch model.pane ?? .general {
                case .general: general
                case .account: account
                case .permissions: permissions
                case .blocklist: blocklist
                case .actions: actions
                case .memo: memo
                case .experience: experience
                case .about: about
                }
            }
            .formStyle(.grouped)
            .navigationTitle((model.pane ?? .general).label)
        }
        .frame(width: Settings.size.width, height: Settings.size.height)
        .alert(tr("完全卸载 Deepfall？"), isPresented: $confirming) {
            Button(tr("卸载"), role: .destructive) { model.uninstall() }
            Button(tr("取消"), role: .cancel) {}
        } message: {
            Text(tr("将停止后台、移除登录项，删除 Deepfall 的数据文件夹和专用钥匙串条目，并把 Deepfall 移到废纸篓；你的快捷动作、小本子和导入的皮肤也会一起删掉。日常 DSH 的登录和数据不受影响。此操作不能撤销。"))
        }
    }

    func caption(_ text: String) -> some View { Text(text).font(.caption).foregroundStyle(.secondary) }
    func toggle(_ title: String, _ sub: String, _ on: Binding<Bool>) -> some View {
        Toggle(isOn: on) { VStack(alignment: .leading, spacing: 2) { Text(title); caption(sub) } }
    }
    func dot(_ on: Bool) -> some View { Circle().fill(on ? Color.green : Color.secondary.opacity(0.35)).frame(width: 9, height: 9) }

    @ViewBuilder var general: some View {
        Section {
            HStack {
                Spacer()
                Text(setup.hotkey.isEmpty ? tr("未设置") : setup.hotkey)
                    .font(.system(size: 30, weight: .medium, design: .rounded))
                    .padding(.horizontal, 24).padding(.vertical, 10)
                    .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.1)))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.secondary.opacity(0.3)))
                Spacer()
            }
            HStack(spacing: 6) {
                ForEach(setup.hotkeys.indices, id: \.self) { i in
                    Button(setup.hotkeys[i]) { setup.pickHotkey(i) }
                        .buttonStyle(.bordered).tint(setup.hotkeys[i] == setup.hotkey ? whaleBlue : nil)
                }
            }.frame(maxWidth: .infinity)
            HStack {
                Button(tr("录制新快捷键…")) { model.app.recordHotkey() }
                Button(tr("恢复默认")) { model.app.resetHotkey() }
                Spacer()
                caption(tr("被其他应用占用时保留原快捷键，立即生效"))
            }
        } header: { Text(tr("唤醒快捷键")) }
        Section {
            toggle(tr("登录时自动启动"), tr("关闭后本次照常运行，下次登录不再自动启动后台"), Binding(get: { model.login }, set: { model.setLogin($0) }))
            LabeledContent(tr("新手引导")) {
                Button(tr("重新运行新手引导…")) { model.window.close(); model.app.onboarding.show(from: .welcome) }
            }
            // The same words in either language, so a wrong pick can be found again.
            Picker("语言 / Language", selection: Binding(get: { Lang.choice }, set: { model.app.setLang($0) })) {
                Text("跟随系统 / Follow system").tag(Lang.Choice.system)
                Text("中文").tag(Lang.Choice.zh)
                Text("English").tag(Lang.Choice.en)
            }
        }
    }

    @ViewBuilder var account: some View {
        let v = setup.shown, key = setup.key(v)
        // An older host works with DeepSeek only: nothing to choose.
        if !setup.older {
            Section {
                Picker(tr("用哪家的模型"), selection: Binding(get: { setup.maker }, set: { setup.pick($0) })) {
                    ForEach(Setup.vendors.filter { $0.id == $0.maker && ($0.id != "custom" || setup.customizable) }, id: \.id) { Text($0.name).tag($0.id) }
                }.pickerStyle(.segmented)
                VStack(alignment: .leading, spacing: 4) {
                    if setup.maker.isEmpty { Text(tr("没读出你上次选的是哪家，点一下要用的那家。")) } else {
                        HStack(spacing: 6) { dot(setup.using == v.id); Text(standing(v)) }
                        if v.id == "trial", let left = setup.remaining { Text(left).fixedSize(horizontal: false, vertical: true) }
                        caption(v.about)
                        if let voice = spoken(v) { caption(voice) }
                    }
                }
                if setup.maker == "deepseek" { origin }
            } footer: { caption(tr("连上的几家点一下就换，会开启新对话。")) }
        } else { Section { origin } }
        if v.id == "trial" { trial(v) } else if v.id == "custom" { custom(v) } else if !setup.maker.isEmpty { own(v, key) }
    }
    @ViewBuilder func own(_ v: Setup.Vendor, _ key: Setup.Key) -> some View {
        Section {
            if v.maker == "kimi" { KimiSide(setup: setup) }
            HStack {
                KeyField(setup: setup, vendor: v, prompt: tr("粘贴 {模型} 的 Key（⌘V）", ["模型": v.name])).id(v.id)
                if setup.saved.contains(v.id) { Button(tr("删除密钥")) { drop(v) }.disabled(model.restarting != nil) }
            }
            KeyLine(key: key, company: v.company, saved: setup.fresh.contains(v.id) ? tr("Key 已存入钥匙串，重启后台后生效") : tr("Key 已存入钥匙串"))
            VendorLinks(vendor: v)
        } header: { Text(setup.saved.contains(v.id) ? tr("替换 API Key") : tr("API Key")) } footer: {
            caption(tr("先调一次免费的模型列表接口验证，通过后才写进本机钥匙串。") + (v.maker == "kimi" ? tr("国内和海外的 Key 不通用，只留最后存的那把。") : ""))
        }
        if v.id == "deepseek", setup.dailyLogin {
            Section {
                LabeledContent {
                    Button(tr("改用日常 DSH 登录")) { setup.account = "daily"; model.switched = true; model.restart() }.disabled(model.restarting != nil)
                } label: { VStack(alignment: .leading, spacing: 2) { Text(tr("本机已登录日常 DSH")); caption(tr("只复用登录，不读取登录文件内容；钥匙串里的 Key 保留")) } }
            }
        }
        Section {
            HStack {
                caption(!model.busy.isEmpty ? model.busy : v.id == "deepseek" ? tr("更换账号后将重启 Deepfall 后台，当前对话会结束。") : tr("新存的 Key 要重启后台才生效，当前对话会结束。"))
                Spacer()
                if model.switched || !setup.fresh.isEmpty {
                    Button(tr("立即重启生效")) { restart(v) }.buttonStyle(.borderedProminent).tint(whaleBlue).disabled(model.restarting != nil)
                } else {
                    Button(tr("立即重启生效")) { restart(v) }.buttonStyle(.bordered).disabled(model.restarting != nil)
                }
            }
        }
    }
    // An invite code in place of a key, a first one or another; the pass it brings takes over at once, with the restart it needs.
    @ViewBuilder func trial(_ v: Setup.Vendor) -> some View {
        let given = setup.saved.contains(v.id)
        Section {
            HStack { KeyField(setup: setup, vendor: v, prompt: tr("邀请码"), button: given ? tr("保存") : tr("开始试用")) { restart(v) } }.disabled(model.restarting != nil)
            KeyLine(key: setup.checks[v.id] ?? .none, company: "", saved: "")
            VendorLinks(vendor: v)
        } header: { Text(given ? tr("换一个新码") : tr("邀请码")) } footer: { caption(model.busy.isEmpty ? tr("领到后会自动重启后台，当前对话会结束。") : model.busy) }
        if given {
            Section {
                Button(tr("退出试用")) {
                    guard setup.drop(v) else { return }
                    setup.keepAccount = true
                    model.restart(saying: tr("正在退出试用…"), by: "leave")
                }.disabled(model.restarting != nil)
            }
        }
    }
    // An address of the user's own, tried with a real request; one that works takes over at once, with the restart it needs.
    @ViewBuilder func custom(_ v: Setup.Vendor) -> some View {
        let given = setup.saved.contains(v.id)
        Section {
            AddressFields(setup: setup, given: given) { restart(v) }.disabled(model.restarting != nil)
            KeyLine(key: setup.checks[v.id] ?? .none, company: "", saved: "", asking: tr("正在试连，最多等两分钟…"))
        } header: { Text(tr("兼容 OpenAI 的接口")) } footer: {
            caption(model.busy.isEmpty ? tr("型号要能看图、会调工具。试连会真发几个很小的请求。通了才存进钥匙串，然后自动重启后台，当前对话会结束。") : model.busy)
        }
        if given {
            Section {
                Button(tr("删除这个接口")) {
                    guard setup.drop(v) else { return }
                    setup.keepAccount = true
                    model.restart(saying: tr("正在重启后台…"), by: "leave", of: v.id)
                }.disabled(model.restarting != nil)
            }
        }
    }
    var origin: some View { LabeledContent(tr("当前来源")) { Text(model.source).foregroundStyle(whaleBlue) } }
    // Another company's key leaves the login item's DeepSeek account as it is.
    func restart(_ v: Setup.Vendor, saying: String = tr("正在重启后台…")) {
        if v.id != "deepseek", !setup.moved { setup.keepAccount = true }
        model.restart(saying: saying)
    }
    // Deleting leaves the DeepSeek account as the login item has it.
    func drop(_ v: Setup.Vendor) {
        guard setup.drop(v) else { return }
        if v.id == "deepseek" { setup.keepAccount = true }
        restart(v, saying: setup.bare ? tr("密钥已删除。一把 Key 都没有了，重启后在这页填一把就能用。") : tr("密钥已删除。正在重启后台…"))
    }
    func standing(_ v: Setup.Vendor) -> String {
        if setup.using == v.id { return tr("正在用 {模型}", ["模型": setup.model(v.maker) ?? v.name]) }
        if let other = setup.otherSide(v) {
            let used = setup.using == other.id
            return tr(setup.saved.contains(v.id) ? used ? "现在用的是{来源一}那把，重启后台就换过去。" : "存的是{来源一}那把，重启后台就换过去。"
                : used ? "现在用的是{来源一}那把。填好{来源二}的 Key 就换过去。" : "存的是{来源一}那把。填好{来源二}的 Key 就换过去。", ["来源一": other.side, "来源二": v.side])
        }
        if v.id == "custom", !setup.connected(v.id) { return tr("填好下面三样，试通了就能用") }
        if v.id == "trial", !setup.connected(v.id) || setup.remaining != nil { return tr("有邀请码？填上直接用 GPT 6.2 Sol。") }
        return setup.ready(v.maker) ? tr("正在换过去…") : setup.connected(v.maker) ? tr("重启后台就能用") : tr("填好 Key 就能用")
    }
    // Who hears speech, for the company in use only: that is what the host reports.
    func spoken(_ v: Setup.Vendor) -> String? {
        guard setup.vendor == v.maker, !["trial", "custom"].contains(v.id), let voice = model.host["voice"] else { return nil }
        guard let by = Setup.vendors.first(where: { $0.id == voice as? String }) else { return v.maker == "kimi" ? tr("Kimi 不带语音识别，先打字吧") : nil }
        return tr(by.maker == v.maker ? "说话由 {公司} 识别。" : "{模型} 没有语音识别，用的是 {公司} 的。", ["模型": v.name, "公司": by.name])
    }

    // Two fixed sections: an index-keyed ForEach of sections and rows let the grouped
    // form draw a row outside its card, in the footer's style.
    @ViewBuilder var permissions: some View {
        let ek = { (t: EKEntityType) in [EKAuthorizationStatus.fullAccess: 1, .notDetermined: 0][EKEventStore.authorizationStatus(for: t)] ?? -1 }
        Section {
            grant("accessibility", tr("辅助功能"), tr("DSH Computer Use · 替你点按和输入"), setup.accessibility ? 1 : -1, "Privacy_Accessibility", core: true)
            grant("rectangle.dashed.badge.record", tr("屏幕录制"), (setup.screenRecording ? setup.frameNote : nil) ?? tr("DSH Computer Use · 看清屏幕才知道点哪"), setup.screenRecording ? 1 : -1, "Privacy_ScreenCapture", core: true)
        } header: { Text(tr("电脑操作（核心必需）")) } footer: { caption(Setup.controlHint + tr("打开后这里每秒自动刷新变绿，不用重启。")) }
        Section {
            grant("mic", tr("麦克风"), tr("Deepfall · 听你说话，只打字可不开"), [AVAuthorizationStatus.authorized: 1, .notDetermined: 0][setup.microphone] ?? -1, "Privacy_Microphone")
            grant("calendar", tr("日历"), tr("Deepfall · 直接写入日程"), ek(.event), "Privacy_Calendars")
            grant("checklist", tr("提醒事项"), tr("Deepfall · 直接写入提醒"), ek(.reminder), "Privacy_Reminders")
            // No status light: a folder grant cannot be read without touching the folder.
            row(nil, "folder", tr("桌面、下载、文稿"), tr("Deepfall · 用到时由系统询问一次")) { Button(tr("前往系统设置")) { setup.open("Privacy_FilesAndFolders") } }
        } header: { Text(tr("按需使用")) } footer: { caption(tr("用到时由系统询问，拒绝后可在这里前往系统设置。")) }
    }
    // 1 allowed, 0 not asked yet, -1 not allowed. Calendar and reminders show EventKit's own status.
    func grant(_ icon: String, _ title: String, _ sub: String, _ state: Int, _ pane: String, core: Bool = false) -> some View {
        row(state > 0, icon, title, sub) {
            if state > 0 { Text(tr("已允许")).foregroundStyle(.green) }
            else if state == 0, pane == "Privacy_Microphone" { Button(tr("允许")) { setup.open(pane) } }
            else if state == 0, !core { Text(tr("未询问")).foregroundStyle(.secondary) }
            else { Button(core ? tr("去系统设置开启") : tr("已拒绝 · 去系统设置")) { setup.open(pane) } }
        }
    }
    func row(_ on: Bool?, _ icon: String, _ title: String, _ sub: String, @ViewBuilder trailing: () -> some View) -> some View {
        HStack(spacing: 10) {
            if let on { dot(on) } else { Color.clear.frame(width: 9, height: 9) }
            Image(systemName: icon).foregroundStyle(whaleBlue).frame(width: 22)
            VStack(alignment: .leading, spacing: 2) { Text(title); caption(sub) }
            Spacer()
            trailing()
        }.padding(.vertical, 2)
    }

    @ViewBuilder var blocklist: some View {
        Section {
            if model.app.blocked.isEmpty { caption(tr("当前为空，默认允许所有应用")) }
            ForEach(model.app.blocked, id: \.self) { a in
                HStack {
                    if let id = a["id"], let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) {
                        Image(nsImage: NSWorkspace.shared.icon(forFile: url.path)).resizable().frame(width: 18, height: 18)
                    }
                    Text(a["name"] ?? "")
                    Spacer()
                    Button { model.app.send(a, as: "unblock") } label: { Image(systemName: "minus.circle.fill").foregroundStyle(.red) }
                        .buttonStyle(.borderless).help(tr("移出禁止名单"))
                }
            }
        } header: { Text(tr("已禁止的应用")) } footer: { caption(tr("Deepfall 不会操作名单里的应用，改动立即生效。")) }
        Section {
            Menu(tr("添加正在运行的应用")) {
                ForEach(model.app.runningApps(), id: \.processIdentifier) { a in
                    Button(a.localizedName ?? a.bundleIdentifier!) { model.app.send(["name": a.localizedName ?? a.bundleIdentifier!, "id": a.bundleIdentifier!], as: "block") }
                }
            }
            Button(tr("从应用程序文件夹选择…")) { model.app.pickApp() }
        }
    }

    @ViewBuilder var actions: some View {
        Section {
            if model.app.actionsRaw == nil { caption(tr("快捷动作的数据读不了，已停用；原文件没有动。")) }
            ForEach(Array((model.app.actionsRaw ?? []).enumerated()), id: \.offset) { _, entry in
                if let a = Act(entry) {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) { Text(a.run ? a.name : tr("常用指令")); caption(a.text).lineLimit(2) }
                        Spacer()
                        Button(a.run ? tr("编辑") : tr("转为快捷动作")) { var d = a; d.run = true; model.draft = d; model.actNote = "" }
                        Button { model.app.dropAct(a.id) } label: { Image(systemName: "minus.circle.fill").foregroundStyle(.red) }.buttonStyle(.borderless).help(tr("删除"))
                    }
                } else { caption(tr("这条坏了，不会执行")) }
            }
        } header: { Text(tr("快捷动作与常用指令")) } footer: { caption(tr("在小窗里打字或说出动作的名字就会执行，手上有事时不会发；常用指令点了只放进输入框。")) }
        Section {
            TextField(tr("名字"), text: $model.draft.name, prompt: Text(tr("1～12 个字，如：周报")))
            TextField(tr("指令"), text: $model.draft.text, prompt: Text(tr("要发的话；{填空} 发之前问你，{剪贴板} 粘贴并预览")), axis: .vertical).lineLimit(2...5)
            let slots = Quick.slots(model.draft.text)
            if !slots.isEmpty { caption(tr("发之前会问：{填空}", ["填空": slots.map { Quick.isClip($0) ? tr("剪贴板（粘贴并预览）") : $0 }.joined(separator: tr("、"))])) }
            HStack {
                caption(model.actNote).foregroundStyle(.orange)
                Spacer()
                Button(tr("保存")) { model.saveDraft() }.buttonStyle(.borderedProminent).tint(whaleBlue)
            }
        } header: { Text(model.app.actions.contains { $0.id == model.draft.id } ? tr("修改快捷动作") : tr("新建快捷动作")) }
    }

    @ViewBuilder var memo: some View {
        let text = model.memoText ?? model.app.memo.joined(separator: "\n")
        Section {
            TextEditor(text: Binding(get: { text }, set: { model.memoText = $0; model.app.render() })).font(.body).frame(height: 190)
            HStack {
                caption(tr("已用 {数量}／400 字 · 每行一条，最多 12 条、每条 60 字", ["数量": Quick.count(Quick.lines(text).reduce(0) { $0 + Quick.width($1) })]))
                Spacer()
                Button(tr("全部清空")) { model.memoText = ""; model.app.saveMemo([], draft: "") }.disabled(model.app.memoSaving != nil)
                Button(tr("放弃修改")) { model.memoText = nil; model.memoNote = ""; model.app.render() }.disabled(model.memoText == nil)
                Button(tr("保存")) { model.app.saveMemo(Quick.lines(text), draft: text) }.buttonStyle(.borderedProminent).tint(whaleBlue).disabled(model.app.memoSaving != nil)
            }
            if !model.memoNote.isEmpty { caption(model.memoNote) }
        } header: { Text(tr("小本子")) } footer: { caption(tr("这里的话存在本机，启用后会随新对话发给你选的那家模型。别写密码。改了从下次新对话起生效。")) }
    }

    @ViewBuilder var experience: some View {
        Section {
            Picker(tr("桌面形象"), selection: Binding(get: { model.app.look }, set: { model.app.setLook($0) })) {
                Text(tr("蓝铃（默认）")).tag("bluebell")
                Text(tr("极简胶囊")).tag("capsule")
                ForEach(model.skins, id: \.self) { Text($0[1]).tag("skin:" + $0[0]) }
            }
            Picker(tr("主题"), selection: Binding(get: { Theme.value }, set: { model.app.setTheme($0) })) {
                ForEach(Theme.choices, id: \.0) { Text($0.1).tag($0.0) }
            }.pickerStyle(.segmented)
            Picker(tr("桌宠大小"), selection: Binding(get: { model.app.petSize }, set: { model.app.petSize = $0 })) {
                Text(tr("小")).tag("small"); Text(tr("标准")).tag("standard"); Text(tr("大")).tag("large")
            }.pickerStyle(.segmented)
            if model.app.look == "capsule" { caption(tr("现在是极简胶囊，换回蓝铃或皮肤后按这个大小显示")) }
            Picker(tr("悬浮条大小"), selection: Binding(get: { model.app.barSize }, set: { model.app.barSize = $0 })) {
                Text(tr("紧凑")).tag("compact"); Text(tr("标准")).tag("standard"); Text(tr("宽大")).tag("large")
            }.pickerStyle(.segmented)
            toggle(tr("动起来"), tr("关掉只留静止的一帧；锁屏、低电量、减少动态效果和被挡住时也会自动停下"), Binding(get: { model.app.motion }, set: { model.app.motion = $0 }))
            if let m = model.app.lookDir(model.app.look).flatMap(Skin.manifest) {
                caption(tr("来源：{作者}　许可：{许可}", ["作者": m["author"] as? String ?? tr("未提供"), "许可": tr(m["license"] as? String ?? "未提供")]))
            }
            HStack {
                caption(model.skinNote)
                Spacer()
                if model.app.look.hasPrefix("skin:") { Button(tr("删除这个皮肤")) { model.app.dropSkin() } }
                Button(tr("导入皮肤文件夹…")) { model.app.importSkin() }
            }
        } header: { Text(tr("外观")) } footer: { caption(tr("主题选跟随系统时，Mac 换浅色或深色，小窗和设置页立刻跟着变。蓝铃住在桌面上，点它打字，右键是菜单；输入条和回复贴着它弹出。可导入含 skin.json、社区 pet.json 或一张 PNG 的文件夹，只读图片，不运行任何东西。")) }
        Section {
            toggle(tr("操作时显示蓝框和指针动画"), tr("操作软件时窗口边缘亮起蓝框、指针飞到要点的地方，一眼看清它在点哪；关掉后只静态标出位置，会略快一点"), Binding(get: { model.app.animations ?? true },
                set: { model.app.emit($0 ? "animations-on" : "animations-off") })).disabled(model.app.animations == nil)
            toggle(tr("默认展开实时操作与代码抽屉"), tr("任务进行时在小窗下方显示每一步和正在执行的代码"), Binding(get: { model.app.traceOn },
                set: { if $0 != model.app.traceOn { model.app.toggleTrace() } }))
            toggle(tr("没有麦克风时提示改用打字"), tr("找不到可用麦克风时在小窗里提示一句"), $noMicHint)
        }
        Section {
            Picker(tr("思考等级"), selection: Binding(get: { model.host["thinking"] as? String ?? "low" },
                set: { model.app.emit("thinking", text: $0) })) {
                ForEach(levels, id: \.0) { Text($0.1).tag($0.0) }
            }.pickerStyle(.segmented).disabled(model.host.isEmpty || unleveled)
        } footer: { caption(unleveled ? tr("自己填的这个型号没有等级可选，怎么思考由它自己定。") : tr("默认是低，复杂任务更容易做完；") + (levels.contains { $0.0 == "off" } ? tr("只做简单小事、想更快，可以选关闭。") : tr("这家的模型关不掉思考。")) + tr("切换会开启新对话。")) }
        Section {
            HStack {
                VStack(alignment: .leading, spacing: 2) { Text(tr("办公文档直编（Word / Excel / PPT）")); caption(model.officeLine) }
                Spacer()
                if let job = model.officeJob { Button(tr("取消")) { job.terminate() } }
                else if model.officeMB != nil { Button(tr("卸载")) { model.office("uninstall") } }
                else { Button(tr("一键安装")) { model.office("install") }.buttonStyle(.borderedProminent).tint(whaleBlue) }
            }
        } header: { Text(tr("可选扩展")) } footer: { caption(tr("装好后，你点名的 Word、表格和演示文稿可以直接在文件里批量修改，一次改完更准。下载约 40 MB，占用约 120 MB，只放在它自己的文件夹里，不碰系统 Python，随时可卸载；装好或卸载后自动重启后台生效。")) }
    }

    var unleveled: Bool { setup.vendor == "custom" && (model.host["levels"] as? [String] ?? []).isEmpty }
    // Only the levels the model in use has; an older host names none and has all four.
    var levels: [(String, String)] {
        let has = model.host["levels"] as? [String] ?? []
        return [("off", tr("关闭")), ("low", tr("低")), ("medium", tr("中")), ("high", tr("高"))].filter { has.isEmpty || has.contains($0.0) }
    }

    // The plugin's own panel, or an app outside an Applications folder: a look at the release page only.
    var manualUpdate: some View {
        HStack {
            caption(model.update.isEmpty ? tr("只在点按钮时查询 GitHub 发布页，不自动联网。") : model.update)
            Spacer()
            if let url = model.release { Button(tr("前往下载新版")) { NSWorkspace.shared.open(url) }.buttonStyle(.borderedProminent).tint(whaleBlue) }
            Button(tr("检查更新")) { model.checkUpdate() }.disabled(model.checking)
        }
    }

    @ViewBuilder var about: some View {
        Section {
            LabeledContent(tr("版本"), value: model.version)
            if let plugin = model.stalePlugin {
                Label(tr("后台插件版本（{版本}）与小窗不一致，请退出后重新打开 Deepfall 完成升级", ["版本": plugin]), systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange)
            }
            ForEach(model.rows, id: \.name) { row in
                LabeledContent(row.name) { HStack(spacing: 6) { dot(row.on); Text(Settings.state(row)).foregroundStyle(.secondary) } }
            }
            HStack {
                Spacer()
                Button(copied ? tr("已复制") : tr("复制诊断信息")) {
                    NSPasteboard.general.clearContents()
                    NSPasteboard.general.setString(model.diagnostics, forType: .string)
                    copied = true
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { copied = false }
                }
            }
        } footer: { caption(tr("诊断信息只含版本、架构和运行状态，不含密钥、用户名或文件路径。")) }
        Section {
            #if DEEPFALL_SPARKLE
            if let updates = model.app.updates { AutoUpdateRows(updates: updates) } else { manualUpdate }
            #else
            manualUpdate
            #endif
        } header: { Text(tr("更新")) }
        Section {
            HStack {
                caption(model.busy.isEmpty ? tr("停后台、移登录项、删 Deepfall 数据和专用钥匙串条目，再把应用移到废纸篓。") : model.busy)
                Spacer()
                Button(tr("一键完全卸载…"), role: .destructive) { confirming = true }
            }
        } header: { Text(tr("卸载")) }
    }
}

// Rows the settings pane and the onboarding card share: the key being typed, Kimi's side, the check's outcome and the company's pages.
// What is typed lives and dies with this field, given its company's id: gone with another company, side or page, and
// when its own window closes, which keeps its views. Any other window closing, a menu's included, leaves it alone.
extension EnvironmentValues { @Entry var window: NSWindow? }
struct KeyField: View {
    let setup: Setup, vendor: Setup.Vendor, prompt: String
    @Environment(\.window) private var window
    var button = tr("验证并保存"), done: () -> Void = {}
    @State private var text = ""
    var body: some View {
        // An invite code is short and typed by hand, so it can be read back.
        Group { if vendor.id == "trial" { TextField("", text: $text, prompt: Text(prompt)) } else { SecureField("", text: $text, prompt: Text(prompt)) } }.labelsHidden()
            .textFieldStyle(.roundedBorder).onSubmit { setup.verify(text, vendor, then: done) }
            .onReceive(NotificationCenter.default.publisher(for: NSWindow.willCloseNotification, object: window)) { _ in text = "" }
        Button(button) { setup.verify(text, vendor, then: done) }.disabled(text.isEmpty || setup.key(vendor) == .checking)
    }
}
// The three things an address of the user's own takes. The key goes with this view and with its window, as in KeyField, and
// once tried, with its address. Typing on ends a try of what was there before.
struct AddressFields: View {
    @ObservedObject var setup: Setup
    let given: Bool, done: () -> Void
    @Environment(\.window) private var window
    @State private var url = ""
    @State private var model = ""
    @State private var key = ""
    @State private var sent: String?
    private var same: Bool { given && setup.address?.url == url.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var ready: Bool { !url.isEmpty && !model.isEmpty && setup.checks["custom"] != .checking }
    var body: some View {
        Group {
            LabeledContent(tr("接口地址")) { TextField("", text: typed($url) { if let last = sent, last != $0 { (key, sent) = ("", nil) } }, prompt: Text(verbatim: "https://api.example.com/v1")).labelsHidden() }
            LabeledContent(tr("型号名")) { TextField("", text: typed($model), prompt: Text(tr("照服务商写的填"))).labelsHidden() }
            LabeledContent("Key") { SecureField("", text: typed($key), prompt: Text(same ? tr("已存，不换就留空") : tr("换地址要重填；自己电脑上的可以不填"))).labelsHidden() }
            HStack { Spacer(); Button(tr("试连并保存"), action: test).disabled(!ready) }
        }.textFieldStyle(.roundedBorder).autocorrectionDisabled().onSubmit(test)
            .onAppear { if let now = setup.address { (url, model) = now } }
            .onReceive(NotificationCenter.default.publisher(for: NSWindow.willCloseNotification, object: window)) { _ in key = "" }
    }
    private func typed(_ field: Binding<String>, _ then: @escaping (String) -> Void = { _ in }) -> Binding<String> {
        Binding(get: { field.wrappedValue }, set: { if $0 != field.wrappedValue { field.wrappedValue = $0; setup.untry(); then($0.trimmingCharacters(in: .whitespacesAndNewlines)) } })
    }
    private func test() { if ready { sent = url.trimmingCharacters(in: .whitespacesAndNewlines); setup.test(url, model, key, then: done) } }
}
struct KimiSide: View {
    @ObservedObject var setup: Setup
    var body: some View {
        Picker(tr("会员来源"), selection: $setup.abroad) { Text(tr("国内（kimi.com）")).tag(false); Text(tr("海外（kimi.ai）")).tag(true) }.pickerStyle(.segmented)
    }
}
struct KeyLine: View {
    let key: Setup.Key, company: String, saved: String
    var asking: String?
    var body: some View {
        switch key {
        case .checking: Label(asking ?? (company.isEmpty ? tr("正在核对邀请码…") : tr("正在向 {公司} 免费验证…", ["公司": company])), systemImage: "hourglass").font(.caption).foregroundStyle(.secondary)
        case .saved: Label(saved, systemImage: "checkmark.circle.fill").font(.caption).foregroundStyle(.green)
        case .rejected(let why): Label(why, systemImage: "exclamationmark.triangle.fill").font(.caption).foregroundStyle(.orange)
        case .none: EmptyView()
        }
    }
}
struct VendorLinks: View {
    let vendor: Setup.Vendor
    var body: some View {
        HStack(spacing: 16) { ForEach(vendor.links, id: \.url) { Link($0.title, destination: URL(string: $0.url)!).font(.callout) } }
    }
}

#if DEEPFALL_SPARKLE
// Bound to Sparkle's own setting and button state, as its documentation asks: no second preference.
struct AutoUpdateRows: View {
    @ObservedObject var updates: AutoUpdate
    var body: some View {
        Toggle(isOn: Binding(get: { updates.updater.automaticallyChecksForUpdates },
                             set: { updates.updater.automaticallyChecksForUpdates = $0; updates.objectWillChange.send() })) {
            VStack(alignment: .leading, spacing: 2) {
                Text(tr("启动时自动检查更新"))
                Text(tr("打开 Deepfall 时自动帮你看看有没有新版，之后每 12 小时再看一次，随时能关")).font(.caption).foregroundStyle(.secondary)
            }
        }
        HStack {
            Text(tr("有新版会弹窗问你，点一次「安装更新」就好；手上有活会等做完再升级。")).font(.caption).foregroundStyle(.secondary)
            Spacer()
            Button(tr("检查更新")) { updates.checkNow() }.disabled(!updates.canCheck)
        }
    }
}
#endif
