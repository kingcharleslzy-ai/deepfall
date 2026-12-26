import Foundation

// The language of everything this app shows: Chinese, or English from en.lproj. The Chinese line in the code is the key:
// tr("已用 {n} 秒", ["n": 3]) is that line in Chinese, and its English otherwise, or the Chinese when none is written yet.
enum Lang {
    // Kept in the app's own preferences only; the host is told by the `lang` message.
    enum Choice: String { case system, zh, en }
    private(set) static var english = false
    static var choice: Choice { UserDefaults.standard.string(forKey: "lang").flatMap(Choice.init) ?? .system }
    private static let table = Bundle.main.path(forResource: "en", ofType: "lproj").flatMap(Bundle.init(path:))
    static func look(_ line: String) -> String { table?.localizedString(forKey: line, value: line, table: nil) ?? line }

    static func choose(_ to: Choice) { UserDefaults.standard.set(to.rawValue, forKey: "lang"); settle() }
    // First thing in every launch, before AppKit reads the languages: its own panels and buttons then match. A new
    // install follows the system; one that comes from a version without this choice stays Chinese.
    static func settle() {
        let saved = UserDefaults.standard
        if saved.object(forKey: "lang") == nil {
            let upgraded = OnboardingFlow.done || (1..<max(Setup.ownBuild, 1)).contains(Setup.pluginBuild)
            saved.set((upgraded ? Choice.zh : .system).rawValue, forKey: "lang")
        }
        // Only a list this app wrote itself is taken back; one set for it in System Settings counts as the system's.
        if saved.bool(forKey: "lang.forced") { for key in ["AppleLanguages", "lang.forced"] { saved.removeObject(forKey: key) } }
        let preferred = saved.stringArray(forKey: "AppleLanguages") ?? Locale.preferredLanguages
        let chinese = { (id: String?) in ["zh", "yue", "wuu"].contains { id?.hasPrefix($0) == true } }
        english = choice == .system ? !chinese(preferred.first) : choice == .en
        if chinese(Bundle.preferredLocalizations(from: ["en", "zh-Hans", "zh-Hant"], forPreferences: preferred).first) == english {
            saved.set([english ? "en" : "zh-Hans"], forKey: "AppleLanguages")
            saved.set(true, forKey: "lang.forced")
        }
        // The plugin's scripts started from here say their steps in it too.
        setenv("DEEPFALL_LANG", english ? "en" : "zh", 1)
    }
}
// One pass, so what goes into a slot is never read as a slot again; a slot with no value here stays as it is written.
func tr(_ line: String, _ values: [String: Any] = [:]) -> String {
    let text = Lang.english ? Lang.look(line) : line
    return values.isEmpty ? text : text.replacing(#/\{(\w+)\}/#) { hit in values[String(hit.1)].map { "\($0)" } ?? String(hit.0) }
}
