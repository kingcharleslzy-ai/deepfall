import AppKit
import AVFoundation
import SwiftUI

// First-run onboarding. The flow (a pure state machine with resume and fixed
// gates), the step pills, the bottom bar and the permission rows follow
// Freefall's OnboardingFlow and OnboardingView (MIT, third-party/LICENSE.Freefall).
// The number is what is saved, so each keeps the one it had when a card was added: the invite is the seventh and shows second.
enum Card: Int, Comparable {
    case welcome, account, permissions, hotkey, office, trial, invite
    static let shown: [Card] = [.welcome] + (Setup.invites ? [.invite] : []) + [.account, .permissions, .hotkey, .office, .trial]
    var place: Int { Card.shown.firstIndex(of: self) ?? 0 }
    static func < (a: Card, b: Card) -> Bool { a.place < b.place }
    var label: String { [tr("欢迎"), tr("连接"), tr("权限"), tr("唤醒"), tr("办公"), tr("试跑"), tr("邀请码")][rawValue] }
}

enum OnboardingFlow {
    static var done: Bool {
        get { UserDefaults.standard.bool(forKey: "onboarding.done") }
        set { UserDefaults.standard.set(newValue, forKey: "onboarding.done") }
    }
    // Back to the card the user left. Permissions and later need the host, so
    // without it (first install, or the host is gone) resume at the account card.
    static func resume(bridged: Bool) -> Card {
        let left = Card(rawValue: UserDefaults.standard.integer(forKey: "onboarding.card")) ?? .welcome, saved = Card.shown.contains(left) ? left : .account
        return bridged ? saved : min(saved, .account)
    }
    static func save(_ card: Card) { UserDefaults.standard.set(card.rawValue, forKey: "onboarding.card") }
    // Two gates nothing skips: a model of any company connected with the host installed, then
    // accessibility and screen recording. The microphone stays optional.
    static func gate(_ card: Card, _ s: Setup) -> String? {
        switch card {
        case .account:
            if s.chosen == nil { return tr("先连上一家模型") }
            if case .failed = s.install { return tr("后台没装好，点“重试”") }
            return s.install == .done ? nil : tr("后台还在安装，请稍候")
        case .permissions: return s.accessibility && s.screenRecording ? nil : tr("先开启辅助功能和屏幕录制")
        default: return nil
        }
    }
}

final class Onboarding: NSObject, ObservableObject, NSWindowDelegate {
    let setup: Setup
    // The settings model, whose office card the optional office step drives; set in the host's panel, which shows that step.
    weak var office: Settings?
    var finished: () -> Void = {}
    // What the menu bar's own item does. After "Later" to macOS's question the background still holds the old answer.
    var restart: () -> Void = {}
    @Published var asked = false
    @Published var restarted = false
    @Published var card: Card { didSet { OnboardingFlow.save(card); setup.forgo(); setup.watch(card == .permissions && window.isVisible) } }
    @Published var busy = ""
    lazy var window: NSWindow = {
        let w = NSWindow(contentRect: NSRect(origin: .zero, size: Onboarding.size),
                         styleMask: [.titled, .closable, .fullSizeContentView], backing: .buffered, defer: false)
        w.titlebarAppearsTransparent = true
        w.titleVisibility = .hidden
        w.isMovableByWindowBackground = true
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.contentViewController = NSHostingController(rootView: OnboardingView(flow: self, setup: setup).environment(\.window, w))
        return w
    }()
    static let size = NSSize(width: 640, height: 592)
    private var centre = true

    init(setup: Setup) {
        self.setup = setup
        card = OnboardingFlow.resume(bridged: setup.bridged)
    }
    func show(from start: Card? = nil) {
        if let start { card = start }
        // Closed while the background was being installed: that ended with the app, so it starts again.
        if card == .account, setup.install == .idle { setup.startInstall() }
        Setup.present(window, size: Onboarding.size, center: &centre)
        setup.watch(card == .permissions)
    }
    func windowWillClose(_ notification: Notification) { setup.watch(false) }

