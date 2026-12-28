import AppKit

// 只指不点: the model sends one guide_screen plan — highlighted frames, directional arrows, separate callout
// bubbles and coloured sticky notes with typed text. Every rect is in global top-left points. A transparent
// click-through panel covers the target window's screen, follows it while it only moves, and goes at the first
// real press or scroll, a resize, a closed or hidden window, another app in front, or after 30 seconds. It stays
// out of screen capture and never reports back to the plugin, so it never counts as activity or idleness.
final class Guide {
    private enum Kind { case box, ellipse, underline, highlight, spot, arrow, bubble, note }
    private struct Mark {
        let kind: Kind
        var rect: CGRect?
        let color: NSColor
        let text: String
        let tone: String
        let side: String
        let fontSize: CGFloat
        let typing: Bool
    }
    private struct Placed {
        let anchor: CGRect?
        let rect: CGRect
        let text: String
        let color: NSColor
        let tone: String
        let fontSize: CGFloat
        let typing: Bool
        let order: Int
        let padW: CGFloat, padH: CGFloat, padX: CGFloat, minW: CGFloat, minH: CGFloat, maxText: CGFloat
        let grow: String
    }
    private struct Arrow {
        let from: CGPoint
        let to: CGPoint
        let color: NSColor
        let link: Int?
    }
    private struct State {
        let pid: pid_t
        let id: CGWindowID
        var window: CGRect
        var marks: [Mark]
        let duration: TimeInterval
    }

    private final class Layer: NSView {
        override var isFlipped: Bool { true }
        var origin = CGPoint.zero
        var boxes: [(CGRect, NSColor)] = []
        var ellipses: [(CGRect, NSColor)] = []
        var underlines: [(CGRect, NSColor)] = []
        var highlights: [(CGRect, NSColor)] = []
        var spots: [(CGRect, NSColor)] = []
        var arrows: [Arrow] = []
        var bubbles: [Placed] = []
        var notes: [Placed] = []
        var reveal: Double = 0

