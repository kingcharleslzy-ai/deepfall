// The guide overlay's plain logic: parse one guide_screen plan, shift it with its window and place bubbles
// and arrow heads without covering their targets. No WPF or device calls, so the off-line tests compile it.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;

namespace Deepfall
{
    public sealed class GuideMark
    {
        public string Kind = "";
        public double[]? Rect;
        public string Text = "";
        public string Color = "#FFD60A";
        public string Tone = "light";
        public string Side = "auto";
        public double FontSize = 18;
        public bool Typing = true;
    }

    public sealed class GuidePlan
    {
        public int Pid;
        public long WindowId;
        public int Gen;
        public double[] Window = new double[4];
        public List<GuideMark> Marks = new List<GuideMark>();
        public double Duration = 30; // seconds; 0 means keep until the user interacts or dismisses it
    }

    public struct GuideBox
    {
        public double X, Y, W, H;
        public GuideBox(double x, double y, double w, double h) { X = x; Y = y; W = w; H = h; }
        public double Right => X + W;
        public double Bottom => Y + H;
        public double MidX => X + W / 2;
        public double MidY => Y + H / 2;
        public GuideBox Inset(double dx, double dy) => new GuideBox(X + dx, Y + dy, W - 2 * dx, H - 2 * dy);
        public GuideBox Offset(double dx, double dy) => new GuideBox(X + dx, Y + dy, W, H);
        public GuideBox Union(GuideBox b)
        {
            var x = Math.Min(X, b.X); var y = Math.Min(Y, b.Y);
            return new GuideBox(x, y, Math.Max(Right, b.Right) - x, Math.Max(Bottom, b.Bottom) - y);
        }
        public static GuideBox From(double[] a) => new GuideBox(a[0], a[1], a[2], a[3]);
        public double[] ToArray() => new[] { X, Y, W, H };
        public static bool Same(GuideBox a, GuideBox b) =>
            Math.Abs(a.MidX - b.MidX) < 3 && Math.Abs(a.MidY - b.MidY) < 3 && Math.Abs(a.W - b.W) < 3 && Math.Abs(a.H - b.H) < 3;
    }

    public static class GuideModel
    {
        // Enough for one compact label + one arrow per item on a dense screen (32 visible items = 64 marks).
        public const int MaxMarks = 64;
        static readonly Regex Hex = new Regex("^#[0-9A-Fa-f]{6}$", RegexOptions.Compiled);
        static readonly HashSet<string> Sides = new HashSet<string> { "auto", "top", "right", "bottom", "left" };

        static bool TryRect(JToken? token, out double[]? rect)
        {
            rect = null;
            if (token is not JArray a || a.Count != 4) return false;
            var found = new double[4];
            for (var i = 0; i < 4; i++)
            {
                if (a[i].Type != JTokenType.Float && a[i].Type != JTokenType.Integer) return false;
                found[i] = (double)a[i]!;
                if (double.IsNaN(found[i]) || double.IsInfinity(found[i])) return false;
            }
            if (found[2] <= 0 || found[3] <= 0) return false;
            rect = found;
            return true;
        }

        static string Clean(string? text) => string.Join(" ", (text ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)).Trim();