    // Once the microphone prompt is answered, the window comes back over the System Settings the grants before it opened,
    // after the system has put its own app back in front; not when the user has gone on to another app meanwhile.
    func open(_ pane: String) {
        if pane == "Privacy_ScreenCapture" { asked = true }
        let there = NSWorkspace.shared.menuBarOwningApplication
        setup.open(pane) { [weak self] in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                guard let self, self.window.isVisible, let now = NSWorkspace.shared.menuBarOwningApplication,
                      now == there || now.bundleIdentifier == "com.apple.systempreferences" else { return }
                Setup.present(self.window, size: Onboarding.size, center: &self.centre)
            }
        }
    }

    func next() {
        guard OnboardingFlow.gate(card, setup) == nil, busy.isEmpty else { return }
        // Kept for the host about to start; a running one hears it now.
        if card == .account, let v = setup.chosen { setup.pick(v.id) }
        switch card {
        case .welcome: setup.startInstall(); card = Card.shown[1]
        case .invite: setup.startInstall(); card = .account; settled()
        case .account where !setup.registered:
            // Writing the login item starts (or restarts) the host, which opens
            // its own panel; that instance resumes on the permission card.
            busy = tr("正在启动后台…")
            OnboardingFlow.save(.permissions)
            setup.activate { [weak self] ok in
                guard let self else { return }
                if !ok { self.busy = ""; OnboardingFlow.save(.account); self.setup.install = .failed(tr("后台没有启动成功，请重试。")); return }
                if self.setup.bridged { return }
                self.handoff(20)
            }
        case .trial: finish()
        default: card = Card.shown[card.place + 1]
        }
    }
    func back() { if card > .welcome, busy.isEmpty { card = Card.shown[card.place - 1] } }
    // With a pass the account card asks for nothing and goes on by itself once the background is in.
    func settled() { if card == .account, setup.trialing, setup.install == .done { next() } }
    // The first-run instance leaves once the host's panel is up, so the window hands over without a gap.
    private func handoff(_ tries: Int) {
        let me = ProcessInfo.processInfo.processIdentifier
        if NSRunningApplication.runningApplications(withBundleIdentifier: "app.deepfall.panel").contains(where: { $0.processIdentifier != me }) {
            NSApp.terminate(nil); return
        }
        // No panel within 20 s: the window stays and says so, with Retry, instead of vanishing.
        if tries == 0 { busy = ""; OnboardingFlow.save(.account); setup.install = .failed(tr("后台没有启动成功，点“重试”再来一次。")); return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.handoff(tries - 1) }
    }
    func finish(_ prompt: String? = nil) {
        OnboardingFlow.done = true
        OnboardingFlow.save(.welcome)
        window.orderOut(nil)
        setup.watch(false)
        if let prompt { setup.tryPrompt(prompt) } else { finished() }
    }
}

