// Deepfall's look on Windows, shared by the panel, the settings window and the tray menu: Windows 11's own
// Fluent controls from WPF-UI in its light or dark theme, the Mac panel's colours, the DSH whale and one font.
using System;
using System.IO;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using Microsoft.Win32;
using System.Windows.Controls;
using System.Windows.Shapes;
using Path = System.Windows.Shapes.Path;
using Wpf.Ui.Appearance;
using Wpf.Ui.Markup;
using Ui = Wpf.Ui.Controls;

namespace Deepfall
{
    static class Look
    {
        public static readonly FontFamily Font = new FontFamily("Segoe UI Variable Text, Microsoft YaHei UI");
        public static readonly Color Accent = Color.FromRgb(0x3B, 0x82, 0xF6), Deep = Color.FromRgb(0x25, 0x63, 0xEB);
        // The panel's own colours are app resources under these names, so a theme switch repaints whatever refers to them.
        public const string Text = "DfText", Dim = "DfDim", Quiet = "DfQuiet", Warm = "DfWarm", Listen = "DfListen", Busy = "DfBusy", Aside = "DfAside",
            Line = "DfLine", Card = "DfCard", Base = "DfBase", Edge = "DfEdge", Shadow = "DfShadow", Brand = "DfBrand";
        // Dark: the charcoal glass capsule as before. Light: white frosted glass with charcoal text, and status colours
        // one step deeper so they still read on white (cyan listening, blue at work, amber aside, warm orange on a problem).
        static readonly (string key, string dark, string light)[] Palette =
        {
            (Text, "#F3F5F8", "#1F2937"), (Dim, "#9AA3B2", "#4B5563"), (Quiet, "#64748B", "#6B7280"), (Warm, "#FDBA74", "#C2410C"),
            (Listen, "#22D3EE", "#0891B2"), (Busy, "#3B82F6", "#2563EB"), (Aside, "#FBBF24", "#B45309"), (Line, "#1AFFFFFF", "#140F172A"),
            (Brand, "#578AFF", "#3B82F6"), (Base, "#000000", "#FFFFFF"),
        };
        public static bool Dark { get; private set; }

        // The whole app in WPF-UI's theme with Deepfall blue as the accent, before any window exists.
        public static void Apply(Application app, bool dark)
        {
            app.Resources.MergedDictionaries.Add(new ThemesDictionary { Theme = dark ? ApplicationTheme.Dark : ApplicationTheme.Light });
            app.Resources.MergedDictionaries.Add(new ControlsDictionary());
            app.Resources["ContentControlThemeFontFamily"] = Font;
            Colours(app, dark);
        }

        // A switch while running, through WPF-UI's own theme manager. It also repaints Application.MainWindow's backdrop and
        // title bar; here that would be the transparent panel, so the settings window (or none) stands in for it.
        public static void Theme(bool dark, Window? fluent)
        {
            if (dark == Dark) return;
            var app = Application.Current;
            var main = app.MainWindow;
            app.MainWindow = fluent;
            // WPF-UI picks the accent for the theme already in, while the theme's own brushes (links, accent buttons, switches) take
            // the accent once, as the theme comes in: so the theme, its accent, then the theme afresh.
            void Swap() => ApplicationThemeManager.Apply(dark ? ApplicationTheme.Dark : ApplicationTheme.Light, Ui.WindowBackdropType.Mica, false);
            try { Swap(); Colours(app, dark); Swap(); }
            finally { app.MainWindow = main; }
        }

        // Windows' own light or dark setting for apps.
        public static object? AppsUseLightTheme() =>
            Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", null);

