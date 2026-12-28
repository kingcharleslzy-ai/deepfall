// The floating panel, a glass capsule like the Mac's (charcoal in the dark theme, frosted white in the light one):
// the whale, one to four lines of input with history, then voice, stop, settings and fold. Status and the reply open
// below it in the same card. The capsule's round ends and soft shadow need a transparent window; it is small, so
// drawing it costs little. Its colours are the theme's resources (Look), so a theme switch repaints it in place.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;
using System.Windows.Controls.Primitives;
using System.Windows.Media.Effects;
using System.Windows.Shapes;
using Newtonsoft.Json.Linq;
using Ui = Wpf.Ui.Controls;

namespace Deepfall
{
    sealed class PanelWindow : Window
    {
        readonly EventWaitHandle showSignal;
        readonly Prefs prefs = Prefs.Load();
        readonly Host host;
        readonly Hotkey hotkey = new Hotkey();
        readonly TextBlock status = new TextBlock { FontSize = 13, TextWrapping = TextWrapping.Wrap, LineHeight = 20 };
        readonly TextBlock hint = new TextBlock { FontSize = 14.5, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis };
        readonly Ellipse dot = new Ellipse { Width = 8, Height = 8, Margin = new Thickness(1, 6, 10, 0), VerticalAlignment = VerticalAlignment.Top };
        readonly DropShadowEffect glow = new DropShadowEffect { ShadowDepth = 0, BlurRadius = 10, Opacity = 0.9 };
        // The theme's own text box template stays out: a bare caret and text on the capsule.
        readonly TextBox input = new TextBox { Style = new Style(typeof(TextBox)), MinLines = 1, MaxLines = 4, TextWrapping = TextWrapping.Wrap, AcceptsReturn = true, FontSize = 14.5,
            Padding = new Thickness(0), Background = Brushes.Transparent, BorderThickness = new Thickness(0),
            VerticalAlignment = VerticalAlignment.Center, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, SelectionBrush = new SolidColorBrush(Look.Accent) };
        readonly TextBox reply = new TextBox { Style = new Style(typeof(TextBox)), IsReadOnly = true, TextWrapping = TextWrapping.Wrap, FontSize = 14.5, Background = Brushes.Transparent,
            BorderThickness = new Thickness(0), Padding = new Thickness(0), MaxHeight = 260, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Visibility = Visibility.Collapsed, Margin = new Thickness(0, 8, 0, 0), SelectionBrush = new SolidColorBrush(Look.Accent) };
        readonly StackPanel more = new StackPanel { Margin = new Thickness(4, 0, 10, 14), Visibility = Visibility.Collapsed };
        readonly DockPanel statusRow = new DockPanel { Margin = new Thickness(0, 10, 0, 0) };
        readonly Ui.Button mic, stop;
        readonly Ui.Button[] buttons;
        // The card with its shadow margin, scaled whole by the panel's size (#618): WPF lays text and icons out again at that size.
        readonly Grid shell = new Grid();
        string breath = "";
        // The notice is a problem's; the notice is a finished task's receipt, gone after two seconds.
        bool warned, receipt;
        Tray? tray;
        Settings? settings;
        Voice? voice;
        readonly Queue<byte[]> heard = new Queue<byte[]>();
        string? pending;
        FormattableString? notice;
        int pendingBytes, browsing = -1;
        // The host's view: phase, detail, the step's target app, and a handoff to the user's own input.
        string phase = "off", detail = "";
        string? target, yieldId;
        int yields;
        bool speech, waiting, hostUp;
        uint lastInput;
        double lastActivity;
        IntPtr previous;
        int previousPid;
        readonly Stopwatch clock = Stopwatch.StartNew();
        readonly GuideOverlay guide = new GuideOverlay();
        // Guide mode (只教我): inputs carry mode=teach; n invalidates a late overlay from an earlier line.
        bool teach;
        double teachAt;
        int asks;
        public bool Teaching => teach;
        public bool GuideShown => guide.Shown;
        public JObject State = new JObject();
        // The model as the host's state has it: the maker in use and the one that recognises speech (null for none). A host from
        // before the choice names neither and runs on DeepSeek only; "" is one that could not read which was picked.
        // The last choice, until the host names it as its own, even after a restart of the panel: made while the host is away or
        // lost on the way, the next one is told again.
        public string? Wanted { get => prefs.Wanted; private set { if (prefs.Wanted == value) return; prefs.Wanted = value; prefs.Save(); } }
        public bool OneMaker => State.Count > 0 && State["models"] == null;
        public string? Vendor => !OneMaker ? (string?)State["vendor"] : State["provider"] != null || Maker.All[0].Stored ? "deepseek" : null;
        public string? Hears => OneMaker ? Vendor : (string?)State["voice"];
        public JToken? Model(string? id) => State["models"]?.FirstOrDefault(m => (string?)m["id"] == id);
        public string? ModelName => Vendor == null ? null : (string?)Model(Vendor)?["name"] ?? Maker.Of(Vendor)?.Name;
        public FormattableString NoSpeech => Vendor == "custom" ? $"{ModelName} 不带语音识别，先打字吧。" : (FormattableString)$"Kimi 不带语音识别，先打字吧。";
        public bool Deaf => Vendor is "kimi" or "custom" && Hears == null;
        // What the relay said of the trial in use; or, with nobody in use, that the one picked needs its code again.
        public JObject? Trial => Vendor is "trial" or null ? State["trial"] as JObject : null;
        // Whether a state that names another maker is the host's word on the choice, not one from before it heard: after it
        // complained, or when asked again a while later.
        bool answered;
        readonly DispatcherTimer unanswered = new DispatcherTimer { Interval = TimeSpan.FromSeconds(5) };
        // The trial, or the user's own address, is being left; of the trial it is said once the host is back. A host that does not
        // let go of it in time is started again anyway; it has 5 seconds to tell the relay, and its session to close before that.
        string? leaving;
        readonly DispatcherTimer overdue = new DispatcherTimer { Interval = TimeSpan.FromSeconds(15) };
        // Nothing new goes to a host that has yet to say it uses the one chosen, or that is letting go of one.
        bool Settled => hostUp && Wanted == null && leaving == null;
        public void Use(string id)
        {
            CancelVoice();   // what was said to one maker never goes to another
            Render();
            Wanted = id;
            if (!hostUp) return;
            answered = false;
            host.Send(new { action = "model", text = id });
            unanswered.Stop(); unanswered.Start();
            Shown(id);
        }
        // Shown at once; the host's own state follows, with this model's levels, or the old one when it could not switch.
        void Shown(string id) { if (!OneMaker && State.Count > 0) { State["vendor"] = id; State.Remove("levels"); } }
        // The thinking level it runs at; another starts a new conversation.
        public void Think(string level) { host.Send(new { action = "thinking", text = level }); State["thinking"] = level; }
        public JArray Blocked = new JArray();
        public bool Animations = true;
        public bool MouseAllowed = true;
        bool borrowing, borrowHint, globalPause;
        // The runtime's preparation or a failure to start, until the host answers: shown with cancel and retry on the account page.
        public FormattableString? Prep;
        bool Working => phase == "active" || phase == "stopping" || phase == "blocked" || yieldId != null;
        // The pet, when the look is not the capsule; a line sent with no answer yet; whether the panel had nothing to show.
        Mascot? pet;
        bool submitted, wasEmpty = true, wasWorking;
        // The window being worked in, while the heartbeat knows it (#586 targetBounds), for the pet to keep out of its way.
        Native.Rect? spot;
        readonly HashSet<string> unreadable = new HashSet<string>();
        readonly DispatcherTimer finished = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        // While a task runs: its step and start, and a once-a-second redraw of the time in the input's hint; stopped when idle.
        readonly DispatcherTimer tick = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        int steps;
        double? started;