// Opened from Finder before anything is installed: only the onboarding window.
final class Bootstrap: NSObject, NSApplicationDelegate {
    let onboarding = Onboarding(setup: Setup(bridged: false))
    func applicationDidFinishLaunching(_ notification: Notification) {
        Setup.installMainMenu()
        onboarding.show()
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { onboarding.setup.stopInstall() }
    static func run() -> Never {
        let delegate = Bootstrap()
        NSApplication.shared.setActivationPolicy(.accessory)
        NSApp.appearance = Theme.appearance()
        NSApplication.shared.delegate = delegate
        withExtendedLifetime(delegate) { NSApplication.shared.run() }
        exit(0)
    }
}

// Opened from Finder with the host installed: the login item was started; if no panel shows up within
// 8 s, say so and offer a retry, the onboarding again, or a copy of what is wrong.
final class Revive: NSObject, NSApplicationDelegate {
    static var up: Bool {
        let me = ProcessInfo.processInfo.processIdentifier
        return NSRunningApplication.runningApplications(withBundleIdentifier: "app.deepfall.panel").contains { $0.processIdentifier != me }
    }
    var onboarding: Onboarding?
    private var left = 8
    func applicationDidFinishLaunching(_ notification: Notification) {
        // Checked in every run loop mode, so a panel that comes up while the message is open still ends it.
        let timer = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(timer, forMode: .common)
    }
    private func tick() {
        guard onboarding == nil else { return }
        if Revive.up { exit(0) }
        if left > 0 { left -= 1; if left == 0 { ask() } }
    }
    private func ask() {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = tr("Deepfall 后台没有启动成功")
        alert.informativeText = tr("可以再试一次；还不行就重新运行新手引导，它会把后台重新装好。也可以复制诊断信息发给我们。")
        alert.addButton(withTitle: tr("重试"))
        alert.addButton(withTitle: tr("重新运行新手引导"))
        alert.addButton(withTitle: tr("复制诊断信息"))
        switch alert.runModal() {
        case .alertFirstButtonReturn: _ = Setup.wake(); left = 8
        case .alertSecondButtonReturn:
            Setup.installMainMenu()
            let flow = Onboarding(setup: Setup(bridged: false))
            onboarding = flow
            flow.show(from: .welcome)
        default:
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(Revive.diagnosis(), forType: .string)
            ask()
        }
    }
    // Versions, switches and the background's own status lines; the home folder is written as ~.
    static func diagnosis() -> String {
        let info = Bundle.main.infoDictionary, os = ProcessInfo.processInfo.operatingSystemVersionString
        let status = FileManager.default.isExecutableFile(atPath: Setup.tool) ? Settings.output(Setup.tool, ["status"]) : tr("后台插件不存在") + "\n"
        let login = Setup.agent.isEmpty ? tr("没有") : Setup.loginDisabled ? tr("已关闭") : tr("已打开")
        return (tr("Deepfall {版本} ({构建})，后台插件构建 {插件构建}", ["版本": info?["CFBundleShortVersionString"] ?? "", "构建": Setup.ownBuild, "插件构建": Setup.pluginBuild])
            + "\nmacOS \(os)\n" + tr("登录项：{状态}", ["状态": login]) + "\n" + status)
            .replacingOccurrences(of: NSHomeDirectory(), with: "~")
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { onboarding != nil }
    func applicationWillTerminate(_ notification: Notification) { onboarding?.setup.stopInstall() }
    static func run() -> Never {
        if up { exit(0) }
        let delegate = Revive()
        NSApplication.shared.setActivationPolicy(.accessory)
        NSApp.appearance = Theme.appearance()
        NSApplication.shared.delegate = delegate
        withExtendedLifetime(delegate) { NSApplication.shared.run() }
        exit(0)
    }
}

// Opened from Finder as an installed app newer than the plugin: its own package
// upgrades the plugin, keeping the account and the login item's on/off state;
// only then does the new host start this app on its pipe. Done means that panel
// reported the plugin of this build (main.swift clears upgrade.to and says so).
final class Upgrade: NSObject, NSApplicationDelegate, NSWindowDelegate {
    let setup = Setup(bridged: false)
    lazy var window: NSWindow = {
        let w = NSWindow(contentRect: .zero, styleMask: [.titled, .closable], backing: .buffered, defer: false)
        w.title = tr("升级 Deepfall")
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.contentViewController = NSHostingController(rootView: UpgradeView(setup: setup, retry: { [weak self] in self?.start() }))
        return w
    }()
    // Seconds left for the new panel to report back; nil while not waiting.
    private var waiting: Int?
    func applicationDidFinishLaunching(_ notification: Notification) {
        Setup.installMainMenu()
        var centre = true
        Setup.present(window, size: NSSize(width: 440, height: 180), center: &centre)
        // Never stops a running task: once the old panel quits, which ends its host, this continues.
        // A menu bar app sends no termination notification, so its exit is polled, as is the report.
        Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.tick() }
        DistributedNotificationCenter.default().addObserver(forName: .init("app.deepfall.upgraded"), object: nil, queue: .main) { [weak self] _ in self?.tick() }
        // The login item keeps its account, custom keychain item name included.
        setup.keepAccount = true
        // Failed at this build before: opened by hand, it offers a retry instead of running again.
        if UserDefaults.standard.integer(forKey: "upgrade.failed") == Setup.ownBuild { setup.install = .failed(tr("上次没有成功，可点「重试」再试一次。")) }
        else { start() }
    }
    private func tick() {
        if setup.install == .idle { return start() }
        guard let left = waiting else { return }
        CFPreferencesAppSynchronize(kCFPreferencesCurrentApplication)
        if UserDefaults.standard.integer(forKey: "upgrade.to") != Setup.ownBuild {
            UserDefaults.standard.removeObject(forKey: "upgrade.failed")
            Upgrade.trashOlder()
            exit(0)
        }
        if left > 0 { waiting = left - 1 } else { fail(tr("新版后台没有及时回应。")) }
    }
    // Rewriting the login item keeps its switch (bin/deepfall install). None before the first
    // attempt, kept for a retry, counts as off: it is written for the new plugin, then kept off.
    lazy var disabled = Setup.agent.isEmpty
    func start() {
        let me = ProcessInfo.processInfo.processIdentifier
        waiting = nil
        setup.install = .idle
        if NSRunningApplication.runningApplications(withBundleIdentifier: "app.deepfall.panel").contains(where: { $0.processIdentifier != me }) {
            setup.step = tr("检测到 Deepfall 新版本：请先确认没有正在执行的任务，从菜单栏退出旧版 Deepfall，退出后自动继续升级。")
            return
        }
        // Marked before the plugin is touched: until the new panel reports, opening this app recovers.
        UserDefaults.standard.set(Setup.ownBuild, forKey: "upgrade.to")
        setup.installed = { [weak self] ok in
            guard ok, Setup.pluginBuild == Setup.ownBuild else { self?.fail(ok ? tr("安装后的后台插件版本仍不一致。") : nil); return }
            self?.restart()
        }
        // The plugin of this build is already in place (an earlier try): restart the background only,
        // unless that already failed at this build; then Retry installs the package again.
        if Setup.pluginBuild == Setup.ownBuild, UserDefaults.standard.integer(forKey: "upgrade.failed") != Setup.ownBuild { setup.install = .done; setup.progress = 0.9; restart() } else { setup.startInstall() }
    }
    private func restart() {
        let disabled = self.disabled
        setup.step = tr("正在重新启动后台…")
        setup.activate { [weak self] ok in
            guard let self else { return }
            if !ok { return self.fail(tr("后台没有重启成功。")) }
            if disabled { Setup.run("/bin/launchctl", ["disable", Settings.job]) }
            self.setup.step = tr("正在等新版小窗回应…")
            self.waiting = 45
        }
    }
    // An older Deepfall.app left in the other Applications folder goes to the Trash: Spotlight lists one.
    static func trashOlder() {
        for path in ["/Applications/Deepfall.app", NSHomeDirectory() + "/Applications/Deepfall.app"] where path != Bundle.main.bundlePath {
            guard let other = Bundle(path: path), other.bundleIdentifier == "app.deepfall.panel", Setup.build(other.infoDictionary) < Setup.ownBuild else { continue }
            try? FileManager.default.trashItem(at: URL(fileURLWithPath: path), resultingItemURL: nil)
        }
    }
    func fail(_ why: String?) {
        waiting = nil
        UserDefaults.standard.set(Setup.ownBuild, forKey: "upgrade.failed")
        if let why { setup.install = .failed(why) }
    }
    // Closing the window must not cut off writing the plugin, restarting the background or the wait
    // for the new panel; waiting for the old version to quit, or after a failure, it closes.
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if case .failed = setup.install { return true }
        return setup.install == .idle
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    // Closed after a failure: the old version runs as before; this build is not tried again on its own.
    func applicationWillTerminate(_ notification: Notification) {
        setup.stopInstall()
        if case .failed = setup.install { _ = Setup.wake() }
    }
}

struct UpgradeView: View {
    @ObservedObject var setup: Setup
    let retry: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(tr("升级到 Deepfall {版本}", ["版本": Bundle.main.infoDictionary?["CFBundleShortVersionString"] ?? ""])).font(.headline)
            if case .failed(let why) = setup.install {
                Label(tr("升级没有完成：{原因}", ["原因": why]), systemImage: "exclamationmark.triangle.fill").foregroundStyle(.orange).lineLimit(3)
                HStack {
                    // Only an older plugin still in place keeps working after this window closes.
                    if (1..<Setup.ownBuild).contains(Setup.pluginBuild) {
                        Text(tr("关闭本窗口将继续使用旧版。")).font(.caption).foregroundStyle(.secondary)
                    } else {
                        Link(tr("重试不行就重新下载安装"), destination: URL(string: "https://github.com/kingcharleslzy-ai/deepfall/releases/latest")!).font(.caption)
                    }
                    Spacer(); Button(tr("重试"), action: retry)
                }
            } else {
                ProgressView(value: setup.progress)
                Text(setup.install == .running ? setup.stepLine : setup.step).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }.padding(20).frame(width: 440)
    }
}

