#if DEEPFALL_SPARKLE
import AppKit
import Network
@preconcurrency import Sparkle

// Only the dmg's Deepfall.app is built with this file (packaging/build-dmg.sh). Sparkle
// (MIT, third-party/LICENSE.Sparkle) owns the update window, download, EdDSA and Apple
// signature checks, swap and relaunch; the relaunched app then upgrades the plugin the way
// a dragged-in copy does (Upgrade in Onboarding.swift). Written here: one check when the
// resident panel starts, a single consent per update, and the wait for a quiet moment.
final class AutoUpdate: NSObject, ObservableObject, SPUUpdaterDelegate, SPUStandardUserDriverDelegate {
    // An installed app with its package, running the plugin of its own build. A development
    // override or a copy elsewhere keeps the manual check in settings.
    static var eligible: Bool {
        ProcessInfo.processInfo.environment["DEEPFALL_PANEL_APP"] == nil && Setup.packed && Setup.pluginBuild == Setup.ownBuild
    }
    unowned let app: Deepfall
    private lazy var driver: Driver = { let d = Driver(hostBundle: .main, delegate: self); d.owner = self; return d }()
    lazy var updater = SPUUpdater(hostBundle: .main, applicationBundle: .main, userDriver: driver, delegate: self)
    @Published var canCheck = true
    private var started = false, monitor: NWPathMonitor?
    fileprivate var consented = false
    private var waiting: CheckedContinuation<SPUUserUpdateChoice, Never>?

    init(app: Deepfall) { self.app = app }

    // Checks on: one background check right after the start, as Sparkle documents for a check
    // on every launch, once the network is up (at most a minute after login); Sparkle checks
    // again every 12 hours. Checks off: the updater starts and nothing goes out.
    func start() {
        guard updater.automaticallyChecksForUpdates else { return launch(check: false) }
        let m = NWPathMonitor()
        m.pathUpdateHandler = { [weak self] path in
            if path.status == .satisfied { DispatchQueue.main.async { self?.launch(check: true) } }
        }
        m.start(queue: .main)
        monitor = m
        DispatchQueue.main.asyncAfter(deadline: .now() + 60) { [weak self] in self?.launch(check: false) }
    }
    private func launch(check: Bool) {
        monitor?.cancel()
        monitor = nil
        guard !started else { return }
        started = true
        guard (try? updater.start()) != nil else { app.updates = nil; return }
        updater.publisher(for: \.canCheckForUpdates).assign(to: &$canCheck)
        if check, updater.automaticallyChecksForUpdates, !updater.sessionInProgress { updater.checkForUpdatesInBackground() }
    }
    // The settings button and the tray item: ends the wait for the network, then checks in front,
    // or brings forward the update window already open.
    func checkNow() {
        launch(check: false)
        updater.checkForUpdates()
    }

    // The user's own "Install Update" is the one consent for this session; Sparkle's second
    // "Install and Relaunch" step is answered for them. Any other choice or the session's end clears it.
    func updater(_ updater: SPUUpdater, userDidMake choice: SPUUserUpdateChoice, forUpdate updateItem: SUAppcastItem, state: SPUUserUpdateState) {
        consented = choice == .install
    }
    // From the consent to install until the app quits or the session ends, new tasks are held back.
    @MainActor fileprivate func whenQuiet() async -> SPUUserUpdateChoice {
        app.holding = true
        if !app.busy { return .install }
        app.say(tr("手上这件做完我就自动升级。不想等的话，点菜单栏图标选「先不升级」"), seconds: 0)
        line = app.told
        return await withCheckedContinuation { waiting = $0 }
    }
    // Which of the panel's lines says so.
    private var line: Int?
    // Only the wait can be skipped from the tray menu.
    var waits: Bool { waiting != nil }
    // Called on each render of the panel: the first quiet moment installs.
    func settled() { if waiting != nil, !app.busy { finish(.install) } }
    // On this step .skip cancels the prepared install, so nothing installs on quit, and does not
    // mark the version skipped (SPUUserDriver.h; SPUCoreBasedUpdateDriver.m cancelUpdate);
    // .dismiss would still install it when the app quits.
    func cancel() {
        app.say(tr("好，这次先不升级。想升级了，去设置里点「检查更新」"), seconds: 5)
        finish(.skip)
    }
    // Taken and cleared before it resumes; handed to Sparkle, the hold stays.
    private func finish(_ choice: SPUUserUpdateChoice) {
        let waiting = self.waiting
        self.waiting = nil
        app.holding = choice == .install
        if choice != .install { consented = false }
        waiting?.resume(returning: choice)
    }
    // Checks switched off: a background check already scheduled does not go out (SPUUpdater.m
    // reschedules a second later); a check by hand still does.
    func updater(_ updater: SPUUpdater, mayPerform updateCheck: SPUUpdateCheck) throws {
        if updateCheck == .updatesInBackground, !updater.automaticallyChecksForUpdates {
            throw NSError(domain: SUSparkleErrorDomain, code: Int(SUError.noUpdateError.rawValue), userInfo: [NSLocalizedDescriptionKey: "Automatic checks are off."])
        }
    }
    // The session ended, the installer gone included: a wait still open is settled once with .skip,
    // input comes back and the waiting line goes.
    func updater(_ updater: SPUUpdater, didFinishUpdateCycleFor updateCheck: SPUUpdateCheck, error: (any Error)?) { ended() }
    private func ended() {
        finish(.skip)
        if app.told == line { app.notice = ""; app.render() }
    }

    // A menu bar app: a scheduled find also shows in the tray menu, which brings the alert forward.
    var supportsGentleScheduledUpdateReminders: Bool { true }
    func standardUserDriverWillHandleShowingUpdate(_ handleShowingUpdate: Bool, forUpdate update: SUAppcastItem, state: SPUUserUpdateState) {
        if !state.userInitiated { app.newVersion = update.displayVersionString }
    }
    func standardUserDriverDidReceiveUserAttention(forUpdate update: SUAppcastItem) { app.newVersion = nil }
    func standardUserDriverWillFinishUpdateSession() {
        app.newVersion = nil
        ended()
    }
}

final class Driver: SPUStandardUserDriver {
    weak var owner: AutoUpdate?
    override func showReadyToInstallAndRelaunch() async -> SPUUserUpdateChoice {
        guard let owner, owner.consented else { return await super.showReadyToInstallAndRelaunch() }
        return await owner.whenQuiet()
    }
}
#endif