        static void Colours(Application app, bool dark)
        {
            Dark = dark;
            // Deepfall blue as is (WPF-UI would lighten it on dark and darken it on light), with white text on it as on the Mac;
            // on light, the accent text one step deeper so links read on white.
            if (dark) ApplicationAccentColorManager.Apply(Accent, Deep, Accent, Color.FromRgb(0x60, 0xA5, 0xFA));
            else ApplicationAccentColorManager.Apply(Accent, Deep, Color.FromRgb(0x1D, 0x4E, 0xD8), Color.FromRgb(0x1E, 0x40, 0xAF));
            app.Resources["TextOnAccentFillColorPrimary"] = Colors.White;
            app.Resources["TextOnAccentFillColorPrimaryBrush"] = Brushes.White;
            foreach (var (key, d, l) in Palette) app.Resources[key] = Frozen(dark ? d : l);
            app.Resources[Card] = Gradient(dark ? new[] { "#FA282C36", "#FA1D2027" } : new[] { "#FCFFFFFF", "#FAF5F7FA" });
            app.Resources[Edge] = Gradient(dark ? new[] { "#40FFFFFF", "#10FFFFFF" } : new[] { "#240F172A", "#140F172A" });
            var shadow = new DropShadowEffect { BlurRadius = 24, ShadowDepth = 5, Direction = 270, Color = Colors.Black, Opacity = dark ? 0.45 : 0.16 };
            shadow.Freeze();
            app.Resources[Shadow] = shadow;
        }
        static Brush Gradient(string[] stops)
        {
            var b = new LinearGradientBrush((Color)ColorConverter.ConvertFromString(stops[0]), (Color)ColorConverter.ConvertFromString(stops[1]), 90);
            b.Freeze();
            return b;
        }
        public static Color Of(string key) => ((SolidColorBrush)Application.Current.Resources[key]).Color;
        public static T Use<T>(T e, DependencyProperty p, string key) where T : FrameworkElement { e.SetResourceReference(p, key); return e; }

        public static Brush Frozen(string hex) { var b = (Brush)new BrushConverter().ConvertFromString(hex)!; b.Freeze(); return b; }

        // DSH's whale from the Mac panel's own Whale.svg, parsed once.
        static Geometry? whale;
        public static Path Whale(double height)
        {
            if (whale == null)
            {
                using var s = new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("Whale.svg")!);
                whale = Geometry.Parse("F1 " + Regex.Match(s.ReadToEnd(), " d=\"([^\"]+)\"").Groups[1].Value);
                whale.Freeze();
            }
            return Use(new Path { Data = whale, Stretch = Stretch.Uniform, Height = height, VerticalAlignment = VerticalAlignment.Center, SnapsToDevicePixels = true }, Shape.FillProperty, Brand);
        }

        public static Ui.SymbolIcon Icon(Ui.SymbolRegular symbol, double size = 16) => new Ui.SymbolIcon { Symbol = symbol, FontSize = size };

        // A round, borderless icon button with WPF-UI's own hover and pressed fill; its Tag keeps the tip for a switch of language.
        public static Ui.Button Round(Ui.SymbolRegular symbol, string tip, Action click)
        {
            var b = new Ui.Button { Icon = Icon(symbol, 17), ToolTip = Lang.Of(tip), Tag = tip, Appearance = Ui.ControlAppearance.Transparent, Width = 32, Height = 32, Padding = new Thickness(0),
                CornerRadius = new CornerRadius(16), BorderThickness = new Thickness(0), Focusable = false, Margin = new Thickness(2, 0, 0, 0),
                HorizontalContentAlignment = HorizontalAlignment.Center, VerticalContentAlignment = VerticalAlignment.Center };
            b.SetResourceReference(Control.ForegroundProperty, Dim);
            b.Click += (_, __) => click();
            return b;
        }

        // A soft opacity breath while thinking or getting ready; none when still.
        public static void Breathe(UIElement e, double seconds)
        {
            if (seconds <= 0) { e.BeginAnimation(UIElement.OpacityProperty, null); e.Opacity = 1; return; }
            e.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(1, 0.3, TimeSpan.FromSeconds(seconds))
                { AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever, EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } });
        }
    }
}
