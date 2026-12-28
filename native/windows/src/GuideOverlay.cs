// The guide overlay on Windows: one transparent, topmost, click-through window over the target monitor.
// It draws the same plan as the Mac layer: contrast-outlined frames, directional arrows and separate bubbles.
// The window never activates, never takes input, follows only moves of its target window, and clears on user
// input, another foreground app, a resize, a closed/hidden window or 15 seconds.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Newtonsoft.Json.Linq;

namespace Deepfall
{
    sealed class GuideOverlay : Window
    {
        readonly GuideCanvas canvas = new GuideCanvas();
        readonly DispatcherTimer timer = new DispatcherTimer(DispatcherPriority.Render) { Interval = TimeSpan.FromMilliseconds(80) };
        readonly Stopwatch clock = Stopwatch.StartNew();
        GuidePlan? plan;
        GuideBox window;
        Native.Rect monitor, work;
        int frontPid, targetPid;
        double since, awaySince = -1, shownFor = 30;
        IntPtr hwnd, target;
        bool started;
        const double AwaySeconds = 0.45;

        [DllImport("user32")] static extern bool IsWindow(IntPtr hwnd);
        [DllImport("user32")] static extern bool IsWindowVisible(IntPtr hwnd);
        [DllImport("user32")] static extern uint GetDpiForWindow(IntPtr hwnd);
        const uint SwpNoActivate = 0x0010, SwpShowWindow = 0x0040;
        static readonly IntPtr HwndTopmost = new IntPtr(-1);

        public bool Shown => plan != null && IsVisible;

        // The live composite as the user sees it: the target window plus Deepfall's topmost overlay (and any
        // floating panel), captured only on demand for the AI's guide_screen result. Returns null when there
        // is no visible guide or the screen cannot be copied.
        public string? CapturePng()
        {
            if (plan == null || !IsVisible) return null;
            try
            {
                var left = Math.Max(monitor.Left, (int)Math.Floor(window.X));
                var top = Math.Max(monitor.Top, (int)Math.Floor(window.Y));
                var right = Math.Min(monitor.Right, (int)Math.Ceiling(window.X + window.W));
                var bottom = Math.Min(monitor.Bottom, (int)Math.Ceiling(window.Y + window.H));
                var w = right - left; var h = bottom - top;
                if (w <= 1 || h <= 1) return null;
                using (var bitmap = new System.Drawing.Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format24bppRgb))
                {
                    using (var graphics = System.Drawing.Graphics.FromImage(bitmap))
                        graphics.CopyFromScreen(left, top, 0, 0, new System.Drawing.Size(w, h), System.Drawing.CopyPixelOperation.SourceCopy);
                    using (var stream = new System.IO.MemoryStream())
                    {
                        bitmap.Save(stream, System.Drawing.Imaging.ImageFormat.Png);
                        return Convert.ToBase64String(stream.ToArray());
                    }
                }
            }
            catch (Exception e)
            {
                GuideDiagnostics.Log("CapturePng failed: " + e.GetType().Name + ": " + e.Message);
                return null;
            }
        }

        public GuideOverlay()
        {
            WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent; ResizeMode = ResizeMode.NoResize;
            ShowInTaskbar = false; ShowActivated = false; Topmost = true; Focusable = false; IsHitTestVisible = false;
            Width = 80; Height = 80; Left = -10000; Top = -10000;
            Content = canvas;
            SourceInitialized += (_, __) =>
            {
                hwnd = new WindowInteropHelper(this).Handle;
                Native.ExStyle(hwnd, Native.ExTransparent | Native.ExToolWindow | Native.ExNoActivate, 0);
            };
            DpiChanged += (_, __) => Dispatcher.BeginInvoke(new Action(() => Fit()));
            timer.Tick += (_, __) => Tick();
        }