// The theme for every window: 跟随系统 (nil) by default, or light or dark. A color below carries both looks and
// resolves when drawn; a layer's CGColor is fixed, so `paint` sets those again whenever the look changes.
enum Theme {
    static var choices: [(String, String)] { [("system", tr("跟随系统")), ("light", tr("浅色")), ("dark", tr("深色"))] }
    static var value: String { UserDefaults.standard.string(forKey: "theme") ?? "system" }
    static func appearance(_ v: String = value) -> NSAppearance? {
        v == "light" ? NSAppearance(named: .aqua) : v == "dark" ? NSAppearance(named: .darkAqua) : nil
    }
}
func tone(_ dark: NSColor, _ light: NSColor) -> NSColor {
    NSColor(name: nil) { $0.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light }
}
// Text on the glass, its base, its edge, the brand blue and a warning orange that stays readable on white.
func ink(_ a: CGFloat = 1) -> NSColor { tone(NSColor(white: 1, alpha: a), NSColor(srgbRed: 0.09, green: 0.1, blue: 0.12, alpha: a)) }
func base(_ a: CGFloat) -> NSColor { tone(NSColor(srgbRed: 0.038, green: 0.063, blue: 0.094, alpha: a), NSColor(srgbRed: 0.98, green: 0.985, blue: 0.99, alpha: min(a + 0.12, 0.96))) }
let edge = tone(NSColor(white: 1, alpha: 0.15), NSColor(white: 0, alpha: 0.13))
let brand = tone(NSColor(srgbRed: 0.28, green: 0.87, blue: 1, alpha: 1), NSColor(srgbRed: 0, green: 0.43, blue: 0.7, alpha: 1))
let warm = tone(.systemOrange, NSColor(srgbRed: 0.66, green: 0.26, blue: 0, alpha: 1))