        // fallbackText keeps an older host or a legacy single-frame message working: one frame plus its sentence.
        public static GuidePlan? Parse(JObject message, string fallbackText = "")
        {
            if (!TryRect(message["window"], out var window) || window == null) return null;
            var plan = new GuidePlan
            {
                Pid = (int?)message["pid"] ?? 0,
                WindowId = (long?)message["windowId"] ?? 0,
                Gen = (int?)message["gen"] ?? 0,
                Window = window,
            };
            var duration = (double?)message["duration"] ?? 30;
            if (double.IsNaN(duration) || double.IsInfinity(duration) || duration < 0) duration = 30;
            plan.Duration = duration;
            if (message["marks"] is JArray marks)
            {
                foreach (var item in marks.OfType<JObject>().Take(MaxMarks))
                {
                    var kind = (string?)item["type"] ?? "";
                    if (kind != "box" && kind != "ellipse" && kind != "underline" && kind != "highlight" && kind != "spot"
                        && kind != "arrow" && kind != "bubble" && kind != "note") continue;
                    TryRect(item["rect"], out var rect);
                    if (kind != "bubble" && kind != "note" && rect == null) continue;
                    var fallback = kind == "note" ? "#FFE66D" : "#FFD60A";
                    var color = (string?)item["color"] ?? fallback;
                    var defaultFont = kind == "bubble" ? 16 : 18;
                    var fontSize = (double?)item["fontSize"] ?? defaultFont;
                    if (double.IsNaN(fontSize) || double.IsInfinity(fontSize)) fontSize = defaultFont;
                    var mark = new GuideMark
                    {
                        Kind = kind,
                        Rect = rect,
                        Color = Hex.IsMatch(color) ? color.ToUpperInvariant() : fallback,
                        Tone = (string?)item["tone"] == "dark" ? "dark" : "light",
                        Side = Sides.Contains((string?)item["side"] ?? "") ? (string)item["side"]! : "auto",
                        FontSize = Math.Max(12, Math.Min(28, fontSize)),
                        Typing = (bool?)item["typing"] ?? true,
                    };
                    if (kind == "bubble" || kind == "note")
                    {
                        mark.Text = Clean((string?)item["text"]);
                        if (mark.Text.Length == 0) continue;
                    }
                    plan.Marks.Add(mark);
                }
            }
            else if (TryRect(message["rect"], out var oldRect) && oldRect != null)
            {
                plan.Marks.Add(new GuideMark { Kind = "box", Rect = oldRect });
                var line = Clean(fallbackText);
                if (line.Length > 0) plan.Marks.Add(new GuideMark { Kind = "bubble", Rect = oldRect, Text = line });
            }
            return plan.Marks.Count > 0 ? plan : null;
        }

        // Clear() hides the WPF window without destroying it, so later plans must call Window.Show again.
        public static bool Reopen(bool started, bool visible) => !started || !visible;

        public static double Overlap(GuideBox a, GuideBox b)
        {
            var w = Math.Max(0, Math.Min(a.Right, b.Right) - Math.Max(a.X, b.X));
            var h = Math.Max(0, Math.Min(a.Bottom, b.Bottom) - Math.Max(a.Y, b.Y));
            return w * h;
        }
        public static bool Usable(GuideBox r, GuideBox visible)
        {
            var area = Overlap(r, visible);
            return area > 0 && area * 2 >= r.W * r.H;
        }

        // Bubble top-left, clamped inside the visible screen. Lower score wins; explicit side has only one choice.
        public static GuideBox Place(GuideBox anchor, double width, double height, string side, double gap, GuideBox visible,
            IReadOnlyList<GuideBox>? avoid = null, IReadOnlyList<GuideBox>? targets = null)
        {
            var options = side == "auto" ? new[] { "top", "bottom", "right", "left" } : new[] { side };
            var safe = visible.Inset(10, 10);
            var best = anchor; var score = double.PositiveInfinity;
            for (var order = 0; order < options.Length; order++)
            {
                double x = anchor.MidX - width / 2, y = anchor.Y - gap - height;
                if (options[order] == "bottom") y = anchor.Bottom + gap;
                else if (options[order] == "right") { x = anchor.Right + gap; y = anchor.MidY - height / 2; }
                else if (options[order] == "left") { x = anchor.X - gap - width; y = anchor.MidY - height / 2; }
                var fx = Math.Min(Math.Max(x, safe.X), Math.Max(safe.X, safe.Right - width));
                var fy = Math.Min(Math.Max(y, safe.Y), Math.Max(safe.Y, safe.Bottom - height));
                var rect = new GuideBox(fx, fy, width, height);
                var cost = Math.Abs(fx - x) + Math.Abs(fy - y) + order * 2 + Overlap(rect, anchor) * 2;
                if (avoid != null) foreach (var other in avoid) cost += Overlap(rect, other) * 3;
                if (targets != null) foreach (var target in targets) if (!GuideBox.Same(target, anchor)) cost += Overlap(rect, target) * 0.6;
                if (cost < score) { score = cost; best = rect; }
            }
            return best;
        }