        public void Show(JObject message, string fallbackText)
        {
            var next = GuideModel.Parse(message, fallbackText);
            GuideDiagnostics.Log($"Show parse={(next == null ? "null" : next.Marks.Count + " marks, duration=" + next.Duration + ", windowId=" + next.WindowId)} started={started} visible={IsVisible} oldPlan={(plan == null ? "null" : plan.Marks.Count.ToString())}");
            if (next == null || next.WindowId == 0) { Clear("invalid plan"); return; }
            plan = next;
            shownFor = next.Duration > 0 ? next.Duration : double.PositiveInfinity;
            window = GuideBox.From(next.Window);
            target = new IntPtr(next.WindowId);
            // UIA root bounds include the drop shadow (~2–9 px wider than GetWindowRect). Track movement
            // against GetWindowRect from the start so the very first 80 ms tick does not mistake that
            // harmless difference for a resize and clear the whole overlay.
            if (Native.GetWindowRect(target, out var firstFrame))
            {
                var fw = firstFrame.Right - firstFrame.Left; var fh = firstFrame.Bottom - firstFrame.Top;
                if (fw > 0 && fh > 0) { window = new GuideBox(firstFrame.Left, firstFrame.Top, fw, fh); plan.Window = window.ToArray(); }
            }
            // Clear() hides the window but keeps the same WPF instance. Show() is still required on every
            // later plan: SetWindowPos(SWP_SHOWWINDOW) alone changes the native frame, not WPF IsVisible,
            // which left the second and all following guides logically hidden forever.
            if (GuideModel.Reopen(started, IsVisible))
            {
                Show();
                started = true;
            }
            // Every plan is a fresh screen, so its own input and timer baseline start now. The target window's
            // own PID is always allowed in front; the foreground at show time may briefly be Deepfall's panel.
            Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out frontPid);
            Native.GetWindowThreadProcessId(target, out targetPid);
            awaySince = -1;
            since = clock.Elapsed.TotalSeconds;
            Fit();
            timer.Start();
            GuideDiagnostics.Log($"Show done window={window.X},{window.Y},{window.W},{window.H} monitor={monitor.Left},{monitor.Top},{monitor.Right},{monitor.Bottom} work={work.Left},{work.Top},{work.Right},{work.Bottom} shown={Shown} timer={timer.IsEnabled}");
        }

        void Fit()
        {
            if (plan == null || hwnd == IntPtr.Zero) return;
            var at = Native.MonitorAt((int)Math.Round(window.MidX), (int)Math.Round(window.MidY));
            monitor = at.area; work = at.work;
            var w = Math.Max(1, monitor.Right - monitor.Left); var h = Math.Max(1, monitor.Bottom - monitor.Top);
            Native.SetWindowPos(hwnd, HwndTopmost, monitor.Left, monitor.Top, w, h, SwpNoActivate | SwpShowWindow);
            var dpi = GetDpiForWindow(hwnd);
            var scale = dpi > 0 ? dpi / 96.0 : 1.0;
            canvas.Update(plan, window, monitor, work, scale, Math.Max(0, clock.Elapsed.TotalSeconds - since));
        }

        void Tick()
        {
            if (plan == null) return;
            var now = clock.Elapsed.TotalSeconds;
            if (now - since >= shownFor) { Clear("timeout"); return; }
            // Pointer motion, clicks, drags (including screenshot selections), wheel scrolling and keyboard
            // input never dismiss a guide. It stays for its chosen duration or until the user switches to
            // another app, the target resizes/closes, or the panel stops/collapses/submits a new line.
            // The foreground may bounce for one frame between the target app and Deepfall's panel/overlay.
            // Only those two count as "still on target": another app that happened to be in front at show time
            // must never inherit coordinates that were measured for the target (e.g. Paint marks on Minecraft).
            Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out var active);
            var ownPid = Process.GetCurrentProcess().Id;
            var allowed = active == targetPid || active == ownPid;
            if (!allowed) {
                if (awaySince < 0) awaySince = now;
                if (now - awaySince >= AwaySeconds) { Clear("another app foreground active=" + active + " target=" + targetPid + " own=" + ownPid); return; }
            } else awaySince = -1;
            if (!IsWindow(target) || !IsWindowVisible(target) || !Native.GetWindowRect(target, out var frame)) { Clear("target missing/hidden"); return; }
            var x = frame.Left; var y = frame.Top; var w = frame.Right - frame.Left; var h = frame.Bottom - frame.Top;
            // A resize is another layout: the old rectangles can no longer be trusted to point at the same controls.
            if (Math.Abs(w - window.W) > 1 || Math.Abs(h - window.H) > 1) { Clear("resized " + w + "x" + h + " vs " + window.W + "x" + window.H); return; }
            // The same 80 ms heartbeat advances the typewriter effect while the target window stays still.
            canvas.Reveal(now - since);
            if (Math.Abs(x - window.X) <= 1 && Math.Abs(y - window.Y) <= 1) return;
            var dx = x - window.X; var dy = y - window.Y;
            window = new GuideBox(x, y, w, h);
            plan.Window = window.ToArray();
            foreach (var mark in plan.Marks) if (mark.Rect != null) mark.Rect = GuideBox.From(mark.Rect).Offset(dx, dy).ToArray();
            Fit();
        }

        public void Clear(string reason = "panel request")
        {
            if (plan != null || IsVisible) GuideDiagnostics.Log("Clear " + reason + " plan=" + (plan == null ? "null" : plan.Marks.Count.ToString()) + " visible=" + IsVisible);
            timer.Stop();
            plan = null; target = IntPtr.Zero;
            canvas.Update(null, default, default, default, 1, 0);
            if (started) Hide();
        }

        sealed class GuideCanvas : FrameworkElement
        {
            sealed class BubbleView
            {
                public GuideBox Final, Shown;
                public Color Accent, Ink;
                public string Tone = "", Text = "", Grow = "topLeft";
                public double FontSize, MaxTextWidth, PadW, PadH, PadX, MinW, MinH;
                public bool Typing;
                public int Order;
                public GuideBox? Anchor;
                public FormattedText Run = null!;
            }
            sealed class NoteView
            {
                public GuideBox Final, Shown;
                public Color Paper, Ink;
                public string Text = "", Grow = "topLeft";
                public double FontSize, MaxTextWidth, PadW, PadH, PadX, MinW, MinH;
                public bool Typing;
                public int Order;
                public GuideBox? Anchor;
                public FormattedText Run = null!;
            }

            GuidePlan? plan;
            GuideBox window, visible;
            Native.Rect monitor;
            double scale = 1, revealTime, animateUntil;
            bool animated;

            public GuideCanvas()
            {
                IsHitTestVisible = false; Focusable = false;
                ClipToBounds = true;
            }

            public void Update(GuidePlan? next, GuideBox win, Native.Rect area, Native.Rect safe, double dpiScale, double reveal)
            {
                plan = next; window = win; monitor = area; scale = dpiScale > 0 ? dpiScale : 1; revealTime = Math.Max(0, reveal);
                animated = false; animateUntil = 0;
                if (plan != null)
                {
                    var textOrder = 0;
                    foreach (var mark in plan.Marks)
                    {
                        if (mark.Kind != "bubble" && mark.Kind != "note") continue;
                        if (mark.Typing)
                        {
                            animated = true;
                            animateUntil = Math.Max(animateUntil, textOrder * 0.16 + GuideModel.TypedDuration(mark.Text, true));
                        }
                        textOrder++;
                    }
                }
                // All drawing and placement coordinates are local DIPs, so the work area is converted exactly once.
                visible = Local(new GuideBox(safe.Left, safe.Top, Math.Max(0, safe.Right - safe.Left), Math.Max(0, safe.Bottom - safe.Top))).Inset(10, 10);
                InvalidateVisual();
            }
            public void Reveal(double seconds)
            {
                if (!animated) return;
                var next = Math.Max(0, seconds);
                // Once every card is fully typed, stop repainting at 12.5 fps. Static notes and a completed
                // 32-label inventory stay cheap; the one final repaint renders their full text.
                if (next >= animateUntil && revealTime >= animateUntil) return;
                if (Math.Abs(next - revealTime) < 0.001) return;
                revealTime = next; InvalidateVisual();
            }

            GuideBox Local(GuideBox px) => new GuideBox((px.X - monitor.Left) / scale, (px.Y - monitor.Top) / scale, px.W / scale, px.H / scale);
            static Rect RectOf(GuideBox local) => new Rect(local.X, local.Y, local.W, local.H);
            static Color Parse(string hex)
            {
                try { return (Color)ColorConverter.ConvertFromString(hex); }
                catch { return Color.FromRgb(0xFF, 0xD6, 0x0A); }
            }
            static SolidColorBrush Brush(Color c, byte alpha = 255) { var b = new SolidColorBrush(Color.FromArgb(alpha, c.R, c.G, c.B)); b.Freeze(); return b; }
            static Pen Stroke(Color c, double width, byte alpha = 255)
            {
                var p = new Pen(Brush(c, alpha), width) { LineJoin = PenLineJoin.Round, StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round };
                p.Freeze(); return p;
            }
            static FormattedText Format(string text, Color ink, double fontSize, double maxTextWidth)
            {
                return new FormattedText(text, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight,
                    new Typeface(Look.Font, FontStyles.Normal, FontWeights.Medium, FontStretches.Normal), fontSize, Brush(ink), 1)
                { MaxTextWidth = maxTextWidth, MaxTextHeight = 3000, LineHeight = fontSize * 1.42 };
            }
            static double Luminance(Color c) => (0.2126 * c.R + 0.7152 * c.G + 0.0722 * c.B) / 255;
            static Color NoteInk(Color paper) => Luminance(paper) >= 0.52 ? Color.FromRgb(0x1B, 0x20, 0x28) : Color.FromRgb(0xFB, 0xFC, 0xFF);
            static Color Darken(Color c, double factor) => Color.FromRgb((byte)Math.Round(c.R * factor), (byte)Math.Round(c.G * factor), (byte)Math.Round(c.B * factor));
            // An arrow/card pair may use the same rect, or a card may point (1x1) inside the arrow's target
            // rectangle. Treat both as the same callout so the arrow starts at the card instead of floating.
            static bool RefersTo(GuideBox? anchor, GuideBox target)
            {
                if (anchor is not GuideBox a) return false;
                if (GuideBox.Same(a, target)) return true;
                return a.W * a.H <= 64 && a.MidX >= target.X - 2 && a.MidX <= target.Right + 2
                    && a.MidY >= target.Y - 2 && a.MidY <= target.Bottom + 2;
            }

            // A soft colour glow, a restrained dark edge for pale/busy screens, then the clean bright core.
            static void Outline(DrawingContext dc, Geometry shape, Color accent, double core)
            {
                dc.DrawGeometry(null, Stroke(accent, core + 7, 28), shape);
                dc.DrawGeometry(null, Stroke(Color.FromRgb(0x0B, 0x12, 0x20), core + 3, 58), shape);
                dc.DrawGeometry(null, Stroke(accent, core), shape);
            }

            protected override void OnRender(DrawingContext dc)
            {
                base.OnRender(dc);
                if (plan == null || visible.W <= 2 || visible.H <= 2) return;
                var targets = plan.Marks.Where(m => m.Rect != null).Select(m => Local(GuideBox.From(m.Rect!))).ToList();
                var targetPx = Local(window);
                var occupied = new List<GuideBox>(targets);
                var bubbleViews = new List<BubbleView>();
                var noteViews = new List<NoteView>();
                var arrowRects = plan.Marks.Where(m => m.Kind == "arrow" && m.Rect != null).Select(m => Local(GuideBox.From(m.Rect!))).ToList();
                var order = 0;

                // Lay out the final cards in plan order. Each finished card joins occupied so later notes avoid it;
                // during typing each card grows inside its final footprint, keeping the same edge nearest the target.
                foreach (var item in plan.Marks.Where(m => m.Kind == "bubble" || m.Kind == "note"))
                {
                    var isNote = item.Kind == "note";
                    var ownAnchor = item.Rect != null ? (GuideBox?)Local(GuideBox.From(item.Rect)) : null;
                    var anchor = ownAnchor ?? (isNote ? (GuideBox?)null : (targets.Count > 0 ? targets[0] : (GuideBox?)null));
                    var fallback = new GuideBox(targetPx.MidX - 1, targetPx.Y + Math.Min(140, targetPx.H / 5), 2, 2);
                    var near = anchor ?? fallback;
                    var linked = !isNote && anchor != null && arrowRects.Any(r => RefersTo(anchor, r));
                    var fontSize = Math.Max(12, Math.Min(28, item.FontSize));
                    FormattedText measure;
                    double sizeW, sizeH, gap, padW, padH, padX, minW, minH;
                    if (isNote)
                    {
                        var paper = Parse(item.Color);
                        measure = Format(item.Text, NoteInk(paper), fontSize, 300);
                        padW = 44; padH = 36; padX = 22; minW = 70; minH = Math.Max(48, fontSize * 2.6);
                        sizeW = Math.Min(346, Math.Max(128, Math.Ceiling(measure.WidthIncludingTrailingWhitespace) + padW));
                        sizeH = Math.Max(fontSize * 3.15, Math.Ceiling(measure.Height) + padH);
                        // Vision-estimated target rectangles can be off by half a control width; a generous
                        // safety gap keeps the card clear of the real glyphs and button border while the
                        // returned composite preview lets the model fine-tune on the next call.
                        gap = 54;
                    }
                    else
                    {
                        var light = item.Tone != "dark";
                        var ink = light ? Color.FromRgb(0x09, 0x0E, 0x19) : Color.FromRgb(0xFA, 0xFB, 0xFF);
                        measure = Format(item.Text, ink, fontSize, 380);
                        padW = 46; padH = 32; padX = 23; minW = 60; minH = Math.Max(46, fontSize * 2.5);
                        sizeW = Math.Min(426, Math.Max(148, Math.Ceiling(measure.WidthIncludingTrailingWhitespace) + padW));
                        sizeH = Math.Max(fontSize * 3.1, Math.Ceiling(measure.Height) + padH);
                        gap = linked ? 49 : 16;
                    }
                    var prefer = isNote ? anchor : near;
                    var final = GuideModel.PlaceFree(sizeW, sizeH, visible, occupied, prefer, item.Side, gap);
                    occupied.Add(final);
                    var grow = GuideModel.GrowMode(final, anchor);
                    if (isNote)
                    {
                        noteViews.Add(new NoteView {
                            Final = final, Paper = Parse(item.Color), Ink = NoteInk(Parse(item.Color)), Text = item.Text, Grow = grow,
                            FontSize = fontSize, MaxTextWidth = 300, PadW = padW, PadH = padH, PadX = padX, MinW = minW, MinH = minH,
                            Typing = item.Typing, Order = order++, Anchor = anchor,
                        });
                    }
                    else
                    {
                        var light = item.Tone != "dark";
                        bubbleViews.Add(new BubbleView {
                            Final = final, Accent = Parse(item.Color), Ink = light ? Color.FromRgb(0x09, 0x0E, 0x19) : Color.FromRgb(0xFA, 0xFB, 0xFF),
                            Tone = item.Tone, Text = item.Text, Grow = grow, FontSize = fontSize, MaxTextWidth = 380, PadW = padW, PadH = padH,
                            PadX = padX, MinW = minW, MinH = minH, Typing = item.Typing, Order = order++, Anchor = anchor,
                        });
                    }
                }
                foreach (var b in bubbleViews)
                {
                    var typed = GuideModel.Typed(b.Text, revealTime, b.Order, b.Typing);
                    b.Run = Format(typed, b.Ink, b.FontSize, b.MaxTextWidth);
                    b.Shown = GuideModel.Grown(b.Final, b.Run.WidthIncludingTrailingWhitespace, b.Run.Height, b.PadW, b.PadH, b.MinW, b.MinH, b.Grow);
                }
                foreach (var n in noteViews)
                {
                    var typed = GuideModel.Typed(n.Text, revealTime, n.Order, n.Typing);
                    n.Run = Format(typed, n.Ink, n.FontSize, n.MaxTextWidth);
                    n.Shown = GuideModel.Grown(n.Final, n.Run.WidthIncludingTrailingWhitespace, n.Run.Height, n.PadW, n.PadH, n.MinW, n.MinH, n.Grow);
                }

                // Marker highlight sits under every other stroke, then target shapes, arrows, bubbles and notes.
                foreach (var item in plan.Marks.Where(m => m.Kind == "highlight" && m.Rect != null))
                {
                    var accent = Parse(item.Color);
                    var r = RectOf(Local(GuideBox.From(item.Rect!)).Inset(-8, -5));
                    dc.DrawRoundedRectangle(Brush(accent, 46), null, r, 12, 12);
                }
                foreach (var item in plan.Marks.Where(m => (m.Kind == "box" || m.Kind == "ellipse" || m.Kind == "spot" || m.Kind == "underline") && m.Rect != null))
                {
                    var accent = Parse(item.Color);
                    var r = Local(GuideBox.From(item.Rect!));
                    if (item.Kind == "box")
                    {
                        var localRect = RectOf(r.Inset(-5, -5));
                        var shape = new RectangleGeometry(localRect, 12, 12);
                        dc.DrawRoundedRectangle(Brush(accent, 14), null, localRect, 12, 12);
                        Outline(dc, shape, accent, 3.1);
                    }
                    else if (item.Kind == "ellipse")
                    {
                        var e = r.Inset(-9, -9);
                        var shape = new EllipseGeometry(new Point(e.MidX, e.MidY), e.W / 2, e.H / 2);
                        dc.DrawGeometry(Brush(accent, 24), null, shape);
                        Outline(dc, shape, accent, 3.4);
                    }
                    else if (item.Kind == "spot")
                    {
                        var center = new Point(r.MidX, r.MidY);
                        var radius = Math.Max(20, Math.Max(r.W, r.H) * 0.55 + 10);
                        var ring = new EllipseGeometry(center, radius, radius);
                        dc.DrawGeometry(Brush(accent, 26), null, ring);
                        Outline(dc, ring, accent, 3.2);
                        dc.DrawGeometry(Brush(Color.FromRgb(0x0B, 0x12, 0x20), 150), null, new EllipseGeometry(center, 6.5, 6.5));
                        dc.DrawGeometry(Brush(accent), null, new EllipseGeometry(center, 4.6, 4.6));
                    }
                    else
                    {
                        var p0 = new Point(r.X - 3, r.Bottom + 7); var p1 = new Point(r.Right + 3, r.Bottom + 7);
                        dc.DrawLine(Stroke(accent, 13, 44), p0, p1);
                        dc.DrawLine(Stroke(Color.FromRgb(0x0B, 0x12, 0x20), 8.2, 76), p0, p1);
                        dc.DrawLine(Stroke(accent, 4.6), p0, p1);
                    }
                }

                foreach (var item in plan.Marks.Where(m => m.Kind == "arrow" && m.Rect != null))
                {
                    var accent = Parse(item.Color);
                    var rect = Local(GuideBox.From(item.Rect!));
                    // An arrow sharing a target with a bubble or sticky note starts at that card's edge, not at
                    // an arbitrary point near the item. That makes note+arrow pairs read as one callout and
                    // keeps dense multi-label plans connected across free-screen placement.
                    var linkedBubble = bubbleViews.FirstOrDefault(b => RefersTo(b.Anchor, rect));
                    var linkedNote = linkedBubble == null ? noteViews.FirstOrDefault(n => RefersTo(n.Anchor, rect)) : null;
                    var linkedBox = linkedBubble != null ? linkedBubble.Shown : linkedNote != null ? linkedNote.Shown : (GuideBox?)null;
                    double fx, fy;
                    if (linkedBox is GuideBox fromCard)
                    {
                        var e = GuideModel.Edge(fromCard.Inset(-4, -4), rect.MidX, rect.MidY);
                        fx = e.x; fy = e.y;
                    }
                    else
                    {
                        var side = item.Side;
                        if (side == "auto")
                        {
                            var spaces = new (string side, double room)[] {
                                ("top", rect.Y - visible.Y), ("bottom", visible.Bottom - rect.Bottom),
                                ("left", rect.X - visible.X), ("right", visible.Right - rect.Right),
                            };
                            side = spaces.OrderByDescending(s => s.room).First().side;
                        }
                        var reach = Math.Min(78, Math.Max(46, Math.Max(rect.W, rect.H) * 0.38));
                        if (side == "bottom") { fx = rect.MidX; fy = rect.Bottom + reach; }
                        else if (side == "left") { fx = rect.X - reach; fy = rect.MidY; }
                        else if (side == "right") { fx = rect.Right + reach; fy = rect.MidY; }
                        else { fx = rect.MidX; fy = rect.Y - reach; }
                        fx = Math.Min(Math.Max(fx, visible.X + 6), visible.Right - 6);
                        fy = Math.Min(Math.Max(fy, visible.Y + 6), visible.Bottom - 6);
                    }
                    var outer = rect.Inset(-7, -7);
                    var hit = GuideModel.Hit(outer, fx, fy, rect.MidX, rect.MidY);
                    var dx = hit.x - fx; var dy = hit.y - fy; var distance = Math.Sqrt(dx * dx + dy * dy);
                    if (distance <= 1) continue;
                    var ux = dx / distance; var uy = dy / distance;
                    var head = Math.Min(19, Math.Max(12, distance * 0.34)); var half = head * 0.55;
                    var bx = hit.x - ux * head * 0.8; var by = hit.y - uy * head * 0.8;
                    var p0 = new Point(fx, fy); var p1 = new Point(bx, by);
                    dc.DrawLine(Stroke(accent, 13, 44), p0, p1);
                    dc.DrawLine(Stroke(Color.FromRgb(0x0B, 0x12, 0x20), 8.2, 76), p0, p1);
                    dc.DrawLine(Stroke(accent, 4.6), p0, p1);
                    var headShape = new StreamGeometry();
                    using (var g = headShape.Open())
                    {
                        g.BeginFigure(new Point(hit.x, hit.y), true, true);
                        g.LineTo(new Point(bx - uy * half, by + ux * half), true, false);
                        g.LineTo(new Point(bx + uy * half, by - ux * half), true, false);
                    }
                    headShape.Freeze();
                    Outline(dc, headShape, accent, 0.8);
                    dc.DrawGeometry(Brush(accent), null, headShape);
                }

                foreach (var bubble in bubbleViews)
                {
                    var r = RectOf(bubble.Shown);
                    var light = bubble.Tone != "dark";
                    var fill = light ? Color.FromRgb(0xFF, 0xFF, 0xFE) : Color.FromRgb(0x10, 0x16, 0x23);
                    // Reference-like neutral card: soft neutral shadow, clean fill, a hairline edge and only a
                    // slim accent bar. The model's chosen colour stays as a cue without painting a heavy neon ring.
                    var radius = Math.Min(22, r.Height / 2);
                    dc.DrawRoundedRectangle(Brush(Colors.Black, 16), null, new Rect(r.X + 1, r.Y + 9, r.Width, r.Height), radius, radius);
                    dc.DrawRoundedRectangle(Brush(Colors.Black, 20), null, new Rect(r.X + 2, r.Y + 4, r.Width - 4, r.Height), radius, radius);
                    dc.DrawRoundedRectangle(Brush(fill, light ? (byte)254 : (byte)250), null, r, radius, radius);
                    dc.DrawRoundedRectangle(null, Stroke(light ? Color.FromRgb(0x0F, 0x17, 0x2A) : Colors.White, 1.15, light ? (byte)42 : (byte)36), r, radius, radius);
                    if (r.Height >= 26 && r.Width >= 28)
                    {
                        var barH = Math.Max(10, r.Height - 22); var barW = Math.Min(4, r.Width - 20);
                        dc.DrawRoundedRectangle(Brush(bubble.Accent, 230), null, new Rect(r.X + 10, r.Y + (r.Height - barH) / 2, barW, barH), barW / 2, barW / 2);
                    }
                    dc.DrawText(bubble.Run, new Point(r.X + bubble.PadX + 2, r.Y + Math.Max(12, (r.Height - bubble.Run.Height) / 2)));
                }

                foreach (var note in noteViews)
                {
                    var r = RectOf(note.Shown);
                    dc.DrawRoundedRectangle(Brush(Colors.Black, 24), null, new Rect(r.X + 1, r.Y + 8, r.Width, r.Height), 18, 18);
                    dc.DrawRoundedRectangle(Brush(Colors.Black, 22), null, new Rect(r.X + 2, r.Y + 3, r.Width - 4, r.Height), 18, 18);
                    dc.DrawRoundedRectangle(Brush(note.Paper, 250), null, r, 18, 18);
                    dc.DrawRoundedRectangle(Brush(Colors.White, 18), null, r, 18, 18);
                    var shape = new RectangleGeometry(r, 18, 18);
                    dc.DrawGeometry(null, Stroke(Darken(note.Paper, 0.62), 1.25, 135), shape);
                    dc.DrawText(note.Run, new Point(r.X + note.PadX, r.Y + Math.Max(13, (r.Height - note.Run.Height) / 2)));
                }
            }
        }
    }
}