let whaleBlue = Color(nsColor: brand), onBrand = Color(nsColor: tone(.black, .white))

struct OnboardingView: View {
    @ObservedObject var flow: Onboarding
    @ObservedObject var setup: Setup
    // The optional folder row: how many of the three were granted, nil until clicked. Never asked unless clicked.
    @State private var folders: Int?
    @State private var granting = false

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                ForEach(Card.shown, id: \.self) { c in
                    HStack(spacing: 4) {
                        if c < flow.card { Image(systemName: "checkmark").font(.caption2.bold()) }
                        Text(c.label).font(.caption.weight(.medium))
                    }
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Capsule().fill(c == flow.card ? whaleBlue.opacity(0.9) : Color.secondary.opacity(0.12)))
                    .foregroundStyle(c == flow.card ? onBrand : Color.secondary)
                }
            }
            .padding(.top, 34)
            Group {
                switch flow.card {
                case .welcome: welcome
                case .invite: invite
                case .account: account
                case .permissions: permissions
                case .hotkey: hotkey
                case .office: office
                case .trial: trial
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
            .padding(.horizontal, 48).padding(.top, 28)
            Divider()
            HStack {
                if flow.card > .welcome {
                    Button(tr("返回")) { flow.back() }.keyboardShortcut(.cancelAction)
                }
                Spacer()
                Text(flow.busy.isEmpty ? OnboardingFlow.gate(flow.card, setup) ?? instead : flow.busy)
                    .font(.callout).foregroundStyle(.secondary)
                if flow.card == .invite, !setup.trialing {
                    Button(tr("没有，用自己的 Key")) { flow.next() }.controlSize(.large)
                } else if flow.card < .office {
                    Button(flow.card == .welcome ? tr("开始设置") : tr("继续")) { flow.next() }
                        .keyboardShortcut(.defaultAction).controlSize(.large)
                        .disabled(OnboardingFlow.gate(flow.card, setup) != nil || !flow.busy.isEmpty)
                }
            }
            .padding(.horizontal, 24).padding(.vertical, 14)
        }
        .frame(width: Onboarding.size.width, height: Onboarding.size.height)
        .onChange(of: setup.install) { flow.settled() }
    }

    // Going on from a company without a key says whose model gets the screenshots.
    var instead: String {
        guard flow.card == .account, let v = setup.chosen else { return "" }
        if v.id == setup.maker {
            guard !setup.saved.contains(setup.shown.id), let other = setup.otherSide(setup.shown) else { return "" }
            return tr("{来源一}的 Key 还没填，先用{来源二}那把", ["来源一": setup.shown.side, "来源二": other.side])
        }
        return tr("{模型一} 还没连上，先用 {模型二}", ["模型一": setup.shown.name, "模型二": v.name])
    }
    func title(_ text: String, _ sub: String) -> some View {
        VStack(spacing: 6) {
            Text(text).font(.system(size: 24, weight: .semibold))
            Text(sub).font(.callout).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }.padding(.bottom, 18)
    }

    var welcome: some View {
        VStack(spacing: 14) {
            Group {
                if let url = Bundle.main.url(forResource: "Whale", withExtension: "svg"), let img = NSImage(contentsOf: url) {
                    Image(nsImage: img).resizable().scaledToFit()
                } else { Image(systemName: "water.waves").resizable().scaledToFit().foregroundStyle(whaleBlue) }
            }.frame(width: 96, height: 96).padding(.top, 10)
            title("Deepfall", tr("专为 DeepSeek 优化的开源版 macOS Skydive"))
            VStack(alignment: .leading, spacing: 14) {
                point("mic.and.signal.meter", tr("按快捷键说话，或者直接打字"), tr("它替你操作眼前的应用，说错了随时改口。"))
                point("square.on.square.dashed", tr("独立隔离，不碰你的日常 DSH"), tr("自带一套专用后台，会话、设置互不影响。"))
                point("hand.raised", tr("你接手它正用的应用，它就让开"), tr("只在你操作它正在用的那个应用时才礼让，空闲几秒后接着做；要停就点小窗「停止」或说「停」。"))
            }.frame(maxWidth: 420, alignment: .leading)
            Text(tr("截图、指令和说话的录音会发给你连上的模型公司，其余都留在这台电脑上。")).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center).padding(.top, 8)
        }
    }
    func point(_ icon: String, _ head: String, _ body: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon).font(.title3).foregroundStyle(whaleBlue).frame(width: 28)
            VStack(alignment: .leading, spacing: 2) { Text(head).font(.headline); Text(body).font(.callout).foregroundStyle(.secondary) }
        }
    }

    @ViewBuilder var invite: some View {
        if let v = Setup.trial {
            VStack(alignment: .leading, spacing: 14) {
                title(tr("有邀请码吗？"), tr("有就填在这儿，直接用 GPT 6.2 Sol，不用自己申请 Key。")).frame(maxWidth: .infinity)
                choice(selected: setup.trialing) {
                    VStack(alignment: .leading, spacing: 8) {
                        if !setup.trialing { HStack { KeyField(setup: setup, vendor: v, prompt: tr("邀请码"), button: tr("开始试用")) } }
                        KeyLine(key: setup.trialing ? .saved : setup.checks[v.id] ?? .none, company: "", saved: setup.welcomed)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
                Text(v.about).font(.callout).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                VendorLinks(vendor: v)
            }
        }
    }

    var account: some View {
        // An address of the user's own is a matter for Settings: in use, it stays so and is not on show here.
        let v = setup.shown.id == "custom" ? Setup.own[0] : setup.shown, key = setup.key(v), own = v.id == "deepseek"
        return VStack(alignment: .leading, spacing: 14) {
            title(tr("连上模型"), setup.trialing ? setup.welcomed : tr("Key 先免费验证一次，通过后才存进本机钥匙串。以后在设置里随时能换。")).frame(maxWidth: .infinity)
            if !setup.older, !setup.trialing {
                VStack(alignment: .leading, spacing: 8) {
                    Picker(tr("用哪家的模型"), selection: Binding(get: { setup.maker }, set: { setup.pick($0) })) {
                        ForEach(Setup.own.filter { $0.id == $0.maker }, id: \.id) { Text($0.name).tag($0.id) }
                    }.pickerStyle(.segmented)
                    Text(v.about).font(.caption).foregroundStyle(.secondary)
                }
            }
            if own, setup.dailyLogin {
                choice(selected: setup.account == "daily") {
                    Image(systemName: "person.crop.circle.badge.checkmark").font(.title2).foregroundStyle(whaleBlue)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tr("本机已登录日常 DSH")).font(.headline)
                        Text(tr("只检查是否已登录，不读取登录文件内容。")).font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button(setup.account == "daily" ? tr("已选用") : tr("一键复用日常 DSH 登录")) {
                        setup.account = "daily"
                        if case .rejected = key { setup.checks[v.id] = nil }
                    }
                        .disabled(setup.account == "daily")
                }
            }
            if !setup.trialing {
                choice(selected: setup.saved.contains(v.id) && (!own || setup.account == "key")) {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text(tr(setup.saved.contains(v.id) ? "{模型} API Key 已存入钥匙串" : "使用 {模型} API Key", ["模型": v.name])).font(.headline)
                            Spacer()
                            VendorLinks(vendor: v)
                        }
                        if v.maker == "kimi" { KimiSide(setup: setup) }
                        HStack {
                            KeyField(setup: setup, vendor: v, prompt: tr(setup.saved.contains(v.id) ? "如需更换，粘贴新的 Key（⌘V）" : "粘贴 {模型} 的 Key（⌘V）", ["模型": v.name])).id(v.id)
                            if own, key == .saved && setup.account != "key" { Button(tr("改用它")) { setup.account = "key" } }
                        }
                        KeyLine(key: key, company: v.company, saved: tr("可以使用"))
                    }
                }
            }
            Spacer(minLength: 0)
            VStack(alignment: .leading, spacing: 6) {
                switch setup.install {
                case .done: Label(tr("后台运行环境已就绪"), systemImage: "checkmark.circle.fill").foregroundStyle(.green)
                case .failed(let why):
                    HStack { Label(why, systemImage: "xmark.octagon.fill").foregroundStyle(.red).lineLimit(2); Spacer()
                        Button(tr("重试")) { setup.install = .idle; setup.startInstall() } }
                default:
                    ProgressView(value: setup.progress)
                    Text(setup.install == .idle ? tr("点“开始设置”后在后台安装运行环境") : tr("后台安装：{步骤}", ["步骤": setup.stepLine]))
                }
            }.font(.callout).foregroundStyle(.secondary).padding(.bottom, 10)
        }
    }
    func choice<V: View>(selected: Bool, @ViewBuilder _ content: () -> V) -> some View {
        HStack(spacing: 12, content: content).padding(14)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.07)))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(selected ? whaleBlue : Color.secondary.opacity(0.18), lineWidth: selected ? 2 : 1))
    }

    var permissions: some View {
        let rows: [(String, String, String, Bool, String)] = [
            ("accessibility", tr("辅助功能"), tr("替你点按和输入。") + Setup.controlHint, setup.accessibility, "Privacy_Accessibility"),
            ("rectangle.dashed.badge.record", tr("屏幕录制"), tr("看清屏幕才知道点哪。在列表里打开 DSH Computer Use；列表里没有，就把旁边提示里的图标拖进去。"), setup.screenRecording, "Privacy_ScreenCapture"),
            ("mic", tr("麦克风"), tr("听你说话，列表里是 Deepfall。只打字可以先跳过。"), setup.microphone == .authorized, "Privacy_Microphone")]
        let first = rows.firstIndex { !$0.3 }
        return VStack(spacing: 10) {
            title(tr("允许三项系统权限"), tr("打开后这里会自动变绿。"))
            ForEach(rows.indices, id: \.self) { i in
                let r = rows[i]
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 12) {
                        Image(systemName: r.3 ? "checkmark.circle.fill" : r.0).font(.title2)
                            .foregroundStyle(r.3 ? Color.green : i == first ? whaleBlue : Color.secondary).frame(width: 30)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(r.1).font(.headline)
                            if !r.3 && i == first { Text(r.2).font(.callout).foregroundStyle(.secondary) }
                            if r.3, r.4 == "Privacy_ScreenCapture", let note = setup.frameNote { Text(note).font(.callout).foregroundStyle(.secondary) }
                        }
                        Spacer()
                        if r.3 { Text(tr("已允许")).foregroundStyle(.green) }
                        else if i == first {
                            Button(r.4 == "Privacy_Microphone" && setup.microphone == .notDetermined ? tr("允许") : tr("去系统设置开启")) { flow.open(r.4) }
                                .buttonStyle(.borderedProminent).tint(whaleBlue)
                        } else { Button(tr("未允许 · 打开")) { flow.open(r.4) }.buttonStyle(.link) }
                    }
                    if !r.3, r.4 == "Privacy_ScreenCapture", flow.asked {
                        HStack(spacing: 4) {
                            Text(tr("已经打开了，这里还没变绿？")).foregroundStyle(.secondary)
                            Button(tr("重启后台")) { flow.restarted = true; flow.restart() }.buttonStyle(.link).disabled(flow.restarted)
                        }.font(.caption).padding(.leading, 42)
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, r.3 || i != first ? 10 : 16)
                .background(RoundedRectangle(cornerRadius: 12).fill(r.3 ? Color.green.opacity(0.08) : Color.secondary.opacity(i == first ? 0.1 : 0.05)))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(r.3 ? Color.green.opacity(0.4) : i == first ? whaleBlue.opacity(0.7) : .clear))
            }
            HStack(spacing: 12) {
                Image(systemName: "folder").font(.title2).foregroundStyle(Color.secondary).frame(width: 30)
                VStack(alignment: .leading, spacing: 2) {
                    Text(tr("桌面、文稿、下载文件夹（可选）")).font(.headline)
                    Text(granting ? tr("系统会依次问三次，点允许就行。") : folders.map { tr($0 == 3 ? "已授权 3/3" : "已授权 {数量}/3，未授的以后用到时系统会再问", ["数量": $0]) } ?? tr("不点也能直接用，以后第一次用到时系统会各问一次。")).font(.callout).foregroundStyle(.secondary)
                }
                Spacer()
                Button(granting ? tr("授权中…") : tr("顺手一次授权")) { grantFolders() }.buttonStyle(.bordered).disabled(granting)
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.05)))
            Text(tr("已允许 {数量}/3", ["数量": rows.filter { $0.3 }.count])).font(.callout).foregroundStyle(.secondary).padding(.top, 6)
        }
    }

    // One read-only listing of each folder, off the main thread: the system asks once per folder, in turn.
    func grantFolders() {
        granting = true
        DispatchQueue.global(qos: .userInitiated).async {
            let home = FileManager.default.homeDirectoryForCurrentUser
            let n = ["Desktop", "Documents", "Downloads"].filter { (try? FileManager.default.contentsOfDirectory(atPath: home.appendingPathComponent($0).path)) != nil }.count
            DispatchQueue.main.async { (folders, granting) = (n, false) }
        }
    }

    var hotkey: some View {
        VStack(spacing: 18) {
            title(tr("唤醒与说话"), tr("按一下唤醒快捷键开始听，再按一下收起并关麦。"))
            Text(setup.hotkey.isEmpty ? tr("未设置") : setup.hotkey)
                .font(.system(size: 34, weight: .medium, design: .rounded))
                .padding(.horizontal, 28).padding(.vertical, 14)
                .background(RoundedRectangle(cornerRadius: 14).fill(Color.secondary.opacity(0.1)))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.secondary.opacity(0.3)))
            HStack(spacing: 8) {
                ForEach(setup.hotkeys.indices, id: \.self) { i in
                    Button(setup.hotkeys[i]) { setup.pickHotkey(i) }
                        .buttonStyle(.bordered).tint(setup.hotkeys[i] == setup.hotkey ? whaleBlue : nil)
                }
            }
            Text(tr("和 Skydive 或其他应用冲突时，点一个别的组合即可。")).font(.caption).foregroundStyle(.secondary)
            HStack(spacing: 12) {
                tile("waveform", tr("持续听"), tr("停顿后自动执行"))
                tile("keyboard", tr("点小窗打字"), tr("回车发出指令"))
                tile("hand.raised", tr("你接手就让开"), tr("只看它正用的应用，空闲 3 秒后继续"))
            }.fixedSize(horizontal: false, vertical: true).padding(.top, 8)
        }
    }
    func tile(_ icon: String, _ head: String, _ sub: String) -> some View {
        VStack(spacing: 6) {
            Image(systemName: icon).font(.title2).foregroundStyle(whaleBlue)
            Text(head).font(.headline)
            Text(sub).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).padding(.vertical, 16).padding(.horizontal, 10)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.07)))
    }

    // Optional: skipping costs nothing; installing runs the settings card's own install and restarts the background after it.
    var office: some View {
        VStack(spacing: 14) {
            title(tr("办公文档直编（Word / Excel / PPT）"), tr("可选一步：装上后可直接精准排版 Word、写带公式的 Excel、改 PPT，约需 30 秒，以后随时可在设置 › 体验里装卸。"))
            if let model = flow.office { OfficeStep(model: model, next: flow.next) }
            else { Button(tr("继续")) { flow.next() }.controlSize(.large) }
        }
    }

    var trial: some View {
        VStack(spacing: 14) {
            title(tr("试跑一句"), tr("点一句，引导窗收起，顶部小窗开始执行。"))
            ForEach([tr("算一下 19 乘 23"), tr("看看当前最前面的窗口是什么")], id: \.self) { prompt in
                Button { flow.finish(prompt) } label: {
                    HStack { Image(systemName: "play.circle.fill").foregroundStyle(whaleBlue); Text(prompt); Spacer() }
                        .font(.title3).padding(14).frame(maxWidth: 420)
                        .background(RoundedRectangle(cornerRadius: 12).fill(Color.secondary.opacity(0.08)))
                }.buttonStyle(.plain)
            }
            Text(setup.hotkey.isEmpty ? tr("也可以现在按 唤醒快捷键，直接说一句。") : tr("也可以现在按 {快捷键}，直接说一句。", ["快捷键": setup.hotkey])).font(.callout).foregroundStyle(.secondary)
            Button(tr("完成，进入待机")) { flow.finish() }.controlSize(.large).padding(.top, 12)
            Text(tr("以后随时可以在顶部菜单栏的 Deepfall 图标 › 设置里“重新运行新手引导”。")).font(.caption).foregroundStyle(.secondary)
        }
    }
}