        private func rounded(_ r: CGRect, _ radius: CGFloat) -> NSBezierPath {
            NSBezierPath(roundedRect: r, xRadius: min(radius, min(r.width, r.height) / 2), yRadius: min(radius, min(r.width, r.height) / 2))
        }
        private func strokeContrast(_ path: NSBezierPath, _ accent: NSColor, core: CGFloat) {
            path.lineJoinStyle = .round
            path.lineCapStyle = .round
            accent.withAlphaComponent(0.11).setStroke()
            path.lineWidth = core + 7
            path.stroke()
            NSColor(calibratedRed: 0.043, green: 0.071, blue: 0.125, alpha: 0.23).setStroke()
            path.lineWidth = core + 3
            path.stroke()
            accent.setStroke()
            path.lineWidth = core
            path.stroke()
        }
        private func local(_ r: CGRect) -> CGRect { r.offsetBy(dx: -origin.x, dy: -origin.y) }
        private func local(_ p: CGPoint) -> CGPoint { CGPoint(x: p.x - origin.x, y: p.y - origin.y) }
        private func text(_ value: String, _ color: NSColor, size: CGFloat, weight: NSFont.Weight = .medium) -> NSAttributedString {
            let paragraph = NSMutableParagraphStyle()
            paragraph.lineSpacing = max(3, size * 0.2)
            paragraph.lineBreakMode = .byWordWrapping
            return NSAttributedString(string: value, attributes: [
                .font: NSFont.systemFont(ofSize: size, weight: weight), .foregroundColor: color, .paragraphStyle: paragraph,
            ])
        }
        private func noteInk(_ paper: NSColor) -> NSColor {
            guard let c = paper.usingColorSpace(.sRGB) else { return NSColor(calibratedWhite: 0.08, alpha: 1) }
            let luminance = 0.2126 * c.redComponent + 0.7152 * c.greenComponent + 0.0722 * c.blueComponent
            return luminance >= 0.52 ? NSColor(calibratedRed: 0.105, green: 0.125, blue: 0.157, alpha: 1) : NSColor(calibratedWhite: 0.985, alpha: 1)
        }
        private func darken(_ color: NSColor, _ factor: CGFloat) -> NSColor {
            guard let c = color.usingColorSpace(.sRGB) else { return color }
            return NSColor(calibratedRed: c.redComponent * factor, green: c.greenComponent * factor, blue: c.blueComponent * factor, alpha: 1)
        }
        private func edge(_ r: CGRect, toward p: CGPoint) -> CGPoint {
            let c = CGPoint(x: r.midX, y: r.midY), dx = p.x - c.x, dy = p.y - c.y
            guard abs(dx) > 0.001 || abs(dy) > 0.001 else { return c }
            if abs(dx) * r.height > abs(dy) * r.width {
                let x = c.x + (dx > 0 ? r.width / 2 : -r.width / 2)
                return CGPoint(x: x, y: c.y + dy * abs((x - c.x) / dx))
            }
            let y = c.y + (dy > 0 ? r.height / 2 : -r.height / 2)
            return CGPoint(x: c.x + dx * abs((y - c.y) / dy), y: y)
        }
        // Reveal one grapheme cluster at a time (emoji and composed characters never split), with a short stagger.
        private func typed(_ text: String, _ order: Int, _ typing: Bool) -> String {
            if !typing { return text }
            let chars = Array(text)
            guard !chars.isEmpty else { return "" }
            let duration = min(2.4, max(0.55, Double(chars.count) * 0.045))
            let local = reveal - Double(order) * 0.16
            if local <= 0 { return "" }
            var count = Int(floor(Double(chars.count) * min(1, local / duration)))
            if count < 1 { count = 1 }
            return count >= chars.count ? text : String(chars.prefix(count))
        }
        private func growMode(_ whole: CGRect, _ anchor: CGRect?) -> String {
            guard let a = anchor else { return "topLeft" }
            if whole.maxY <= a.minY + 2 { return "up" }
            if whole.minY >= a.maxY - 2 { return "down" }
            if whole.maxX <= a.minX + 2 { return "left" }
            if whole.minX >= a.maxX - 2 { return "right" }
            return "topLeft"
        }
        private func grew(_ whole: CGRect, _ textSize: CGSize, _ item: Placed) -> CGRect {
            let w = min(whole.width, max(min(item.minW, whole.width), ceil(textSize.width) + item.padW))
            let h = min(whole.height, max(min(item.minH, whole.height), ceil(textSize.height) + item.padH))
            var x = whole.minX, y = whole.minY
            if item.grow == "up" { x = whole.midX - w / 2; y = whole.maxY - h }
            else if item.grow == "down" { x = whole.midX - w / 2; y = whole.minY }
            else if item.grow == "left" { x = whole.maxX - w; y = whole.midY - h / 2 }
            else if item.grow == "right" { x = whole.minX; y = whole.midY - h / 2 }
            return CGRect(x: x, y: y, width: w, height: h)
        }
        // Current card rect and the text visible at this moment. The final footprint stays fixed for placement,
        // while the visible card grows away from the edge nearest its target.
        private func fitted(_ item: Placed, note: Bool) -> (CGRect, NSAttributedString, CGSize) {
            let ink = note ? noteInk(item.color) : (item.tone != "dark"
                ? NSColor(calibratedRed: 0.065, green: 0.075, blue: 0.10, alpha: 1)
                : NSColor(calibratedWhite: 0.98, alpha: 1))
            let attr = text(typed(item.text, item.order, item.typing), ink, size: item.fontSize)
            let size = attr.boundingRect(with: NSSize(width: item.maxText, height: 10000), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil).size
            return (grew(item.rect, size, item), attr, size)
        }