        public PanelWindow(EventWaitHandle showSignal)
        {
            this.showSignal = showSignal;
            // WM_ACTIVATE also covers clicking the already visible panel after changing apps.
            SourceInitialized += (_, __) => HwndSource.FromHwnd(new WindowInteropHelper(this).Handle).AddHook(
                (IntPtr h, int msg, IntPtr w, IntPtr other, ref bool handled) => {
                    if (msg == 6 && ((long)w & 65535) != 0) Remember(other);
                    return IntPtr.Zero;
                });
            Lang.Use(prefs.Language);
            host = new Host(SynchronizationContext.Current!);
            Title = "Deepfall";
            SizeToContent = SizeToContent.Height;
            WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent; ResizeMode = ResizeMode.NoResize; Topmost = true; ShowInTaskbar = false;
            FontFamily = Look.Font;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);
            Look.Use(status, TextBlock.ForegroundProperty, Look.Dim);
            Look.Use(hint, TextBlock.ForegroundProperty, Look.Quiet);
            Look.Use(Look.Use(input, Control.ForegroundProperty, Look.Text), TextBoxBase.CaretBrushProperty, Look.Listen);
            Look.Use(reply, Control.ForegroundProperty, Look.Text);
            mic = Look.Round(Ui.SymbolRegular.Mic24, "语音（连续听，停顿自动发送）", ToggleVoice);
            stop = Look.Round(Ui.SymbolRegular.RecordStop24, "停止当前任务", StopTask);
            // One row: whale, name, input (its hint behind it when empty), then the buttons.
            var field = new Grid { Margin = new Thickness(0, 11, 6, 11) };
            field.Children.Add(hint);
            field.Children.Add(input);
            var bar = new DockPanel { LastChildFill = true, MinHeight = 46 };
            var whale = Look.Whale(17);
            whale.Margin = new Thickness(4, 0, 10, 0);
            var name = Look.Use(new TextBlock { Text = "Deepfall", FontSize = 14.5, FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 12, 0) }, TextBlock.ForegroundProperty, Look.Text);
            foreach (var e in new UIElement[] { whale, name }) { DockPanel.SetDock(e, Dock.Left); bar.Children.Add(e); }
            buttons = new[] { Look.Round(Ui.SymbolRegular.ChevronUp24, "收起", Collapse), Look.Round(Ui.SymbolRegular.Settings24, "设置", FromGear), stop, mic };
            foreach (var b in buttons)
            { b.VerticalAlignment = VerticalAlignment.Center; DockPanel.SetDock(b, Dock.Right); bar.Children.Add(b); }
            bar.Children.Add(field);
            // Below the capsule, in the same card: a status line with its coloured dot, then the reply.
            DockPanel.SetDock(dot, Dock.Left);
            statusRow.Children.Add(dot);
            statusRow.Children.Add(status);
            more.Children.Add(Look.Use(new Border { Height = 1 }, Border.BackgroundProperty, Look.Line));
            more.Children.Add(statusRow);
            more.Children.Add(reply);
            var root = new StackPanel();
            root.Children.Add(bar);
            root.Children.Add(more);
            // The shadow sits on its own layer behind the card, so the text never goes through the effect.
            var radius = new CornerRadius(23);
            shell.Children.Add(Look.Use(Look.Use(new Border { CornerRadius = radius }, Border.BackgroundProperty, Look.Base), UIElement.EffectProperty, Look.Shadow));
            var card = new Border { Child = root, Padding = new Thickness(12, 0, 7, 0), CornerRadius = radius, BorderThickness = new Thickness(1) };
            shell.Children.Add(Look.Use(Look.Use(card, Border.BackgroundProperty, Look.Card), Border.BorderBrushProperty, Look.Edge));
            shell.MouseLeftButtonDown += (_, e) => { if (e.ButtonState == MouseButtonState.Pressed && pet == null) DragMove(); };
            Content = shell;
            Resize();
            input.TextChanged += (_, __) => hint.Visibility = input.Text.Length == 0 ? Visibility.Visible : Visibility.Hidden;
            input.PreviewKeyDown += OnKey;
            Closing += (_, e) => { e.Cancel = true; Collapse(); };
            // Beside the pet, a card that grows or moves to another monitor's scale is placed again; one with nothing left to show goes.
            SizeChanged += (_, __) => Anchor();
            Deactivated += (_, __) => Render();
            finished.Tick += (_, __) => { finished.Stop(); if (receipt) notice = null; borrowHint = false; Render(); };
            tick.Tick += (_, __) => Render();
            host.Message += OnMessage;
            host.Failed += text => { Down(); Say($"{text} 可在托盘菜单里点「重启后台」。", true); Prep = text; settings?.Prep(); };
            host.Progress += text => { Say(text); Prep = text; settings?.Prep(); };
            unanswered.Tick += (_, __) => { unanswered.Stop(); answered = true; if (Wanted != null) host.Send(new { action = "settings" }); };
            overdue.Tick += (_, __) => RestartHost();
            hotkey.Pressed += OnHotkey;
            hotkey.External += TakeOver;
            // Locking the screen pauses a running task, as on the Mac.
            SystemEvents.SessionSwitch += (_, e) => {
                if (e.Reason != SessionSwitchReason.SessionLock || !Working) return;
                host.Send(new { action = "pause" });
                Dispatcher.BeginInvoke(new Action(() => { ClearBorrowHint(); Render(); }));
            };
            // Following Windows: its light or dark switch for apps arrives as a general preference change.
            SystemEvents.UserPreferenceChanged += (_, e) => { if (e.Category == UserPreferenceCategory.General) Dispatcher.BeginInvoke(new Action(ApplyTheme)); };
            new DispatcherTimer(TimeSpan.FromMilliseconds(80), DispatcherPriority.Background, (_, __) => WatchInput(), Dispatcher).Start();
            // Not while the runtime or the plugin is being prepared.
            new DispatcherTimer(TimeSpan.FromSeconds(5), DispatcherPriority.Background, (_, __) => { if (Updates.Pending && hostUp && !Working && !IsVisible) Updates.Apply(host); }, Dispatcher).Start();
        }

        public void Boot()
        {
            tray = new Tray(this);
            Dress();
            if (!hotkey.Register(prefs.Hotkey)) Say($"快捷键 {prefs.Hotkey} 被别的程序占用了，在设置里换一个。", true);
            var signal = new Thread(() => { while (true) { showSignal.WaitOne(); Dispatcher.BeginInvoke(new Action(() => Toggle(true))); } }) { IsBackground = true };
            signal.Start();
            Say($"准备中…"); Prep = notice;
            host.Start();
            Toggle(true);
            // Start at sign-in in the installed app as last chosen; a file from before the choice was kept takes what is set now.
            if (Autostart.Installed)
            {
                prefs.StartAtSignIn ??= !prefs.Onboarded || Autostart.On;
                if (prefs.StartAtSignIn == true && !Autostart.On) Autostart.Set(true);
            }
            // The first start: connect the account, then the shortcut.
            if (!prefs.Onboarded) { prefs.Onboarded = true; OpenSettings("account"); }
            prefs.Save();
            var later = new DispatcherTimer { Interval = TimeSpan.FromMinutes(1) };
            later.Tick += async (_, __) => { later.Interval = TimeSpan.FromHours(6); try { await Updates.Check(); } catch { } };
            later.Start();
        }

        // ---- showing and hiding ----
        void Remember(IntPtr hwnd) => Native.GetWindowThreadProcessId(previous = hwnd, out previousPid);
        public void Toggle(bool show)
        {
            if (IsVisible && !show) { Collapse(); return; }
            if (teach && clock.Elapsed.TotalSeconds - teachAt > 600) teach = false;
            var front = Native.GetForegroundWindow();
            if (!IsVisible) { Show(); if (pet == null) PlaceTop(); }
            pet?.Poke(true);
            Anchor();
            Activate();
            if (front != new WindowInteropHelper(this).Handle) Remember(front);
            input.Focus();
            if (hostUp) host.Send(teach ? new { action = "shown", mode = "teach" } : (object)new { action = "shown" });
        }
        // The tray's one-way lesson switch: while on, every line until switched off or ten idle minutes is read-only.
        public void ToggleTeach()
        {
            teach = !teach;
            teachAt = clock.Elapsed.TotalSeconds;
            if (!teach) guide.Clear();
            Say(teach ? (FormattableString)$"只教我：我只圈出来不动手，你自己点" : (FormattableString)$"回到替你操作");
        }
        // Top centre of the screen under the pointer, in that monitor's own pixels.
        void PlaceTop()
        {
            var area = Native.WorkAreaUnderPointer();
            var hwnd = new WindowInteropHelper(this).Handle;
            Native.GetWindowRect(hwnd, out var r);
            Native.SetWindowPos(hwnd, IntPtr.Zero, area.Left + (area.Right - area.Left - (r.Right - r.Left)) / 2, area.Top + (area.Bottom - area.Top) / 12, 0, 0, 0x0001 | 0x0004 | 0x0010);
        }
        void Collapse() { guide.Clear(); CancelVoice(); Hide(); }
        void OnHotkey()
        {
            if (IsVisible && IsActive && voice != null) { Collapse(); return; }
            if (IsVisible && IsActive) { ToggleVoice(); return; }
            Toggle(true);
            if (voice == null && (speech && !Deaf || Spent)) StartVoice();
        }

        // ---- typing ----
        void OnKey(object sender, KeyEventArgs e)
        {
            if (e.Key == Key.Escape) { Collapse(); e.Handled = true; }
            else if (e.Key == Key.Enter && !Keyboard.Modifiers.HasFlag(ModifierKeys.Shift)) { Submit(input.Text, false); e.Handled = true; }
            else if ((e.Key == Key.Up && input.GetLineIndexFromCharacterIndex(input.CaretIndex) == 0 || e.Key == Key.Down && input.GetLineIndexFromCharacterIndex(input.CaretIndex) == input.LineCount - 1)
                && prefs.History.Count > 0 && (input.Text.Length == 0 || browsing >= 0))
            {
                browsing = e.Key == Key.Up ? (browsing < 0 ? prefs.History.Count - 1 : Math.Max(0, browsing - 1)) : browsing + 1;
                if (browsing >= prefs.History.Count) { browsing = -1; input.Text = ""; } else input.Text = prefs.History[browsing];
                input.CaretIndex = input.Text.Length;
                e.Handled = true;
            }
            else if (e.Key != Key.Up && e.Key != Key.Down) browsing = -1;
        }

        void Submit(string text, bool spoken)
        {
            text = text.Trim();
            if (text.Length == 0) return;
            if (!Settled) { Say($"后台还没准备好，稍等一下再发。", true); return; }
            if (!spoken) { input.Clear(); browsing = -1; }
            prefs.History.Remove(text);
            prefs.History.Add(text);
            if (prefs.History.Count > 50) prefs.History.RemoveAt(0);
            prefs.Save();
            reply.Visibility = Visibility.Collapsed;
            submitted = true;
            var front = IsActive ? previous : Native.GetForegroundWindow();
            var names = FrontNames(front, out var pid);
            var frontmost = (!IsActive || pid == previousPid) && !Native.ToolWindow(front) && names.Length > 2 && names[2] is string id
                ? new { id, name = names[0], pid, windowId = front.ToString() } : null;
            asks++;
            GuideDiagnostics.Log($"Submit n={asks}");
            guide.Clear("new submit");
            var message = new JObject {
                ["action"] = "submit", ["text"] = text, ["n"] = asks,
                ["frontmost"] = frontmost == null ? JValue.CreateNull() : JToken.FromObject(frontmost),
            };
            if (teach)
            {
                if (clock.Elapsed.TotalSeconds - teachAt > 600) teach = false;
                else { message["mode"] = "teach"; teachAt = clock.Elapsed.TotalSeconds; }
            }
            host.Send(message);
            // Hand the foreground back: DSH's helper may need it, and the user's window is the default target.
            Native.AllowSetForegroundWindow(Native.AsfwAny);
            if (IsActive && previous != IntPtr.Zero && pid == previousPid && voice == null) Native.SetForegroundWindow(previous);
        }
        public void StopTask() { guide.Clear(); asks++; CancelVoice(); host.Send(new { action = "stop" }); }
        public void Continue() { if (yieldId != null) host.Send(new { action = "idle", id = yieldId }); }
        public void ClearGuide() => guide.Clear();

        // ---- voice: tap once, speak, pauses send ----
        void ToggleVoice() { if (voice != null) { CancelVoice(); Render(); } else StartVoice(); }
        // The trial's time today is used up and nothing is under way: a new task cannot start, one at work goes on being told.
        bool Spent => !CanStop && Deepfall.Trial.Spent(Trial);
        void StartVoice()
        {
            if (Spent) { input.Focus(); Say(Deepfall.Trial.Tomorrow); return; }
            if (Deaf) { input.Focus(); Say(NoSpeech); return; }
            if (!speech || !Settled) { Say($"语音还没准备好，等会儿再点麦克风。"); return; }
            if (!Voice.HasMicrophone()) { input.Focus(); Say($"没找到麦克风，直接打字跟我说吧。"); return; }
            var v = new Voice(SynchronizationContext.Current!);
            v.Gate.Utterance += audio =>
            {
                if (voice != v || !IsVisible) return;
                if (heard.Count >= 2) { CancelVoice(); Say($"说得太快我没跟上，先关麦了，后面几句没做。"); return; }
                heard.Enqueue(audio);
                TranscribeNext();
            };
            v.Lost += () => { if (voice == v) { CancelVoice(); Say($"耳机或麦克风断开了，我先关麦，接好再按一次快捷键。"); } };
            v.Silent += () => { if (voice == v) { CancelVoice(); Say($"麦克风没有声音，我先关麦了：看看耳机开没开，或在系统声音设置里换个默认麦克风。", true); } };
            v.Changed += Render;
            v.Gate.SpeakingChanged += _ => Render();
            try { v.Start(); }
            catch (Exception e) when (e is UnauthorizedAccessException || (e as COMException)?.ErrorCode == unchecked((int)0x80070005))
            { v.Dispose(); Say($"麦克风权限没开：去 设置 › 隐私和安全性 › 麦克风，打开「让桌面应用访问你的麦克风」，或者直接打字。", true); return; }
            catch { v.Dispose(); Say($"麦克风打不开，先打字跟我说吧。"); return; }
            voice = v;
            notice = null;
            host.Send(new { action = "shown" });
            Render();
        }
        void TranscribeNext()
        {
            if (voice == null || pending != null || heard.Count == 0) return;
            var audio = heard.Dequeue();
            string path;
            try { path = Wav.Save(audio, Paths.Voice); } catch { CancelVoice(); Say($"录音没准备好，我先关麦了。"); return; }
            pendingBytes = audio.Length;
            pending = Guid.NewGuid().ToString();
            Render();
            host.Send(new { action = "voice", text = path, id = pending });
        }
        void CancelVoice()
        {
            voice?.Dispose();
            voice = null;
            heard.Clear();
            if (pending != null) { pending = null; host.Send(new { action = "voiceCancel" }); }
        }

        // ---- the host's messages ----
        void OnMessage(JObject m)
        {
            var text = (string?)m["text"] ?? "";
            var type = (string?)m["type"];
            // A line counts as sent until the host answers it, as on the Mac.
            if (m["stopped"]?.Value<bool>() == true || type == "done" || type == "unsent" || (type == "reply" || type == "error") && text.Length > 0) submitted = false;
            else if (type == "status") submitted = m["next"]?.Value<bool>() == true || submitted && (string?)m["phase"] != "active";
            // Beside the pet, a task starting, any answer, a problem or a done receipt opens the panel without taking the keyboard.
            if (pet != null && (type == "reply" || type == "error") && text.Length > 0) Pop();
            if (type == "error" && text.Length > 0) pet?.Flash("wait");
            if (type == "done" && pet != null) { pet.Flash("done"); Pop(); finished.Stop(); finished.Start(); }
            // A task that ran and ended well cheers with its answer too, as on the Mac.
            if (type == "reply" && m["cheer"]?.Value<bool>() == true) pet?.Flash("done");
            switch (type)
            {
                case "launch": Settings.Open(text); return; // The panel is outside the host job that ends on exit.
                case "mouse": MouseAllowed = m["on"]?.Value<bool>() ?? true; settings?.Refresh(); break;
                case "borrow": Borrow(phase == "active" && m["on"]?.Value<bool>() == true); Render(); break;
                case "status":
                    hostUp = true;
                    if (Prep != null) { Prep = null; settings?.Prep(); }
                    waiting = false;
                    var id = (string?)m["yieldId"];
                    if (id != yieldId) { yieldId = id; lastActivity = clock.Elapsed.TotalSeconds; }
                    var oldPhase = phase;
                    phase = (string?)m["phase"] ?? phase; detail = (string?)m["detail"] ?? detail; target = (string?)m["target"] ?? target; yields = (int?)m["yields"] ?? 0;
                    if (phase != oldPhase) GuideDiagnostics.Log($"status {oldPhase} -> {phase}");
                    if (!Working) target = null;
                    if (phase != "active") { ClearBorrowHint(); Borrow(false); }
                    if (phase == "ready" || phase == "off") globalPause = false;
                    if (phase != "active") { tick.Stop(); started = null; } else if (!tick.IsEnabled) { started ??= clock.Elapsed.TotalSeconds; tick.Start(); }
                    notice = null;
                    if (pet != null && Working && !wasWorking) Pop();
                    wasWorking = Working;
                    Render();
                    break;
                case "reply": if (text.Length > 0) ShowReply(text, false); else if (m["stopped"]?.Value<bool>() == true) Say($"已停下。"); break;
                case "done": Say($"已完成"); receipt = true; break;
                // A session that never opened (no key, no account), as the host marks it, leaves nothing running.
                case "error": answered = true; if (m["connecting"]?.Value<bool>() == true) phase = "off"; ShowReply(text, true); break;
                case "unsent": if (input.Text.Length == 0) input.Text = text; Say($"这句没发出去，还在输入框里。", true); break;
                case "voice":
                    if ((string?)m["id"] != pending || voice == null || !IsVisible) return;
                    pending = null;
                    if (m["error"]?.Value<bool>() == true) { CancelVoice(); ShowReply(text, true); return; }
                    // At least 0.8 s of speech that came back empty: say so; a cough stays quiet.
                    if (text.Length == 0) { if (pendingBytes >= 25600) Say($"没听清，再说一次。"); else Render(); }
                    else { Submit(text, true); Say($"已听清：{text}"); }
                    TranscribeNext();
                    break;
                case "state":
                    var back = State.Count == 0;   // the first after a start
                    State = m; hostUp = true; Prep = null;
                    if (Wanted is string want)
                    {
                        if (OneMaker || want == Vendor || answered && !back) Wanted = null;
                        else if (back) Use(want);
                        else Shown(want);
                    }
                    settings?.Refresh();
                    // The first start's address was waiting for this: its page comes to the front, then what was typed is tried.
                    if (back && Own != null && Vendor == null && settings?.IsActive != true) OpenSettings("account");
                    if (back && Queued) { Tell(Asking); AskTry(); }
                    if (back && leaving != null) { if (leaving == "trial") _ = SayLeft(); leaving = null; }
                    break;
                case "tried": if ((string?)m["id"] == trying.id) trying.done?.TrySetResult(m); break;
                case "blocklist": Blocked = m["apps"] as JArray ?? new JArray(); settings?.Refresh(); break;
                case "found": settings?.Found(m["items"] as JArray ?? new JArray()); break;
                case "animations": Animations = m["on"]?.Value<bool>() ?? true; settings?.Refresh(); break;
                case "speech": speech = m["on"]?.Value<bool>() == true; hostUp = true; Render(); break;
                // Live on the submit that produced it: accept while the model is still working (active) as well
                // as at its final reply (ready). The submit counter still rejects a late overlay from an earlier line.
                case "mark":
                    var markN = (int?)m["n"] ?? -1;
                    var markCount = m["marks"] is JArray markList ? markList.Count : 0;
                    GuideDiagnostics.Log($"mark recv n={markN} asks={asks} phase={phase} marks={markCount}");
                    if (markN == asks && (phase == "active" || phase == "ready"))
                    {
                        guide.Show(m, reply.Text);
                        GuideDiagnostics.Log($"mark handled shown={guide.Shown}");
                    }
                    else GuideDiagnostics.Log("mark ignored");
                    break;
                case "guideShot": _ = CaptureGuidePreview((string?)m["id"]); return;
                case "trace":
                    var beat = (string?)m["beat"];
                    var was = spot;
                    if (m["reset"]?.Value<bool>() == true) { spot = null; steps = 0; started = clock.Elapsed.TotalSeconds; }
                    steps = (int?)m["step"] ?? steps;
                    if (Pet.Bounds(m["targetBounds"]) is Native.Rect bounds) spot = bounds;
                    // For the pet (#586): the step's kind.
                    if ((string?)m["kind"] == "step" || m["actionKind"] != null) pet?.Step((string?)m["actionKind"]);
                    var beating = !string.IsNullOrEmpty(beat) && phase == "active";
                    if (beating) detail = beat!;
                    if (beating || !Equals(was, spot)) Render();
                    break;
                case "restart": RestartHost(null); break;
            }
        }

        // The screenshot request follows the mark in pipe order. Give WPF one render pass to paint the
        // transparent overlay, then copy the real screen rectangle so the model verifies what the user sees.
        async Task CaptureGuidePreview(string? id)
        {
            if (string.IsNullOrEmpty(id)) return;
            await Task.Delay(320);
            var png = guide.CapturePng();
            GuideDiagnostics.Log("guideShot " + (png == null ? "failed shown=" + guide.Shown : "ok chars=" + png.Length));
            host.Send(new { action = png == null ? "guideShotError" : "guideShotResult", id, text = png ?? (guide.Shown ? "截图失败" : "叠加层未显示") });
        }

        void Say(FormattableString text, bool warn = false) { notice = text; warned = warn; receipt = false; Render(); }
        void ShowReply(string text, bool warn) { reply.Text = text; Look.Use(reply, Control.ForegroundProperty, warn ? Look.Warm : Look.Text); reply.Visibility = Visibility.Visible; Render(); }
        void Render()
        {
            if (pet != null)
            {
                var (act, urgent) = Pet.Mood(phase, yieldId != null, voice?.Gate.Speaking == true, pending != null || heard.Count > 0, submitted, Updates.Pending, voice != null);
                pet.Update(act, urgent, Working, spot);
            }
            stop.Visibility = Working ? Visibility.Visible : Visibility.Collapsed;
            Look.Use(mic, Control.ForegroundProperty, voice != null ? Look.Listen : Look.Dim);
            var opening = pending == null && voice?.Ready == false;   // the microphone, not giving sound yet
            var listening = pending != null ? "识别中" : voice == null ? null : opening ? "准备中…" : voice.Gate.Speaking ? "在听你说…" : "正在听";
            var aside = yieldId != null ? (yields >= 4 ? "等你忙完，在托盘点「继续任务」" : "你先忙，停手几秒我接着弄") : null;
            var busy = Working || phase == "paused";
            var t = (int)(clock.Elapsed.TotalSeconds - (started ?? 0));
            FormattableString time = t < 60 ? $"{t} 秒" : (FormattableString)$"{t / 60} 分 {t % 60:00} 秒";
            hint.Text = Lang.T(phase != "active" || started == null ? $"点击打字，或按 {prefs.Hotkey} 说话" : steps > 0 ? $"第 {steps} 步 · 已用 {time}" : (FormattableString)$"已用 {time}");
            status.Text = phase == "active" && (borrowing || borrowHint) ? Lang.Of("借一下你的鼠标，你一动我就停") : (listening ?? aside) is string now ? Lang.Of(now) : notice != null ? Lang.T(notice) : busy ? detail : "";
            // The dot speaks the Mac's language: cyan listening, blue breathing at work, amber aside, warm on a problem.
            var warn = listening == null && aside == null && notice != null && warned;
            Look.Use(status, TextBlock.ForegroundProperty, warn ? Look.Warm : Look.Dim);
            var fill = listening != null ? (pending != null ? Look.Busy : voice!.Ready ? Look.Listen : Look.Quiet) : aside != null ? Look.Aside : warn ? Look.Warm : busy && notice == null ? Look.Busy : Look.Quiet;
            Look.Use(dot, Shape.FillProperty, fill);
            dot.Effect = fill == Look.Listen ? glow : null;
            glow.Color = Look.Of(Look.Listen);
            var mode = opening ? "ready" : pending != null || (busy && listening == null && aside == null && notice == null && phase == "active") ? "busy" : voice?.Gate.Speaking == true ? "voice" : "";
            if (mode != breath) { breath = mode; Look.Breathe(dot, mode == "ready" ? 1.2 : mode == "busy" ? 0.9 : mode == "voice" ? 0.45 : 0); }
            statusRow.Visibility = status.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
            more.Visibility = statusRow.Visibility == Visibility.Visible || reply.Visibility == Visibility.Visible ? Visibility.Visible : Visibility.Collapsed;
            // With the pet on screen, a panel that has just run out of things to show goes away and the pet stays alone.
            var empty = pet != null && !IsActive && input.Text.Length == 0 && voice == null && !Working && !submitted && more.Visibility == Visibility.Collapsed;
            if (empty && !wasEmpty && IsVisible) Hide();
            wasEmpty = empty;
        }

        // ---- the look: 蓝铃 by default, the capsule, or an imported skin ----
        // The capsule creates nothing and reads nothing. A skin that cannot show even its idle leaves the capsule, said once.
        void Dress()
        {
            var dir = Shelf.Folder(prefs.Appearance);
            if (pet != null && pet.Dir == dir) return;
            pet?.Dispose();
            pet = null;
            var skin = dir == null ? null : Skin.Load(dir, dir == Shelf.Builtin);
            if (dir != null && skin == null) Unreadable(dir);
            else if (skin != null)
            {
                var p = pet = new Mascot(dir!, skin, prefs.MascotPos, () => prefs.MascotAnimate, () => IsVisible, Menus.Build(this), Prefs.Zoom(Prefs.PetSizes, prefs.MascotSize));
                p.Clicked += () => Toggle(true);
                p.Moved += Anchor;
                p.Dropped += () => prefs.Save();
                p.Broken += () => { if (pet != p) return; pet = null; p.Dispose(); Unreadable(p.Dir); };
                wasEmpty = false;
            }
            else if (IsVisible) PlaceTop();
            Render();
        }
        void Unreadable(string dir) { if (unreadable.Add(dir)) Say($"这个桌宠形象读不了，先用极简胶囊。", true); else Render(); }
        // Beside the pet without taking the keyboard.
        void Pop()
        {
            pet!.Poke(true);
            if (!IsVisible) { ShowActivated = false; Show(); ShowActivated = true; }
            Anchor();
        }
        // The card (18 DIP inside its window, for the shadow) above or below the pet, whole on its monitor and clear of it.
        void Anchor()
        {
            if (pet == null || !IsVisible) return;
            var hwnd = new WindowInteropHelper(this).Handle;
            Native.GetWindowRect(hwnd, out var r);
            var p = pet.Target;
            var scale = VisualTreeHelper.GetDpi(this).DpiScaleX;
            var inset = (int)Math.Round(18 * Prefs.Zoom(Prefs.BarSizes, prefs.BarSize) * scale);
            var (x, y) = Pet.Anchor(r.Right - r.Left - 2 * inset, r.Bottom - r.Top - 2 * inset, p, Native.MonitorAt((p.Left + p.Right) / 2, (p.Top + p.Bottom) / 2).work,
                (int)Math.Round(4 * scale), (int)Math.Round(8 * scale));
            if (x - inset != r.Left || y - inset != r.Top) Native.SetWindowPos(hwnd, IntPtr.Zero, x - inset, y - inset, 0, 0, 0x0001 | 0x0004 | 0x0010);
        }
        public bool PetOn => prefs.Appearance != "capsule";
        public string Appearance => prefs.Appearance;
        public void SetLook(string look) { prefs.Appearance = look; prefs.Save(); Dress(); settings?.Refresh(); }
        public void ToggleLook() => SetLook(PetOn ? "capsule" : "bluebell");
        public bool Motion { get => prefs.MascotAnimate; set { prefs.MascotAnimate = value; prefs.Save(); pet?.Refresh(); } }
        // The sizes from settings (#618), at once: the pet's window, and the panel scaled whole, 520 DIP wide at standard.
        public string PetSize { get => prefs.MascotSize is string v && Prefs.PetSizes.ContainsKey(v) ? v : "standard"; set { prefs.MascotSize = value; prefs.Save(); if (pet != null) pet.Zoom = Prefs.Zoom(Prefs.PetSizes, value); } }
        public string BarSize { get => prefs.BarSize is string v && Prefs.BarSizes.ContainsKey(v) ? v : "standard"; set { prefs.BarSize = value; prefs.Save(); Resize(); } }
        void Resize()
        {
            var z = Prefs.Zoom(Prefs.BarSizes, prefs.BarSize);
            // The margin sits outside the transform, so it is scaled here with the window, as the anchor's inset is.
            (shell.LayoutTransform, shell.Margin) = (z == 1 ? Transform.Identity : new ScaleTransform(z, z), new Thickness(18 * z));
            // The capsule on screen keeps its centre, wherever it was put; beside the pet, Anchor places it again.
            var w = (520 + 2 * 18) * z;
            if (pet == null && IsVisible) Left -= (w - Width) / 2;
            Width = w;
        }
        // 看看我在忙啥 from the menu: sent as a typed line would be, leaving any draft in the box.
        public void Glance() => Submit(Pet.GlanceLine, true);
        public bool CanContinue => yieldId != null;
        public bool CanStop => Working || phase == "paused";

        // ---- yielding to the user's own keyboard and mouse ----
        void ClearBorrowHint() { if (borrowHint) { borrowHint = false; finished.Stop(); } }
        void Borrow(bool on)
        {
            if (borrowing == on) return;
            borrowing = on;
            if (!hotkey.Watch(on) && on) TakeOver();
            if (on) { borrowHint = true; finished.Stop(); finished.Start(); }
            if (on && !IsVisible) Pop();
            if (!on) lastInput = Native.LastInputTick();
        }
        void TakeOver()
        {
            if (!borrowing || waiting || phase != "active") return;
            globalPause = waiting = true;
            host.Send(new { action = "activity" });
        }
        // GetLastInputInfo says some input came; it counts only in the step's target app in front.
        void WatchInput()
        {
            if (borrowing) return;
            if (!Working) { waiting = false; return; }
            var tick = Native.LastInputTick();
            var fresh = tick != lastInput;
            lastInput = tick;
            var now = clock.Elapsed.TotalSeconds;
            if (waiting || IsActive || pending != null) { if (fresh) lastActivity = now; return; }
            var mine = target == null ? (bool?)null : Target.Matches(target, FrontNames(Native.GetForegroundWindow(), out _));
            if (yieldId != null)
            {
                if (fresh && (globalPause || mine != false)) lastActivity = now;
                var quiet = 3 * (1 << Math.Max(0, Math.Min(yields, 3) - 1));
                if (yields < 4 && now - lastActivity >= quiet) { waiting = true; host.Send(new { action = "idle", id = yieldId }); }
            }
            else if (fresh && mine == true && phase == "active") { waiting = true; host.Send(new { action = "activity" }); }
        }
        static int frontPid;
        static string?[] frontNames = new string?[0];
        static string?[] FrontNames(IntPtr hwnd, out int pid)
        {
            Native.GetWindowThreadProcessId(hwnd, out pid);
            if (pid == frontPid) return frontNames;
            frontPid = pid;
            try
            {
                using var p = Process.GetProcessById(pid);
                var path = p.MainModule?.FileName;
                return frontNames = new[] { p.ProcessName, p.ProcessName + ".exe", path, path == null ? null : FileVersionInfo.GetVersionInfo(path).FileDescription };
            }
            catch { return frontNames = new string?[0]; }
        }

        // ---- settings, restart, quit ----
        public void OpenSettings(string? tab, Settings? before = null)
        {
            var fresh = settings == null;
            if (settings == null) { var s = settings = new Settings(this); s.Closed += (_, __) => { if (settings == s) settings = null; }; }
            settings.Show(tab, before);
            if (fresh && IsVisible && before == null) settings.Below(this);
            if (hostUp) host.Send(new { action = "settings" });
        }
        // The gear: an old hint or answer folds away first, so the panel stays one capsule above the settings window.
        void FromGear()
        {
            if (!Working && voice == null) { notice = null; reply.Visibility = Visibility.Collapsed; Render(); UpdateLayout(); }
            OpenSettings(null);
        }

        // ---- the theme: follow Windows (the default), light or dark, switched in place ----
        public string ThemeChoice => Theme.Normalize(prefs.Theme);
        public void SetTheme(string choice) { prefs.Theme = Theme.Normalize(choice); prefs.Save(); ApplyTheme(); }
        void ApplyTheme() { Look.Theme(Theme.IsDark(prefs.Theme, Look.AppsUseLightTheme()), settings); Render(); }

        // ---- the language: Windows' own (the default), Chinese or English, at once and with a task running on ----
        public string LanguageChoice => Lang.Normalize(prefs.Language);
        public void SetLanguage(string choice)
        {
            prefs.Language = choice; prefs.Save();
            Lang.Use(choice);
            host.Send(new { action = "lang", text = Lang.Now });
            foreach (var b in buttons) b.ToolTip = Lang.Of((string)b.Tag);
            pet?.Words();
            Render();
            // The settings window is built once in its words: another takes its place.
            if (settings is Settings before) { settings = null; OpenSettings("general", before); before.Close(); }
        }
        public void Send(object message) => host.Send(message);
        public bool SetHotkey(string gesture)
        {
            if (!hotkey.Register(gesture)) { hotkey.Register(prefs.Hotkey); return false; }
            prefs.Hotkey = gesture; prefs.Save(); Render();
            return true;
        }
        public string HotkeyText => prefs.Hotkey;
        public void SetAutostart(bool on) { Autostart.Set(on); prefs.StartAtSignIn = on; prefs.Save(); }
        // In the middle of leaving the trial, or the user's own address in use, the host may not have let go of it: it is told whom
        // to use instead, a maker with a key.
        public void RestartHost() => RestartHost(leaving == "trial" || leaving != null && leaving == Vendor ? Wanted ?? Maker.All.FirstOrDefault(m => m.Own && m.Stored)?.Id : null);
        // With the maker to run on once it is back, when a key was just saved for it.
        public void RestartHost(string? use) { overdue.Stop(); Wanted = use ?? Wanted; Down(); Say($"正在重启后台…"); host.Restart(); }
        // Out of the trial, its pass already deleted: the host gives the pass up with the relay and asks for a restart; the same for
        // the user's own address, with nothing to give up. A host that is away starts again without it.
        public void Leave(string whom)
        {
            CancelVoice();
            (leaving, Wanted) = (whom, null);
            if (!hostUp) { RestartHost(); return; }
            host.Send(whom == "trial" ? new { action = "leave" } : (object)new { action = "leave", text = whom });
            overdue.Start();
        }
        // The first start's address, picked and still to be filled in: what is typed of it so far, until it is kept or another
        // maker is picked.
        public (string url, string model)? Own;
        public bool Up => hostUp;
        public static readonly FormattableString Asking = $"正在试连，最多等两分钟…", Later = $"后台还在准备，好了就自动试连，不用守着。";
        // The user's own address, tried by the host the way a task will use it; one typed before the host is there waits for it.
        // Nothing comes of a try once a newer one is sent (null) or the host goes away (nothing in it). The key passes through the
        // private pipe alone, and is written nowhere.
        (string? id, System.Threading.Tasks.TaskCompletionSource<JObject?>? done, Action? ask) trying;
        public System.Threading.Tasks.Task<JObject?> Try(string url, string model, string key)
        {
            trying.done?.TrySetResult(null);
            var (id, done) = (Guid.NewGuid().ToString(), new System.Threading.Tasks.TaskCompletionSource<JObject?>());
            trying = (id, done, () => host.Send(new { action = "try", id, text = new JObject { ["url"] = url, ["model"] = model, ["key"] = key }.ToString(Newtonsoft.Json.Formatting.None) }));
            if (hostUp) AskTry();
            return done.Task;
        }
        public bool Queued => trying.ask != null;
        // One still waiting goes with the change of mind that ends it, its key too.
        public void Unqueue() { if (Queued) { trying.ask = null; trying.done?.TrySetResult(null); } }
        void AskTry() { var ask = trying.ask; trying.ask = null; ask?.Invoke(); }
        // The host's first answer can come before it has its keys, so a moment later.
        async System.Threading.Tasks.Task SayLeft()
        {
            await System.Threading.Tasks.Task.Delay(2000);
            if (Vendor == "trial") return;   // a new code came in meanwhile
            Say(ModelName == null ? $"已退出试用。选一家填好 Key，就能接着用。" : (FormattableString)$"已退出试用，现在用的是 {ModelName}。");
            Tell(notice!);
        }
        // To the settings window open now, which may not be the one that asked.
        public void Tell(FormattableString text) => settings?.Say(text);
        // Without a host: nothing it said still holds, and speech it was to recognise is dropped.
        void Down() { ClearBorrowHint(); Borrow(false); CancelVoice(); if (!Queued) trying.done?.TrySetResult(new JObject()); State = new JObject(); speech = hostUp = false; phase = "off"; settings?.Refresh(); }
        public void CancelPrepare() => host.Cancel();
        public void Quit()
        {
            pet?.Dispose();
            CancelVoice();
            host.Stop();
            hotkey.Dispose();
            tray?.Dispose();
            Application.Current.Shutdown();
        }
    }
}