struct OfficeStep: View {
    @ObservedObject var model: Settings
    let next: () -> Void
    var body: some View {
        VStack(spacing: 16) {
            if let job = model.officeJob {
                ProgressView().controlSize(.small)
                Text(model.officeLine).font(.callout).foregroundStyle(.secondary)
                Button(tr("取消")) { job.terminate() }
                Text(tr("装好后后台会自动重启一次，回到这里继续。")).font(.caption).foregroundStyle(.secondary)
            } else if let mb = model.officeMB {
                Label(tr("已就绪，约 {大小} MB", ["大小": mb]), systemImage: "checkmark.circle.fill").font(.title3).foregroundStyle(.green)
                Button(tr("继续")) { next() }.keyboardShortcut(.defaultAction).controlSize(.large)
            } else {
                if !model.officeNote.isEmpty { Text(model.officeNote).font(.callout).foregroundStyle(.orange).multilineTextAlignment(.center) }
                Button(tr("顺手安装")) { model.office("install", reopen: nil) }
                    .buttonStyle(.borderedProminent).tint(whaleBlue).controlSize(.large)
                Button(tr("暂不安装，立即开始")) { next() }.keyboardShortcut(.defaultAction).controlSize(.large)
                Text(tr("下载约 40 MB，占用约 120 MB，只放在它自己的文件夹里，不碰系统 Python。")).font(.caption).foregroundStyle(.secondary)
            }
        }.frame(maxWidth: 420).onAppear { if model.officeJob == nil { model.officeSize() } }
    }
}