        // Free-space placement for bubbles and sticky notes. Side candidates around an anchor come first; if they
        // collide, a coarse grid across the visible screen finds a gap. Overlap dominates the score, so a note moves
        // away from every target, bubble and earlier note before it gives up and overlaps anything. With no anchor
        // (a standalone note), the nearest edge/corner is preferred while keeping the centre clear.
        public static GuideBox PlaceFree(double width, double height, GuideBox visible, IReadOnlyList<GuideBox> occupied,
            GuideBox? anchor = null, string side = "auto", double gap = 16)
        {
            var safe = visible.Inset(12, 12);
            var maxX = Math.Max(safe.X, safe.Right - width);
            var maxY = Math.Max(safe.Y, safe.Bottom - height);
            GuideBox Choice(double rawX, double rawY) => new GuideBox(
                Math.Min(Math.Max(rawX, safe.X), maxX), Math.Min(Math.Max(rawY, safe.Y), maxY), width, height);
            double Score(GuideBox r, double clampCost, int order)
            {
                var cost = clampCost + order * 2;
                foreach (var other in occupied) cost += Overlap(r, other) * 10000;
                if (anchor is GuideBox a)
                    cost += Math.Sqrt((r.MidX - a.MidX) * (r.MidX - a.MidX) + (r.MidY - a.MidY) * (r.MidY - a.MidY)) * 0.015;
                else
                {
                    var edge = Math.Min(Math.Min(r.X - safe.X, safe.Right - r.Right), Math.Min(r.Y - safe.Y, safe.Bottom - r.Bottom));
                    var cornerX = safe.Right - width / 2; var cornerY = safe.Y + height / 2;
                    cost += edge * 0.04 + Math.Sqrt((r.MidX - cornerX) * (r.MidX - cornerX) + (r.MidY - cornerY) * (r.MidY - cornerY)) * 0.008;
                }
                return cost;
            }

            // Honour an explicit side only when it really is clear of every target/card. A model may give a
            // point or approximate box lying inside a larger target, so its preferred side can put the card
            // on top of the control. In that case fall through to the free-space search instead of covering it.
            if (anchor is GuideBox at && side != "auto")
            {
                var forced = Place(at, width, height, side, gap, visible, occupied);
                var blocked = false;
                foreach (var other in occupied)
                    if (Overlap(forced, other) > 0.5) { blocked = true; break; }
                if (!blocked) return forced;
            }

            var best = Choice(safe.X, safe.Y); var bestScore = double.PositiveInfinity;
            void Consider(double rawX, double rawY, int order = 0)
            {
                var r = Choice(rawX, rawY);
                var cost = Score(r, Math.Abs(r.X - rawX) + Math.Abs(r.Y - rawY), order);
                if (cost < bestScore) { bestScore = cost; best = r; }
            }
            if (anchor is GuideBox around)
            {
                Consider(around.MidX - width / 2, around.Y - gap - height, 0);
                Consider(around.MidX - width / 2, around.Bottom + gap, 1);
                Consider(around.Right + gap, around.MidY - height / 2, 2);
                Consider(around.X - gap - width, around.MidY - height / 2, 3);
            }
            var stepX = Math.Max(24, Math.Min(64, width / 6));
            var stepY = Math.Max(24, Math.Min(64, height / 2));
            for (var y = safe.Y; y <= maxY + 0.01; y += stepY)
                for (var x = safe.X; x <= maxX + 0.01; x += stepX) Consider(x, y);
            Consider(maxX, maxY);
            return best;
        }

        // Simulated typing: reveal one grapheme cluster at a time (so emoji/composed characters never split),
        // staggered a little between cards, finishing within 2.4 s even for a long note.
        public static double TypedDuration(string text, bool typing)
        {
            if (!typing) return 0;
            var total = new StringInfo(text).LengthInTextElements;
            return total <= 0 ? 0 : Math.Min(2.4, Math.Max(0.55, total * 0.045));
        }