        override func draw(_ dirtyRect: NSRect) {
            let bubbleStates = bubbles.map { ($0, fitted($0, note: false)) }
            let noteStates = notes.map { ($0, fitted($0, note: true)) }
            for (global, accent) in highlights {
                let r = local(global.insetBy(dx: -8, dy: -5))
                accent.withAlphaComponent(0.19).setFill()
                rounded(r, 12).fill()
            }
            for (global, accent) in boxes {
                let r = local(global.insetBy(dx: -5, dy: -5))
                let path = rounded(r, 12)
                accent.withAlphaComponent(0.055).setFill()
                path.fill()
                strokeContrast(path, accent, core: 3.1)
            }
            for (global, accent) in ellipses {
                let r = local(global.insetBy(dx: -9, dy: -9))
                let path = NSBezierPath(ovalIn: r)
                accent.withAlphaComponent(0.095).setFill()
                path.fill()
                strokeContrast(path, accent, core: 3.4)
            }
            for (global, accent) in spots {
                let r = local(global)
                let mid = CGPoint(x: r.midX, y: r.midY), radius = max(20, max(r.width, r.height) * 0.55 + 10)
                let ring = NSBezierPath(ovalIn: CGRect(x: mid.x - radius, y: mid.y - radius, width: radius * 2, height: radius * 2))
                accent.withAlphaComponent(0.105).setFill()
                ring.fill()
                strokeContrast(ring, accent, core: 3.2)
                NSColor(calibratedRed: 0.043, green: 0.071, blue: 0.125, alpha: 0.59).setFill()
                NSBezierPath(ovalIn: CGRect(x: mid.x - 6.5, y: mid.y - 6.5, width: 13, height: 13)).fill()
                accent.setFill()
                NSBezierPath(ovalIn: CGRect(x: mid.x - 4.6, y: mid.y - 4.6, width: 9.2, height: 9.2)).fill()
            }
            for (global, accent) in underlines {
                let r = local(global), y = r.maxY + 7
                let line = NSBezierPath()
                line.move(to: CGPoint(x: r.minX - 3, y: y))
                line.line(to: CGPoint(x: r.maxX + 3, y: y))
                strokeContrast(line, accent, core: 4.6)
            }
            for arrow in arrows {
                let ink = local(arrow.to)
                var globalFrom = arrow.from
                if let i = arrow.link, i < bubbleStates.count {
                    let shown = bubbleStates[i].1
                    globalFrom = edge(shown.0.insetBy(dx: -4, dy: -4), toward: arrow.to)
                }
                let from = local(globalFrom), to = ink
                let dx = to.x - from.x, dy = to.y - from.y, distance = hypot(dx, dy)
                guard distance > 1 else { continue }
                let ux = dx / distance, uy = dy / distance
                let head = min(19, max(12, distance * 0.34)), half = head * 0.55
                let base = CGPoint(x: to.x - ux * head * 0.8, y: to.y - uy * head * 0.8)
                let line = NSBezierPath()
                line.move(to: from)
                line.line(to: base)
                strokeContrast(line, arrow.color, core: 4.6)
                let tip = NSBezierPath()
                tip.move(to: to)
                tip.line(to: CGPoint(x: base.x - uy * half, y: base.y + ux * half))
                tip.line(to: CGPoint(x: base.x + uy * half, y: base.y - ux * half))
                tip.close()
                tip.lineJoinStyle = .round
                arrow.color.withAlphaComponent(0.18).setStroke()
                tip.lineWidth = 9.3
                tip.stroke()
                NSColor(calibratedRed: 0.043, green: 0.071, blue: 0.125, alpha: 0.31).setStroke()
                tip.lineWidth = 4.2
                tip.stroke()
                arrow.color.setFill()
                tip.fill()
            }
            for (i, bubble) in bubbles.enumerated() {
                let state = bubbleStates[i].1
                let r = local(state.0), bounds = state.2
                let light = bubble.tone != "dark"
                let fill = light ? NSColor(calibratedWhite: 1, alpha: 0.995) : NSColor(calibratedRed: 0.063, green: 0.086, blue: 0.137, alpha: 0.98)
                let radius = min(22, r.height / 2)
                let path = rounded(r, radius)
                let shadow = NSShadow()
                shadow.shadowColor = NSColor.black.withAlphaComponent(0.22)
                shadow.shadowBlurRadius = 24
                shadow.shadowOffset = NSSize(width: 0, height: -6)
                NSGraphicsContext.saveGraphicsState()
                shadow.set()
                fill.setFill()
                path.fill()
                NSGraphicsContext.restoreGraphicsState()
                let edge = light ? NSColor(calibratedRed: 0.059, green: 0.09, blue: 0.165, alpha: 0.17) : NSColor.white.withAlphaComponent(0.15)
                edge.setStroke()
                path.lineWidth = 1.15
                path.stroke()
                if r.height >= 26, r.width >= 28 {
                    let barH = max(10, r.height - 22), barW = min(4, r.width - 20)
                    let bar = rounded(CGRect(x: r.minX + 10, y: r.midY - barH / 2, width: barW, height: barH), barW / 2)
                    bubble.color.withAlphaComponent(0.9).setFill()
                    bar.fill()
                }
                state.1.draw(with: CGRect(x: r.minX + bubble.padX + 2, y: max(r.minY + 12, r.midY - bounds.height / 2),
                                          width: max(1, r.width - 2 * bubble.padX - 2), height: max(1, r.height - 24)),
                             options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
            }
            for (i, note) in notes.enumerated() {
                let state = noteStates[i].1
                let r = local(state.0), bounds = state.2
                let path = rounded(r, 18)
                let shadow = NSShadow()
                shadow.shadowColor = NSColor.black.withAlphaComponent(0.28)
                shadow.shadowBlurRadius = 22
                shadow.shadowOffset = NSSize(width: 0, height: -7)
                NSGraphicsContext.saveGraphicsState()
                shadow.set()
                note.color.withAlphaComponent(0.975).setFill()
                path.fill()
                NSGraphicsContext.restoreGraphicsState()
                NSColor.white.withAlphaComponent(0.06).setFill()
                path.fill()
                darken(note.color, 0.62).withAlphaComponent(0.53).setStroke()
                path.lineWidth = 1.25
                path.stroke()
                state.1.draw(with: CGRect(x: r.minX + note.padX, y: max(r.minY + 13, r.midY - bounds.height / 2),
                                          width: max(1, r.width - 2 * note.padX), height: max(1, r.height - 26)),
                             options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
            }
        }
    }

    private let win = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    private let layer = Layer()
    private var state: State?
    private var since = 0.0, front: pid_t?, timer: Timer?
    var gone: () -> Void = {}
    var shown: Bool { state != nil }
    // The marked window, in window-list coordinates (top left first), for the pet to keep out of its way.
    var window: CGRect? { state?.window }

    init() {
        win.level = .statusBar
        win.ignoresMouseEvents = true
        win.sharingType = .none
        (win.backgroundColor, win.isOpaque, win.hasShadow) = (.clear, false, false)
        win.collectionBehavior = [.transient, .ignoresCycle, .fullScreenAuxiliary, .canJoinAllSpaces]
        win.contentView = layer
    }
    func paint() { layer.needsDisplay = true }

    private static func color(_ value: String) -> NSColor {
        let hex = value.hasPrefix("#") ? String(value.dropFirst()) : value
        guard hex.count == 6, let n = Int(hex, radix: 16) else { return .systemYellow }
        return NSColor(calibratedRed: CGFloat((n >> 16) & 255) / 255, green: CGFloat((n >> 8) & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1)
    }
    private static func rect(_ value: Any?) -> CGRect? {
        guard let a = value as? [Double], a.count == 4, a.allSatisfy({ $0.isFinite }), a[2] > 0, a[3] > 0 else { return nil }
        return CGRect(x: a[0], y: a[1], width: a[2], height: a[3])
    }
    private static func parse(_ d: [String: Any], fallback: String) -> [Mark] {
        var result: [Mark] = []
        if let raw = d["marks"] as? [[String: Any]] {
            for one in raw.prefix(64) {
                let kind = one["type"] as? String ?? ""
                guard ["box", "ellipse", "underline", "highlight", "spot", "arrow", "bubble", "note"].contains(kind) else { continue }
                let r = rect(one["rect"])
                if kind != "bubble" && kind != "note" && r == nil { continue }
                let color = Guide.color(one["color"] as? String ?? (kind == "note" ? "#FFE66D" : "#FFD60A"))
                let wantedSide = one["side"] as? String ?? "auto"
                let side = ["auto", "top", "right", "bottom", "left"].contains(wantedSide) ? wantedSide : "auto"
                let rawFont = one["fontSize"] as? Double ?? (kind == "bubble" ? 16 : 18)
                let fontSize = CGFloat(min(28, max(12, rawFont)))
                let typing = one["typing"] as? Bool ?? true
                let line = (one["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if kind == "box", let r { result.append(Mark(kind: .box, rect: r, color: color, text: "", tone: "light", side: "auto", fontSize: fontSize, typing: true)) }
                else if kind == "ellipse", let r { result.append(Mark(kind: .ellipse, rect: r, color: color, text: "", tone: "light", side: "auto", fontSize: fontSize, typing: true)) }
                else if kind == "underline", let r { result.append(Mark(kind: .underline, rect: r, color: color, text: "", tone: "light", side: "auto", fontSize: fontSize, typing: true)) }
                else if kind == "highlight", let r { result.append(Mark(kind: .highlight, rect: r, color: color, text: "", tone: "light", side: "auto", fontSize: fontSize, typing: true)) }
                else if kind == "spot", let r { result.append(Mark(kind: .spot, rect: r, color: color, text: "", tone: "light", side: "auto", fontSize: fontSize, typing: true)) }
                else if kind == "arrow", let r { result.append(Mark(kind: .arrow, rect: r, color: color, text: "", tone: "light", side: side, fontSize: fontSize, typing: true)) }
                else if kind == "bubble" || kind == "note", !line.isEmpty {
                    let tone = one["tone"] as? String == "dark" ? "dark" : "light"
                    result.append(Mark(kind: kind == "note" ? .note : .bubble, rect: r, color: color, text: line, tone: tone, side: side, fontSize: fontSize, typing: typing))
                }
            }
            return result
        }
        // The old single-frame payload: one frame and its sentence in a separate bubble beside it.
        if let r = rect(d["rect"]) {
            result.append(Mark(kind: .box, rect: r, color: .systemYellow, text: "", tone: "light", side: "auto", fontSize: 18, typing: true))
            let line = fallback.trimmingCharacters(in: .whitespacesAndNewlines)
            if !line.isEmpty { result.append(Mark(kind: .bubble, rect: r, color: .systemYellow, text: line, tone: "light", side: "auto", fontSize: 18, typing: true)) }
        }
        return result
    }

    // Global points with the origin top left → AppKit: flipped by the primary screen's height only; x as it is
    // (negative on a screen to the left), never scaled for Retina. The same formula as DSH's WindowFeedback.
    static func flip(_ r: CGRect, _ primary: CGFloat) -> CGRect { CGRect(x: r.minX, y: primary - r.maxY, width: r.width, height: r.height) }
    static func flip(_ p: CGPoint, _ primary: CGFloat) -> CGPoint { CGPoint(x: p.x, y: primary - p.y) }
    // A move shifts the frame by as much; any other size is another layout, so no frame.
    static func follow(_ rect: CGRect, from: CGRect, to: CGRect?) -> CGRect? {
        guard let to, abs(to.width - from.width) <= 1, abs(to.height - from.height) <= 1 else { return nil }
        return rect.offsetBy(dx: to.minX - from.minX, dy: to.minY - from.minY)
    }
    // The same window list the panel already reads, which needs no screen recording: the owner and frame only.
    static func frame(_ id: CGWindowID, _ pid: pid_t) -> CGRect? {
        guard let w = (CGWindowListCopyWindowInfo([.optionIncludingWindow], id) as? [[String: Any]])?.first,
              w[kCGWindowOwnerPID as String] as? pid_t == pid, w[kCGWindowIsOnscreen as String] as? Bool == true,
              let b = w[kCGWindowBounds as String] as? NSDictionary else { return nil }
        return CGRect(dictionaryRepresentation: b)
    }

    // The plugin's guide plan: drawn only while its window is still there, the same app's, the same size, and the
    // marked control at least half on a screen; otherwise the reply alone stands.
    func show(_ d: [String: Any], text: String = "") {
        clear()
        guard let pid = (d["pid"] as? Int).map(pid_t.init), let id = (d["windowId"] as? Int).map(CGWindowID.init),
              let planWindow = Guide.rect(d["window"]), let now = Guide.frame(id, pid) else { return }
        let marks = Guide.parse(d, fallback: text)
        guard !marks.isEmpty, abs(now.width - planWindow.width) <= 1, abs(now.height - planWindow.height) <= 1 else { return }
        let dx = now.minX - planWindow.minX, dy = now.minY - planWindow.minY
        let shifted = marks.map { m -> Mark in
            var copy = m
            copy.rect = m.rect?.offsetBy(dx: dx, dy: dy)
            return copy
        }
        let wanted = d["duration"] as? Double ?? 30
        let duration = wanted.isFinite && wanted >= 0 ? wanted : 30
        state = State(pid: pid, id: id, window: now, marks: shifted, duration: duration)
        since = ProcessInfo.processInfo.systemUptime
        front = NSWorkspace.shared.frontmostApplication?.processIdentifier
        guard layout() else { return clear() }
        let timer = Timer(timeInterval: 0.08, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
        gone()
    }

    private func usable(_ r: CGRect, _ visible: CGRect) -> Bool {
        let on = r.intersection(visible)
        return on.width * on.height * 2 >= r.width * r.height
    }
    private func overlap(_ a: CGRect, _ b: CGRect) -> CGFloat {
        let r = a.intersection(b)
        return r.isNull ? 0 : r.width * r.height
    }
    private func edge(_ r: CGRect, toward p: CGPoint) -> CGPoint {
        let c = CGPoint(x: r.midX, y: r.midY), dx = p.x - c.x, dy = p.y - c.y
        guard abs(dx) > 0.001 || abs(dy) > 0.001 else { return c }
        if abs(dx) * r.height > abs(dy) * r.width {
            let x = c.x + (dx > 0 ? r.width / 2 : -r.width / 2)
            return CGPoint(x: x, y: c.y + dy * abs((x - c.x) / dx))
        }
        let y = c.y + (dy > 0 ? r.height / 2 : -r.height / 2)
        return CGPoint(x: c.x + dx * abs((y - c.y) / dy), y: y)
    }
    // First edge of `r` crossed on the way from `from` to `to`; `to` when the segment never crosses it.
    private func hit(_ r: CGRect, from: CGPoint, to: CGPoint) -> CGPoint {
        let dx = to.x - from.x, dy = to.y - from.y
        var lo = 0.0, hi = 1.0
        let axes: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [(from.x, dx, r.minX, r.maxX), (from.y, dy, r.minY, r.maxY)]
        for (p, d, minV, maxV) in axes {
            if abs(d) < 0.0001 { if p < minV || p > maxV { return to }; continue }
            var a = (minV - p) / d, b = (maxV - p) / d
            if a > b { swap(&a, &b) }
            lo = max(lo, a); hi = min(hi, b)
            if lo > hi { return to }
        }
        if hi < 0 || lo > 1 { return to }
        let t = max(0, lo)
        return CGPoint(x: from.x + dx * t, y: from.y + dy * t)
    }
    private func attributes(_ value: String, size: CGFloat) -> NSAttributedString {
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineSpacing = max(3, size * 0.2)
        paragraph.lineBreakMode = .byWordWrapping
        return NSAttributedString(string: value, attributes: [.font: NSFont.systemFont(ofSize: size, weight: .semibold), .paragraphStyle: paragraph])
    }
    private func size(_ value: String, fontSize: CGFloat, maxText: CGFloat) -> CGSize {
        let b = attributes(value, size: fontSize).boundingRect(with: NSSize(width: maxText, height: 10000), options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
        let padW: CGFloat = maxText > 340 ? 46 : 44
        let padH: CGFloat = maxText > 340 ? 32 : 36
        let minW: CGFloat = maxText > 340 ? 148 : 128
        let minH: CGFloat = maxText > 340 ? 56 : 60
        return CGSize(width: min(maxText + padW, max(minW, ceil(b.width) + padW)), height: max(minH, ceil(b.height) + padH))
    }
    private func place(_ anchor: CGRect, _ size: CGSize, _ side: String, _ gap: CGFloat, _ visible: CGRect, avoiding: [CGRect], targets: [CGRect]) -> CGRect {
        let choices = side == "auto" ? ["top", "bottom", "right", "left"] : [side]
        let safe = visible.insetBy(dx: 12, dy: 12)
        var best = CGRect.zero, score = CGFloat.greatestFiniteMagnitude
        for (order, option) in choices.enumerated() {
            var x = anchor.midX - size.width / 2, y = anchor.minY - gap - size.height
            if option == "bottom" { y = anchor.maxY + gap }
            else if option == "right" { x = anchor.maxX + gap; y = anchor.midY - size.height / 2 }
            else if option == "left" { x = anchor.minX - gap - size.width; y = anchor.midY - size.height / 2 }
            let free = CGPoint(x: min(max(x, safe.minX), max(safe.minX, safe.maxX - size.width)),
                               y: min(max(y, safe.minY), max(safe.minY, safe.maxY - size.height)))
            let rect = CGRect(origin: free, size: size)
            var cost = abs(free.x - x) + abs(free.y - y) + CGFloat(order) * 2
            cost += overlap(rect, anchor) * 2
            for other in avoiding { cost += overlap(rect, other) * 3 }
            for target in targets where target != anchor { cost += overlap(rect, target) * 0.6 }
            if cost < score { score = cost; best = rect }
        }
        return best
    }

    // Free-space placement for bubbles and sticky notes. Side candidates around an anchor come first; if they
    // collide, a coarse grid across the visible screen finds a gap. Overlap dominates, so cards move away from
    // every target and each other before ever covering one. Standalone notes prefer a free edge/corner.
    private func placeFree(anchor: CGRect?, size: CGSize, side: String, gap: CGFloat, visible: CGRect, occupied: [CGRect]) -> CGRect {
        let safe = visible.insetBy(dx: 12, dy: 12)
        let maxX = max(safe.minX, safe.maxX - size.width), maxY = max(safe.minY, safe.maxY - size.height)
        func choice(_ x: CGFloat, _ y: CGFloat) -> CGRect {
            CGRect(x: min(max(x, safe.minX), maxX), y: min(max(y, safe.minY), maxY), width: size.width, height: size.height)
        }
        func score(_ r: CGRect, _ clampCost: CGFloat, _ order: Int) -> CGFloat {
            var cost = clampCost + CGFloat(order) * 2
            for other in occupied { cost += overlap(r, other) * 10000 }
            if let a = anchor {
                cost += hypot(r.midX - a.midX, r.midY - a.midY) * 0.015
            } else {
                let edge = min(min(r.minX - safe.minX, safe.maxX - r.maxX), min(r.minY - safe.minY, safe.maxY - r.maxY))
                let cornerX = safe.maxX - size.width / 2, cornerY = safe.minY + size.height / 2
                cost += edge * 0.04 + hypot(r.midX - cornerX, r.midY - cornerY) * 0.008
            }
            return cost
        }
        if let a = anchor, side != "auto" { return place(a, size, side, gap, visible, avoiding: occupied, targets: []) }
        var best = choice(safe.minX, safe.minY), bestScore = CGFloat.greatestFiniteMagnitude
        func consider(_ x: CGFloat, _ y: CGFloat, _ order: Int = 0) {
            let r = choice(x, y)
            let cost = score(r, abs(r.minX - x) + abs(r.minY - y), order)
            if cost < bestScore { bestScore = cost; best = r }
        }
        if let a = anchor {
            consider(a.midX - size.width / 2, a.minY - gap - size.height, 0)
            consider(a.midX - size.width / 2, a.maxY + gap, 1)
            consider(a.maxX + gap, a.midY - size.height / 2, 2)
            consider(a.minX - gap - size.width, a.midY - size.height / 2, 3)
        }
        let stepX = max(24, min(64, size.width / 6)), stepY = max(24, min(64, size.height / 2))
        var y = safe.minY
        while y <= maxY + 0.01 {
            var x = safe.minX
            while x <= maxX + 0.01 { consider(x, y); x += stepX }
            y += stepY
        }
        consider(maxX, maxY)
        return best
    }
    private func growMode(_ whole: CGRect, _ anchor: CGRect?) -> String {
        guard let a = anchor else { return "topLeft" }
        if whole.maxY <= a.minY + 2 { return "up" }
        if whole.minY >= a.maxY - 2 { return "down" }
        if whole.maxX <= a.minX + 2 { return "left" }
        if whole.minX >= a.maxX - 2 { return "right" }
        return "topLeft"
    }

    // Lay out every mark in global top-left points, then put all of it into one screen-sized transparent layer.
    private func layout() -> Bool {
        guard let state, let primary = NSScreen.screens.first?.frame.height else { return false }
        let points = state.marks.compactMap { $0.rect }
        let all = points.reduce(state.window) { $0.union($1) }
        let home = NSScreen.screens.max { a, b in
            let ia = Guide.flip(all, primary).intersection(a.frame), ib = Guide.flip(all, primary).intersection(b.frame)
            return ia.width * ia.height < ib.width * ib.height
        }
        guard let screen = home else { return false }
        let screenTopLeft = CGRect(x: screen.frame.minX, y: primary - screen.frame.maxY, width: screen.frame.width, height: screen.frame.height)
        let visible = CGRect(x: screen.visibleFrame.minX, y: primary - screen.visibleFrame.maxY, width: screen.visibleFrame.width, height: screen.visibleFrame.height)
        guard points.contains(where: { usable($0, screenTopLeft) }) else { return false }
        let targets = points.filter { $0 != state.window }
        var occupied = targets
        var bubbles: [Placed] = [], notes: [Placed] = []
        var cardOrder = 0
        let arrowRects = state.marks.filter { $0.kind == .arrow }.compactMap { $0.rect }
        for item in state.marks where item.kind == .bubble || item.kind == .note {
            let isNote = item.kind == .note
            let anchor: CGRect?
            if let own = item.rect { anchor = own }
            else if isNote { anchor = nil }
            else { anchor = targets.first }
            let fallback = CGRect(x: state.window.midX - 1, y: state.window.minY + min(140, state.window.height / 5), width: 2, height: 2)
            let a = anchor ?? fallback
            let linked = !isNote && anchor != nil && arrowRects.contains(where: {
                abs($0.midX - a.midX) < 3 && abs($0.midY - a.midY) < 3 && abs($0.width - a.width) < 3 && abs($0.height - a.height) < 3
            })
            let maxText: CGFloat = isNote ? 300 : 380
            let cardSize = size(item.text, fontSize: item.fontSize, maxText: maxText)
            let r = placeFree(anchor: isNote ? anchor : a, size: cardSize, side: item.side, gap: isNote ? 54 : (linked ? 49 : 16), visible: visible, occupied: occupied)
            occupied.append(r)
            let padW: CGFloat = isNote ? 44 : 46
            let padH: CGFloat = isNote ? 36 : 32
            let padX: CGFloat = isNote ? 22 : 23
            let minW: CGFloat = isNote ? 70 : 60
            let minH: CGFloat = isNote ? max(48, item.fontSize * 2.6) : max(46, item.fontSize * 2.5)
            let placed = Placed(anchor: anchor, rect: r, text: item.text, color: item.color, tone: item.tone, fontSize: item.fontSize,
                                typing: item.typing, order: cardOrder, padW: padW, padH: padH, padX: padX, minW: minW, minH: minH,
                                maxText: maxText, grow: growMode(r, anchor))
            cardOrder += 1
            if isNote { notes.append(placed) } else { bubbles.append(placed) }
        }
        var boxes: [(CGRect, NSColor)] = []
        var ellipses: [(CGRect, NSColor)] = []
        var underlines: [(CGRect, NSColor)] = []
        var highlights: [(CGRect, NSColor)] = []
        var spots: [(CGRect, NSColor)] = []
        var arrows: [Arrow] = []
        for item in state.marks {
            guard let rect = item.rect else { continue }
            if item.kind == .box { boxes.append((rect, item.color)); continue }
            if item.kind == .ellipse { ellipses.append((rect, item.color)); continue }
            if item.kind == .underline { underlines.append((rect, item.color)); continue }
            if item.kind == .highlight { highlights.append((rect, item.color)); continue }
            if item.kind == .spot { spots.append((rect, item.color)); continue }
            if item.kind != .arrow { continue }
            let linkIndex = bubbles.firstIndex { p in
                guard let a = p.anchor else { return false }
                return abs(a.midX - rect.midX) < 3 && abs(a.midY - rect.midY) < 3 && abs(a.width - rect.width) < 3 && abs(a.height - rect.height) < 3
            }
            let target = CGPoint(x: rect.midX, y: rect.midY)
            var from: CGPoint
            if let i = linkIndex { from = edge(bubbles[i].rect.insetBy(dx: -4, dy: -4), toward: target) }
            else {
                var option = item.side
                if option == "auto" {
                    let spaces: [(String, CGFloat)] = [("top", rect.minY - visible.minY), ("bottom", visible.maxY - rect.maxY),
                                                      ("left", rect.minX - visible.minX), ("right", visible.maxX - rect.maxX)]
                    option = spaces.max { $0.1 < $1.1 }?.0 ?? "top"
                }
                let reach = min(78, max(46, max(rect.width, rect.height) * 0.38))
                if option == "bottom" { from = CGPoint(x: rect.midX, y: rect.maxY + reach) }
                else if option == "left" { from = CGPoint(x: rect.minX - reach, y: rect.midY) }
                else if option == "right" { from = CGPoint(x: rect.maxX + reach, y: rect.midY) }
                else { from = CGPoint(x: rect.midX, y: rect.minY - reach) }
                from.x = min(max(from.x, visible.minX + 6), visible.maxX - 6)
                from.y = min(max(from.y, visible.minY + 6), visible.maxY - 6)
            }
            let tip = hit(rect.insetBy(dx: -7, dy: -7), from: from, to: target)
            arrows.append(Arrow(from: from, to: tip, color: item.color, link: linkIndex))
        }
        layer.origin = CGPoint(x: screenTopLeft.minX, y: screenTopLeft.minY)
        layer.boxes = boxes; layer.ellipses = ellipses; layer.underlines = underlines; layer.highlights = highlights
        layer.spots = spots; layer.arrows = arrows; layer.bubbles = bubbles; layer.notes = notes
        layer.reveal = ProcessInfo.processInfo.systemUptime - since
        win.setFrame(screen.frame, display: true)
        layer.frame = NSRect(origin: .zero, size: screen.frame.size)
        layer.needsDisplay = true
        win.alphaValue = 1
        win.orderFrontRegardless()
        return true
    }

    // Each 80 ms while shown, as the panel samples input during a task: hardware idle times and the window list.
    private func tick() {
        guard var current = state else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let acted = [CGEventType.leftMouseDown, .rightMouseDown, .otherMouseDown].contains {
            let age = CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: $0)
            return age.isFinite && now - age > since + 0.01
        }
        let limit = current.duration > 0 ? current.duration : Double.infinity
        guard !acted, now - since < limit, NSWorkspace.shared.frontmostApplication?.processIdentifier == front,
              let frame = Guide.frame(current.id, current.pid) else { return clear() }
        // A resize is another layout: no frame can be trusted to still point at the same control.
        guard abs(frame.width - current.window.width) <= 1, abs(frame.height - current.window.height) <= 1 else { return clear() }
        // The same 80 ms heartbeat advances the typewriter effect while the target window stays still.
        layer.reveal = now - since
        layer.needsDisplay = true
        if limit.isFinite, now - since > limit - 0.5, win.alphaValue == 1 { NSAnimationContext.runAnimationGroup { $0.duration = 0.4; win.animator().alphaValue = 0 } }
        if frame != current.window {
            let dx = frame.minX - current.window.minX, dy = frame.minY - current.window.minY
            current.window = frame
            current.marks = current.marks.map { m in
                var copy = m; copy.rect = m.rect?.offsetBy(dx: dx, dy: dy); return copy
            }
            state = current
            if !layout() { clear() }
        }
    }

    func clear() {
        timer?.invalidate()
        timer = nil
        win.orderOut(nil)
        layer.boxes = []; layer.ellipses = []; layer.underlines = []; layer.highlights = []; layer.spots = []
        layer.arrows = []; layer.bubbles = []; layer.notes = []; layer.reveal = 0
        if state != nil { state = nil; gone() }
    }
}