        public static string Typed(string text, double elapsed, int order, bool typing)
        {
            if (!typing) return text;
            var info = new StringInfo(text);
            var total = info.LengthInTextElements;
            if (total <= 0) return "";
            var duration = TypedDuration(text, true);
            var local = elapsed - order * 0.16;
            if (local <= 0) return "";
            var count = (int)Math.Floor(total * Math.Min(1, local / duration));
            if (count < 1) count = 1;
            if (count >= total) return text;
            var outText = new StringBuilder();
            var e = StringInfo.GetTextElementEnumerator(text);
            for (var i = 0; i < count && e.MoveNext(); i++) outText.Append((string)e.Current);
            return outText.ToString();
        }

        // Grow away from the target edge the card sits next to: upward above it, downward below it, sideways
        // beside it. Standalone notes grow right/down from the top-left.
        public static string GrowMode(GuideBox whole, GuideBox? anchor)
        {
            if (anchor is GuideBox a)
            {
                if (whole.Bottom <= a.Y + 2) return "up";
                if (whole.Y >= a.Bottom - 2) return "down";
                if (whole.Right <= a.X + 2) return "left";
                if (whole.X >= a.Right - 2) return "right";
            }
            return "topLeft";
        }
        public static GuideBox Grown(GuideBox whole, double textW, double textH, double padW, double padH, double minW, double minH, string grow)
        {
            var curW = Math.Min(whole.W, Math.Max(Math.Min(minW, whole.W), Math.Ceiling(textW) + padW));
            var curH = Math.Min(whole.H, Math.Max(Math.Min(minH, whole.H), Math.Ceiling(textH) + padH));
            double x = whole.X, y = whole.Y;
            if (grow == "up") { x = whole.MidX - curW / 2; y = whole.Bottom - curH; }
            else if (grow == "down") { x = whole.MidX - curW / 2; y = whole.Y; }
            else if (grow == "left") { x = whole.Right - curW; y = whole.MidY - curH / 2; }
            else if (grow == "right") { x = whole.X; y = whole.MidY - curH / 2; }
            return new GuideBox(x, y, curW, curH);
        }

        // The edge of a bubble facing the target.
        public static (double x, double y) Edge(GuideBox r, double towardX, double towardY)
        {
            var dx = towardX - r.MidX; var dy = towardY - r.MidY;
            if (Math.Abs(dx) < 0.001 && Math.Abs(dy) < 0.001) return (r.MidX, r.MidY);
            if (Math.Abs(dx) * r.H > Math.Abs(dy) * r.W)
            {
                var x = r.MidX + (dx > 0 ? r.W / 2 : -r.W / 2);
                return (x, r.MidY + dy * Math.Abs((x - r.MidX) / dx));
            }
            var y = r.MidY + (dy > 0 ? r.H / 2 : -r.H / 2);
            return (r.MidX + dx * Math.Abs((y - r.MidY) / dy), y);
        }

        // First edge of r crossed while going from (fx,fy) to (tx,ty); the destination when it never enters r.
        public static (double x, double y) Hit(GuideBox r, double fx, double fy, double tx, double ty)
        {
            var dx = tx - fx; var dy = ty - fy;
            double lo = 0, hi = 1;
            if (!Axis(fx, dx, r.X, r.Right, ref lo, ref hi) || !Axis(fy, dy, r.Y, r.Bottom, ref lo, ref hi)) return (tx, ty);
            if (hi < 0 || lo > 1) return (tx, ty);
            var t = Math.Max(0, lo);
            return (fx + dx * t, fy + dy * t);
        }
        static bool Axis(double p, double d, double min, double max, ref double lo, ref double hi)
        {
            if (Math.Abs(d) < 0.0001) return p >= min && p <= max;
            var a = (min - p) / d; var b = (max - p) / d;
            if (a > b) { var t = a; a = b; b = t; }
            lo = Math.Max(lo, a); hi = Math.Min(hi, b);
            return lo <= hi;
        }
    }
}
