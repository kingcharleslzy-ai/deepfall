// Settings and the first-start guide in one window: shortcut and start at sign-in, the model and its key,
// the block list picked from DSH's own app catalog, the theme and pointer animations, and about/update/uninstall.
// Windows 11's own window (Mica, round corners, a title bar in the theme) with a side list of pages and cards, as on the Mac.
// The pieces at the end put their words into the language in use, so what they are given here is the Chinese.
using System;
using System.Diagnostics;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using Newtonsoft.Json.Linq;
using Ui = Wpf.Ui.Controls;

namespace Deepfall
{
    sealed class Settings : Ui.FluentWindow
    {
        readonly PanelWindow panel;
        readonly ListBox nav = new ListBox { Margin = new Thickness(12, 4, 8, 12), BorderThickness = new Thickness(0), Background = Brushes.Transparent, ItemContainerStyle = Pill(typeof(ListBoxItem), ListBoxItem.IsSelectedProperty, 8) };
        readonly ContentControl page = new ContentControl();
        readonly Ui.TextBox hotkey = new Ui.TextBox { IsReadOnly = true, Width = 180, ClearButtonEnabled = false, TextAlignment = TextAlignment.Center, Cursor = Cursors.Hand };
        readonly Ui.ToggleSwitch autostart = new Ui.ToggleSwitch(), animations = new Ui.ToggleSwitch();
        readonly TextBlock account = Note("");
        readonly Ui.InfoBar welcome = new Ui.InfoBar { Title = Lang.Of("欢迎使用 Deepfall"), Message = Lang.Of("先挑一家模型连上：填好 Key 点「验证并保存」，之后按唤醒快捷键呼出小窗，说话或打字都行。截图、指令和说话的录音会发给你连上的模型公司，其余都留在这台电脑上。"),
            IsOpen = true, IsClosable = false, Severity = Ui.InfoBarSeverity.Informational, Margin = new Thickness(0, 0, 0, 12) };
        readonly Ui.PasswordBox key = new Ui.PasswordBox { Margin = new Thickness(0, 12, 0, 12) };
        // The maker shown: the one picked here, else the one in use. Its words, links and key box are drawn when it changes.
        readonly (string choice, RadioButton button)[] makers = Segments("maker", Maker.All.GroupBy(m => m.Id).Select(g => (g.Key, g.First().Name)).ToArray()),
            sources = Segments("source", ("DEEPFALL_KIMI_API_KEY", "国内（kimi.com）"), ("DEEPFALL_KIMI_INTL_API_KEY", "海外（kimi.ai）")),
            levels = Segments("thinking", ("off", "关闭"), ("low", "低"), ("medium", "中"), ("high", "高"));
        readonly TextBlock inUse = Small(""), thinkingNote = Small(""), makerAbout = Small(""), hears = Note(""), tagline = new TextBlock { Opacity = 0.7, Margin = new Thickness(14, 0, 0, 0) };
        readonly StackPanel links = Row();
        readonly Border sourceTrack;
        readonly Ui.CardControl makerCard, thinkingCard;
        Maker? picked, drawn;
        // The invite code: its card on top of the first start's page, and the one in the key's place when the trial is picked.
        readonly Ui.Card invite, trialCard, keyCard, customCard;
        readonly TextBlock trialTitle = new TextBlock { FontSize = 14, TextWrapping = TextWrapping.Wrap }, trialStatus = Small("");
        readonly Ui.TextBox code, first;
        readonly Ui.Button trade, leave;
        // The user's own address: what is typed, and what of the stored one was last put in the boxes. A host from before it has no
        // word of it, and it is not offered; nor beside the first start's cards.
        readonly Ui.TextBox url = new Ui.TextBox { PlaceholderText = "https://api.example.com/v1" }, model = new Ui.TextBox { PlaceholderText = Lang.Of("照服务商写的填") };
        readonly Ui.PasswordBox secret = new Ui.PasswordBox();
        readonly Ui.Button remove;
        (string? url, string? model) filled;
        string? sent;
        bool customizable = Maker.Custom.Stored;
        // The check of a key or an invite code under way, and whose it is; one for all of these windows, as closing one or opening
        // another is no change of mind. Another maker picked, a skip, a deletion or a newer check ends it unsaved.
        static int asking;
        static Maker? checking;
        static int Check(Maker? m) { checking = m; return ++asking; }
        bool picking;   // a click that has just been taken as another maker's
        // The runtime's preparation (or a failure to start) as the status line has it, with cancel and retry.
        readonly TextBlock prep = Note(""), prepAbout = Small("");
        readonly Ui.CardControl prepCard, connection;
        readonly StackPanel blocked = new StackPanel(), found = new StackPanel();
        readonly Ui.TextBox search = new Ui.TextBox { PlaceholderText = Lang.Of("输入应用名，如 计算器、记事本"), Icon = Look.Icon(Ui.SymbolRegular.Search24), Height = 36, VerticalContentAlignment = VerticalAlignment.Center };
        readonly Ui.InfoBar note = new Ui.InfoBar { IsOpen = false, IsClosable = true, Severity = Ui.InfoBarSeverity.Informational, Margin = new Thickness(28, 0, 28, 16) };
        // The theme as three segments in one track: follow Windows, light, dark; the pet's and the panel's sizes the same way (#618).
        readonly (string choice, RadioButton button)[] themes = Segments("theme", (Theme.Follow, "跟随系统"), (Theme.Light, "浅色"), (Theme.Dark, "深色")),
            petSizes = Segments("pet", ("small", "小"), ("standard", "标准"), ("large", "大")), barSizes = Segments("bar", ("compact", "紧凑"), ("standard", "标准"), ("large", "宽大")),
            // Named the same whatever the language, so a wrong choice can always be undone.
            languages = Segments("language", (Lang.Follow, "跟随系统 / Follow system"), (Lang.Chinese, "中文"), (Lang.English, "English"));
        string? asked;
        // The look: which one, whether it moves, where its pictures come from; an import running keeps its staging folder.
        readonly ComboBox looks = new ComboBox { MinWidth = 200 };
        readonly Ui.ToggleSwitch motion = new Ui.ToggleSwitch();
        readonly TextBlock source = Small("");
        readonly Ui.Button drop;
        static bool importing;
        bool filling;
        // The office extension's card. An install runs on when this window closes, one per panel; the timer redraws it.
        readonly TextBlock officeNote = Note("");
        readonly Ui.Button officeAct;
        readonly System.Windows.Threading.DispatcherTimer officeTick = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        static System.Threading.CancellationTokenSource? officeStop;
        static FormattableString? officeLine;
        // The first start's optional office step on the account page: the same install as that card, or skip it.
        readonly TextBlock guideNote = Note("");
        readonly Ui.Button guideAct, guideSkip;
        readonly Ui.Card guide;

        public Settings(PanelWindow panel)
        {
            this.panel = panel;
            Title = Lang.Of("Deepfall 设置"); Width = 840; Height = 520; MinWidth = 720; MinHeight = 480;
            WindowStartupLocation = WindowStartupLocation.CenterScreen; ResizeMode = ResizeMode.CanMinimize;
            ExtendsContentIntoTitleBar = true; WindowBackdropType = Ui.WindowBackdropType.Mica; WindowCornerPreference = Ui.WindowCornerPreference.Round;
            FontFamily = Look.Font;
            TextOptions.SetTextFormattingMode(this, TextFormattingMode.Ideal);
            hotkey.PreviewKeyDown += (_, e) =>
            {
                var k = e.Key == Key.System ? e.SystemKey : e.Key;
                e.Handled = true;
                if (k is Key.LeftAlt or Key.RightAlt or Key.LeftCtrl or Key.RightCtrl or Key.LeftShift or Key.RightShift or Key.LWin or Key.RWin) return;
                var gesture = string.Join("+", new[] { (ModifierKeys.Control, "Ctrl"), (ModifierKeys.Alt, "Alt"), (ModifierKeys.Shift, "Shift"), (ModifierKeys.Windows, "Windows") }
                    .Where(m => Keyboard.Modifiers.HasFlag(m.Item1)).Select(m => m.Item2).Concat(new[] { k.ToString() }));
                Say(Hotkey.Valid(gesture) && panel.SetHotkey(gesture) ? $"唤醒快捷键改成了 {gesture}。" : (FormattableString)$"{gesture} 用不了（要带 Ctrl 或 Alt，且没被别的程序占用）。");
                hotkey.Text = panel.HotkeyText;
            };
            autostart.Click += (_, __) => panel.SetAutostart(autostart.IsChecked == true);
            autostart.IsEnabled = Autostart.Installed;   // the Run entry is the installed app's: a portable copy never writes it
            animations.Click += (_, __) => panel.Send(new { action = animations.IsChecked == true ? "animations-on" : "animations-off" });
            search.KeyDown += (_, e) => { if (e.Key == Key.Enter) Find(); };
            looks.SelectionChanged += (_, __) => { if (!filling && looks.SelectedItem is ComboBoxItem { Tag: string look } && look != panel.Appearance) panel.SetLook(look); };
            motion.Click += (_, __) => panel.Motion = motion.IsChecked == true;
            drop = Act("删除这个皮肤", DropSkin);
            officeAct = Act("一键安装", Office, true);
            officeTick.Tick += (_, __) => OfficeState();
            Closed += (_, __) => officeTick.Stop();
            var officeCard = Card(Ui.SymbolRegular.DocumentEdit24, "办公文档直编（Word / Excel / PPT）", "可选扩展：装好后，你点名的 Word、表格和演示文稿可以直接在文件里批量修改，一次改完更准。下载约 35 MB，占用约 110 MB，安装版和便携版共用，卸载 Deepfall 时保留，只在这里卸载", officeAct);
            ((StackPanel)officeCard.Header!).Children.Add(officeNote);
            guideAct = Act("顺手安装", Office, true);
            guideSkip = Act("暂不安装，立即开始", () => { guide!.Visibility = Visibility.Collapsed; Say($"以后随时可在「体验」页一键安装办公文档直编。"); });
            // The buttons a little apart from the line above them, with the note shown or not.
            var guideRow = Row(guideAct, guideSkip);
            guideRow.Margin = new Thickness(0, 8, 0, 0);
            guide = new Ui.Card { Margin = new Thickness(0, 0, 0, 4), Visibility = Visibility.Collapsed, Content = Stack(Header("可选：办公文档直编（Word / Excel / PPT）",
                "装上后可直接精准排版 Word、写带公式的 Excel、改 PPT。下载约 35 MB，占用约 110 MB，约需 30 秒，以后随时可在「体验」页装卸。等运行环境 1/3～3/3 准备好后点「顺手安装」，也可以跳过直接用"), guideNote, guideRow) };
            foreach (var (choice, button) in themes) button.Checked += (_, __) => { if (choice != panel.ThemeChoice) panel.SetTheme(choice); };
            foreach (var (choice, button) in petSizes) button.Checked += (_, __) => { if (choice != panel.PetSize) panel.PetSize = choice; };
            foreach (var (choice, button) in barSizes) button.Checked += (_, __) => { if (choice != panel.BarSize) panel.BarSize = choice; };
            // After the click is over: this window goes, another in the new language takes its place.
            foreach (var (choice, button) in languages) button.Checked += (_, __) => { if (choice != panel.LanguageChoice) Dispatcher.BeginInvoke(new Action(() => panel.SetLanguage(choice))); };

            Page("general", "常规", Ui.SymbolRegular.Settings24,
                Card(Ui.SymbolRegular.Keyboard24, "唤醒快捷键", "点一下右边的框，再按新组合，要带 Ctrl 或 Alt", hotkey),
                Card(Ui.SymbolRegular.Power24, "登录 Windows 时自动启动", Autostart.Installed ? "开机后 Deepfall 在托盘待命，按快捷键就能叫出小窗" : "便携版不写入开机启动项，要开机自启请用安装版", autostart),
                Card(Ui.SymbolRegular.LocalLanguage24, "语言 / Language", null, Track(languages)));
            foreach (var (choice, button) in makers) button.Checked += (_, __) => { if (choice != drawn?.Id || Unread) { Pick(Maker.Of(choice)!); picking = true; Dispatcher.BeginInvoke(new Action(() => picking = false)); } };
            foreach (var (_, button) in makers)
            {
                // Every click is a choice, one on the maker shown too: what the host last said may be from before the last click.
                button.Click += (_, __) => { if (!picking) Pick(drawn!); };
            }
            foreach (var (choice, button) in sources) button.Checked += (_, __) => { if (choice != drawn?.Env) Pick(Maker.All.First(m => m.Env == choice)); };
            // A key half typed keeps its maker on screen whatever the host says meanwhile.
            key.PasswordChanged += (_, __) => { if (key.Password.Length > 0) picked = drawn; };
            makerCard = Card(Ui.SymbolRegular.BrainCircuit24, "用哪家的模型", null, Track(makers));
            ((StackPanel)makerCard.Header!).Children.Add(inUse);
            foreach (var (choice, button) in levels) button.Checked += (_, __) => { if (choice != (string?)panel.State["thinking"]) panel.Think(choice); };
            thinkingCard = Card(Ui.SymbolRegular.Lightbulb24, "思考等级", null, Track(levels));
            ((StackPanel)thinkingCard.Header!).Children.Add(thinkingNote);
            sourceTrack = Track(sources);
            (sourceTrack.HorizontalAlignment, sourceTrack.Margin) = (HorizontalAlignment.Left, new Thickness(0, 12, 0, 0));
            keyCard = new Ui.Card { Margin = new Thickness(0, 0, 0, 4), Content = Stack(
                Header("API Key", null), makerAbout, Small("只存进 Windows 凭据管理器，不写文件"), sourceTrack, key,
                Row(Act("验证并保存", async () => await SaveKey(), true), Act("删除密钥", DropKey), links)) };
            (invite, first, _) = Invite(Header("有邀请码吗？", "有就填在这儿，直接用 GPT 6.2 Sol，不用自己申请 Key。"),
                Act("没有，用自己的 Key", () => { Check(null); Say($""); first!.Text = ""; invite!.Visibility = Visibility.Collapsed; welcome.Visibility = Visibility.Visible; }));
            leave = Act("退出试用", Leave);
            remove = Act("删除这个接口", Remove);
            var tryRow = Row(Act("试连并保存", Try, true), remove);
            tryRow.Margin = new Thickness(0, 12, 0, 0);
            customCard = new Ui.Card { Margin = new Thickness(0, 0, 0, 4), Content = Stack(Header("兼容 OpenAI 的接口", Maker.Custom.About),
                Small("型号要能看图、会调工具。试连会真发几个很小的请求。通了才存进 Windows 凭据管理器，然后自动重启后台，当前对话会结束。"),
                Field("接口地址", url), Field("型号名", model), Field("API Key", secret), tryRow) };
            // As with a key: half typed, it keeps its card on screen.
            // Typing on ends a try of what was there before; a key once tried goes with its address.
            void Typed() { picked = drawn; if (checking == Maker.Custom) { Check(null); Say($""); } }
            url.TextChanged += (_, __) => { if (!filling) { Typed(); if (sent != null && sent != url.Text.Trim()) (secret.Password, sent) = ("", null); } Hint(); };
            model.TextChanged += (_, __) => { if (!filling) Typed(); };
            secret.PasswordChanged += (_, __) => { if (secret.Password.Length > 0) Typed(); };
            foreach (var box in new Control[] { url, model, secret }) box.KeyDown += (_, e) => { if (e.Key == Key.Enter) _ = Try(); };
            (trialCard, code, trade) = Invite(Stack(trialTitle, trialStatus), leave);
            code.TextChanged += (_, __) => { if (code.Text.Length > 0) picked = drawn; };
            prepCard = Card(Ui.SymbolRegular.ArrowDownload24, "运行环境与后台", null,
                Row(Act("取消", panel.CancelPrepare), Act("重试", panel.RestartHost)));
            ((StackPanel)prepCard.Header!).Children.Add(prepAbout);
            ((StackPanel)prepCard.Header!).Children.Add(prep);
            connection = Card(Ui.SymbolRegular.PlugConnected24, "连接状态", null, account);
            Page("account", "模型", Ui.SymbolRegular.BrainCircuit24, invite, welcome, prepCard, makerCard, thinkingCard, keyCard, trialCard, customCard, connection, guide);
            var find = Act("查找", Find, true);
            find.Height = 36;
            find.Margin = new Thickness(8, 0, 0, 0);
            var searchRow = new DockPanel { Margin = new Thickness(0, 4, 0, 8) };
            DockPanel.SetDock(find, Dock.Right);
            searchRow.Children.Add(find);
            searchRow.Children.Add(search);
            Page("blocklist", "禁止名单", Ui.SymbolRegular.HandLeft24,
                Subtitle("名单里的应用 Deepfall 一律不碰"), new Ui.Card { Content = blocked, Padding = new Thickness(16, 8, 16, 8) },
                Subtitle("添加应用"), Note("从电脑上的应用里挑，名字与 Windows 显示的一致。"), searchRow, found);
            var voiceCard = Card(Ui.SymbolRegular.Mic24, "语音", "点麦克风或按唤醒快捷键开始连续听，停顿约 1.5 秒自动发送；没有麦克风时直接打字", null);
            ((StackPanel)voiceCard.Header!).Children.Add(hears);
            Page("experience", "体验", Ui.SymbolRegular.Sparkle24,
                Card(Ui.SymbolRegular.Emoji24, "桌面形象", "蓝铃住在桌面右下角，点它打字、拖它挪地方，拖到左右或上边会躲起来探头；右键是菜单。输入条和回复贴着它弹出", looks),
                Card(Ui.SymbolRegular.ResizeLarge24, "桌宠大小", "立刻生效；极简胶囊下换回蓝铃或皮肤后按这个大小显示", Track(petSizes)),
                Card(Ui.SymbolRegular.TextFontSize24, "悬浮条大小", "输入条和回复整体放大或收紧，立刻生效", Track(barSizes)),
                Card(Ui.SymbolRegular.Play24, "动起来", "关掉只留静止的一帧；锁屏、睡眠、全屏和 Windows 关掉动画效果时也会自动停下", motion),
                new Ui.CardControl { Icon = Look.Icon(Ui.SymbolRegular.FolderAdd24, 20), Header = Stack(new TextBlock { Text = Lang.Of("皮肤"), FontSize = 14 }, source), Content = Row(drop, Act("导入皮肤文件夹…", ImportSkin)),
                    Margin = new Thickness(0, 0, 0, 4), Padding = new Thickness(16, 14, 16, 14) },
                Card(Ui.SymbolRegular.DarkTheme24, "外观主题", "跟随系统时随 Windows 自动切换", Track(themes)),
                Card(Ui.SymbolRegular.CursorClick24, "操作时显示窗口边框和光标动画", "操作软件时窗口边缘亮起边框、光标飞到要点的地方；关掉后只静态标出位置", animations),
                voiceCard, officeCard);
            var about = new Ui.Card { Margin = new Thickness(0, 0, 0, 4), Content = Row(Look.Whale(28), Stack(
                new TextBlock { Text = "Deepfall " + Updates.Version + " for Windows", FontSize = 16, FontWeight = FontWeights.SemiBold, Margin = new Thickness(14, 0, 0, 2) },
                tagline)) };
            Page("about", "关于", Ui.SymbolRegular.Info24, about,
                Card(Ui.SymbolRegular.ArrowSync24, "检查更新", null, Act("检查更新", async () => { Say($"正在检查…"); try { Say(await Updates.Check()); } catch (Exception e) { Say($"没检查成：{e.Message}"); } })),
                Card(Ui.SymbolRegular.Folder24, "数据文件夹", "设置、禁止名单和小本子都在这里", Act("打开", () => Open(Paths.Data))),
                Card(Ui.SymbolRegular.Delete24, "卸载", "卸载只删程序，你的设置、禁止名单、小本子和导入的皮肤留在数据文件夹里，运行环境（约 600 MB，便携版也共用）留在它旁边的 Runtime 文件夹里；要彻底清除，卸载后删掉这两个文件夹", Act("卸载…", () => Open("ms-settings:appsfeatures"))));

            nav.SelectionChanged += (_, __) => { if (nav.SelectedItem is ListBoxItem { Tag: UIElement p }) { page.Content = p; key.Password = secret.Password = ""; Say($""); } };
            var side = new DockPanel();
            var brand = Row(Look.Whale(18), new TextBlock { Text = "Deepfall", FontSize = 15, FontWeight = FontWeights.SemiBold, Margin = new Thickness(10, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center });
            brand.Margin = new Thickness(26, 6, 0, 14);
            DockPanel.SetDock(brand, Dock.Top);
            side.Children.Add(brand);
            side.Children.Add(nav);
            var right = new DockPanel();
            DockPanel.SetDock(note, Dock.Bottom);
            right.Children.Add(note);
            right.Children.Add(new ScrollViewer { Content = page, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new Thickness(28, 0, 28, 20) });
            var body = new Grid();
            body.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(232) });
            body.ColumnDefinitions.Add(new ColumnDefinition());
            Grid.SetColumn(right, 1);
            body.Children.Add(side);
            body.Children.Add(right);
            var title = new Ui.TitleBar { Title = Title, ShowMaximize = false, CanMaximize = false };
            var root = new DockPanel();
            DockPanel.SetDock(title, Dock.Top);
            root.Children.Add(title);
            root.Children.Add(body);
            Content = root;
        }

        // `before` is the window this one replaces in another language: it opens exactly there, with the first start's guide as it was.
        public void Show(string? tab, Settings? before = null)
        {
            welcome.Visibility = tab == "account" && !Maker.All.Any(m => m.Stored) ? Visibility.Visible : Visibility.Collapsed;
            if (welcome.Visibility == Visibility.Visible) guide.Visibility = Visibility.Visible;
            // The invite code is asked for first; the way with a key follows once it is skipped.
            invite.Visibility = welcome.Visibility == Visibility.Visible && Maker.Offered ? Visibility.Visible : Visibility.Collapsed;
            if (invite.Visibility == Visibility.Visible) welcome.Visibility = Visibility.Collapsed;
            if (before != null)
            {
                (invite.Visibility, welcome.Visibility, guide.Visibility, WindowStartupLocation) = (before.invite.Visibility, before.welcome.Visibility, before.guide.Visibility, WindowStartupLocation.Manual);
                if (Native.GetWindowRect(new WindowInteropHelper(before).Handle, out var at))
                    Native.SetWindowPos(new WindowInteropHelper(this).EnsureHandle(), IntPtr.Zero, at.Left, at.Top, 0, 0, 0x0001 | 0x0004 | 0x0010);
            }
            if (tab != null || nav.SelectedItem == null) nav.SelectedItem = nav.Items.Cast<ListBoxItem>().First(t => (string)((FrameworkElement)t.Tag).Tag == (tab ?? "general"));
            picked = null;
            Refresh();
            Show();
            if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
            Activate();
        }

        public void Prep() { prep.Text = Lang.T(panel.Prep); prepCard.Visibility = panel.Prep == null ? Visibility.Collapsed : Visibility.Visible; OfficeState(); }

        public void Refresh()
        {
            Prep();
            hotkey.Text = panel.HotkeyText;
            autostart.IsChecked = Autostart.Installed && Autostart.On;
            animations.IsChecked = panel.Animations;
            foreach (var (choice, button) in themes) button.IsChecked = choice == panel.ThemeChoice;
            foreach (var (choice, button) in petSizes) button.IsChecked = choice == panel.PetSize;
            foreach (var (choice, button) in barSizes) button.IsChecked = choice == panel.BarSize;
            foreach (var (choice, button) in languages) button.IsChecked = choice == panel.LanguageChoice;
            Model();
            filling = true;
            looks.Items.Clear();
            foreach (var (tag, label) in new[] { ("bluebell", Lang.Of("蓝铃（默认）")), ("capsule", Lang.Of("极简胶囊")) }.Concat(Shelf.List(importing: importing).Select(s => ("skin:" + s[0], s[1]))))
                looks.Items.Add(new ComboBoxItem { Content = label, Tag = tag });
            looks.SelectedItem = looks.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == panel.Appearance) ?? looks.Items[1];
            filling = false;
            motion.IsChecked = panel.Motion;
            var m = Shelf.Folder(panel.Appearance) is string dir ? Skin.Manifest(dir) : null;
            source.Text = Lang.T(m == null ? $"极简胶囊不读任何图片。可导入含 skin.json、社区 pet.json 或一张 PNG 的文件夹，只读图片，不运行任何东西"
                : (FormattableString)$"来源：{(string?)m["author"] ?? Lang.Of("未提供")}　许可：{Lang.Of((string?)m["license"] ?? "未提供")}");
            drop.Visibility = panel.Appearance.StartsWith("skin:") ? Visibility.Visible : Visibility.Collapsed;
            OfficeState();
            Apps(blocked, panel.Blocked, "移出", a => panel.Send(new { action = "unblock", text = a.ToString() }), "名单是空的：除了 Deepfall 自己，所有应用都可以操作。");
            Rows();
        }

        // The model page and the lines elsewhere that name the maker in use.
        void Model()
        {
            var m = panel.OneMaker ? Maker.All[0] : picked ?? Maker.Of(panel.Vendor ?? panel.Wanted) ?? (panel.Trial != null ? Maker.Trial : Maker.All.FirstOrDefault(x => x.Stored && (x.Own || panel.State.Count == 0))) ?? Maker.All[0];
            var unread = Unread;
            if (m != drawn)
            {
                // A key typed for one maker never goes to another, nor does a code stay behind.
                drawn = m;
                key.Password = code.Text = first.Text = secret.Password = "";
                Say($"");
                key.PlaceholderText = Lang.T($"粘贴 {m.Name} 的 Key（Ctrl+V）");
                makerAbout.Text = Lang.Of(m.About);
                links.Children.Clear();
                foreach (var (text, url) in m.Links) links.Children.Add(new Ui.HyperlinkButton { Content = Lang.Of(text), NavigateUri = url });
            }
            // The trial has no key to paste: a code goes there, and what is left of it.
            bool trial = m == Maker.Trial, custom = m == Maker.Custom;
            var note = panel.Trial?["note"] != null;
            (keyCard.Visibility, trialCard.Visibility) = (trial || custom || unread ? Visibility.Collapsed : Visibility.Visible, trial ? Visibility.Visible : Visibility.Collapsed);
            customCard.Visibility = custom && !unread ? Visibility.Visible : Visibility.Collapsed;
            remove.Visibility = Maker.Custom.Stored ? Visibility.Visible : Visibility.Collapsed;
            // The boxes follow what is stored, never over what is being typed.
            var kept = Maker.Kept();
            if (filled != (kept?.url, kept?.model)) { filled = (kept?.url, kept?.model); filling = true; (url.Text, model.Text) = (filled.url ?? "", filled.model ?? ""); filling = false; }
            Hint();
            trialTitle.Text = Lang.Of(m.Stored ? "试用" : m.About);
            trialStatus.Text = Lang.T(Trial.Status(panel.Trial));
            trialStatus.Visibility = trialStatus.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
            code.PlaceholderText = Lang.Of(m.Stored ? "换一个新码" : "邀请码");
            (trade.Content, trade.Appearance) = (Lang.Of(m.Stored ? "保存" : "开始试用"), m.Stored ? Ui.ControlAppearance.Secondary : Ui.ControlAppearance.Primary);
            leave.Visibility = m.Stored ? Visibility.Visible : Visibility.Collapsed;
            if (trial || m.Stored) invite.Visibility = welcome.Visibility = Visibility.Collapsed;   // the one asks for the same code, the other tells of a key and of nobody in between; neither is news once there is a key
            prepAbout.Text = Lang.Of(trial && m.Stored ? "第一次打开要联网下载约 173 MB（运行环境和 DeepSeek 官方后台引擎），装好后长期复用"
                : "第一次打开要联网下载约 173 MB（运行环境和 DeepSeek 官方后台引擎），装好后长期复用；下载时可以先填 Key");
            makerCard.Visibility = panel.OneMaker ? Visibility.Collapsed : Visibility.Visible;
            sourceTrack.Visibility = m.Id == "kimi" ? Visibility.Visible : Visibility.Collapsed;
            // More of them in the same room, so each a little narrower.
            if (panel.State.Count > 0) customizable = panel.State.ContainsKey("custom");
            var offered = customizable && invite.Visibility != Visibility.Visible && welcome.Visibility != Visibility.Visible;
            var shown = makers.Length - (offered ? 0 : 1);
            foreach (var (choice, button) in makers)
            {
                button.Visibility = offered || choice != "custom" ? Visibility.Visible : Visibility.Collapsed;
                (button.MinWidth, button.Padding) = shown < 5 ? (76, new Thickness(14, 5, 14, 5)) : shown == 5 ? (56, new Thickness(10, 5, 10, 5)) : (48, new Thickness(8, 5, 8, 5));
                button.IsChecked = !unread && choice == m.Id;
            }
            foreach (var (choice, button) in sources) button.IsChecked = choice == m.Env;
            // Kimi's other membership, when only that one has a key.
            var other = m.Stored ? null : Maker.All.FirstOrDefault(x => x.Id == m.Id && x.Stored);
            inUse.Text = unread ? Lang.Of("没读出你上次选的是哪家，点一下要用的那家。") : panel.Vendor == m.Id ? Lang.T(other != null ? $"现在用的是{other.Place}那把。填好{m.Place}的 Key 就换过去。" : (FormattableString)$"正在用 {panel.ModelName}") : Lang.Of(trial ? m.Stored && !note ? "试用开好了" : "填好邀请码就能用" : custom && !m.Stored ? "填好下面三样，试通了就能用" : Ready(m) ? "Key 已存好" : "填好 Key 就能用");
            // The levels are those of the model in use, so they show beside that maker only; an older host names none.
            var has = (panel.State["levels"] as JArray)?.Select(l => (string?)l).ToArray() ?? new string?[0];
            thinkingCard.Visibility = has.Length > 0 && panel.Vendor == m.Id ? Visibility.Visible : Visibility.Collapsed;
            foreach (var (choice, button) in levels) (button.Visibility, button.IsChecked) = (has.Contains(choice) ? Visibility.Visible : Visibility.Collapsed, choice == (string?)panel.State["thinking"]);
            thinkingNote.Text = Lang.Of(has.Contains("off") ? "默认关闭，做简单小事更快；复杂任务调高更容易做完。切换会开启新对话。" : "默认是低，这家的模型关不掉思考。切换会开启新对话。");
            var now = Maker.Of(panel.Vendor);
            connection.Visibility = note ? Visibility.Collapsed : Visibility.Visible;   // the trial's own card says why already
            account.Text = now == null ? Lang.Of(unread ? "还没连上模型。" : trial && m.Stored ? "试用开好了，后台起来就能用。" : Maker.All.Any(x => x.Stored && (x.Own || x == Maker.Custom && panel.State.Count == 0)) ? "Key 已存好，后台起来就能用。" : "还没连上模型。")
                : !now.Own ? Lang.T($"已连接：{Lang.Of(now.Name)}，{panel.ModelName}") : Lang.T($"已连接：{now.Name}，{(now.Stored ? Lang.Of("专用 API Key（存在 Windows 凭据管理器）") : (string?)panel.State["provider"] ?? Lang.Of("本机登录"))}");
            hears.Text = Lang.T(panel.Hears != null ? $"说话由 {Maker.Of(panel.Hears == "trial" ? "openai" : panel.Hears)?.Name} 识别。" : panel.Deaf ? panel.NoSpeech : null);
            hears.Visibility = hears.Text.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
            tagline.Text = Lang.T(panel.ModelName is string name ? $"用 {name} 操作你眼前的电脑" : (FormattableString)$"操作你眼前的电脑");
        }
        // The host could not read which was picked: none is shown as picked until one is.
        bool Unread => picked == null && panel.Vendor == "";
        // Its key is there, or DeepSeek's own sign-in, which only the host knows.
        bool Ready(Maker m) => m.Stored || m == Maker.All[0] && (bool?)panel.Model(m.Id)?["ready"] == true;
        // A maker with a key is used from the click on; one without shows where its key goes.
        void Pick(Maker m)
        {
            picked = m;
            if (checking != null && checking != m) { Check(null); Say($""); }
            if (Ready(m)) panel.Use(m.Id);
            if (m.Id == panel.Vendor && m.Stored) picked = null;   // the page follows the host again
            Model();
        }
        static readonly FormattableString NotSaved = $"没存上，再试一次。";   // Credential Manager refused; what was in use stays
        // A place for an invite code, with what goes through the relay said beside it. Enter counts as the button.
        (Ui.Card card, Ui.TextBox code, Ui.Button start) Invite(UIElement head, Ui.Button other)
        {
            var code = new Ui.TextBox { PlaceholderText = Lang.Of("邀请码"), IsUndoEnabled = false, Margin = new Thickness(0, 12, 0, 12) };
            Ui.Button? start = null;
            start = Act("开始试用", async () => { start!.IsEnabled = false; try { await Redeem(code); } finally { start.IsEnabled = true; } }, true);
            code.KeyDown += (_, e) => { if (e.Key == Key.Enter && start.IsEnabled) start.RaiseEvent(new RoutedEventArgs(ButtonBase.ClickEvent)); };
            var told = Small("试用时，截图、指令和录音会先经过 Deepfall 的中转服务器，再发给 OpenAI。中转只记用量，不留内容。");
            told.Margin = new Thickness(0, 12, 0, 0);
            return (new Ui.Card { Margin = new Thickness(0, 0, 0, 4), Content = Stack(head, code,
                Row(start, other, new Ui.HyperlinkButton { Content = Lang.Of("了解详情"), NavigateUri = Maker.Relay + "/privacy" }), told) }, code, start);
        }
        // The code is traded for a pass, stored where a key would be, and the host starts again on the trial.
        async Task Redeem(Ui.TextBox box)
        {
            var value = box.Text.Trim();
            if (value.Length == 0) { Check(null); Say($"先填邀请码。"); return; }
            Say($"正在核对邀请码…");
            var mine = Check(Maker.Trial);
            var (pass, said) = await Trial.Redeem(value);
            if (mine != asking) return;
            checking = null;
            if (pass != null && !Native.SaveSecret(Maker.Trial.Target, pass)) said = NotSaved;
            else if (pass != null)
            {
                box.Text = "";
                picked = Maker.Trial;
                panel.RestartHost("trial");
            }
            panel.Tell(said);
        }
        void Leave()
        {
            Check(null);
            if (!Native.DeleteSecret(Maker.Trial.Target)) { Say($"没删掉，过一会儿再试。"); return; }
            picked = null;
            panel.Leave("trial");
            Say($"正在退出试用…");
        }
        // The host sends a few real requests to the address before it is kept. A key left empty is the stored one while the address
        // is the stored one, and no key otherwise: a key never goes to another address.
        async Task Try()
        {
            var (at, name, value) = (url.Text.Trim(), model.Text.Trim(), secret.Password.Trim());
            var mine = Check(null);
            if (at.Length == 0 || name.Length == 0) { Say($"先填接口地址和型号名。"); return; }
            if (value.Length == 0 && Maker.Kept() is { } kept && kept.url == at && kept.key != "none") value = kept.key;
            (checking, sent) = (Maker.Custom, at);
            Say($"正在试连，最多等两分钟…");
            var said = await panel.Try(at, name, value);
            if (mine != asking) return;
            checking = null;
            if (!((string?)said?["route"] is string route)) { panel.Tell($"{(string?)said?["error"] ?? Lang.Of("没试成，再试一次。")}"); return; }
            if (!Native.SaveSecret(Maker.Custom.Target, route + " " + (value.Length > 0 ? value : "none"))) { panel.Tell(NotSaved); return; }
            secret.Password = "";
            panel.RestartHost("custom");
            panel.Tell($"试通了，已保存，后台正在重启。");
        }
        void Hint() => secret.PlaceholderText = Lang.Of(filled.url != null && url.Text.Trim() == filled.url ? "已存，不换就留空" : "换地址要重填；自己电脑上的可以不填");
        void Remove()
        {
            Check(null);
            if (!Native.DeleteSecret(Maker.Custom.Target)) { Say($"没删掉，过一会儿再试。"); return; }
            secret.Password = "";
            picked = Maker.Custom;
            panel.Leave("custom");
            Say($"已删除。");
        }
        void DropKey()
        {
            picked = drawn;
            Check(null);
            if (!drawn!.Stored) { Say($"这里还没存 Key。"); return; }
            if (!Native.DeleteSecret(drawn.Target)) { Say($"没删掉，过一会儿再试。"); return; }
            Say($"密钥已删除。");
            panel.RestartHost();
        }

        // Opened from the panel: below it when they would overlap, so the title bar stays in reach, and never off the screen.
        public void Below(Window above)
        {
            var me = new WindowInteropHelper(this).Handle;
            if (!Native.GetWindowRect(new WindowInteropHelper(above).Handle, out var p) || !Native.GetWindowRect(me, out var s)) return;
            // The panel's card sits 18 px (at 100 %) inside its transparent window; the gap below it is half that.
            var edge = (int)(18 * VisualTreeHelper.GetDpi(above).DpiScaleY);
            var top = p.Bottom - edge / 2;
            if (s.Top >= top || s.Right <= p.Left + edge || s.Left >= p.Right - edge) return;
            var area = Native.WorkAreaUnderPointer();
            Native.SetWindowPos(me, IntPtr.Zero, s.Left, Math.Max(area.Top, Math.Min(top, area.Bottom - (s.Bottom - s.Top))), 0, 0, 0x0001 | 0x0004 | 0x0010);
        }

        void Find() { asked = Guid.NewGuid().ToString(); shown = null; found.Children.Clear(); Say($"正在找…"); panel.Send(new { action = "find", text = search.Text, id = asked }); }
        public void Found(JArray items)
        {
            shown = items;
            Rows();
            Say(items.Count == 0 ? $"没找到，换个名字试试。" : items.OfType<JObject>().All(OnList) ? $"找到 {items.Count} 个，都已在禁止名单里。" : (FormattableString)$"找到 {items.Count} 个，点「加入」放进禁止名单。");
        }
        // The last search's rows, drawn again whenever the list changes: an app taken off it can be added again.
        JArray? shown;
        bool OnList(JObject a) => (string?)a["id"] is string id && panel.Blocked.OfType<JObject>().Any(b => (string?)b["id"] == id);
        void Rows()
        {
            if (shown != null) Apps(found, shown, "加入", a => panel.Send(new { action = "block", text = a.ToString() }), null, OnList, a => Say($"已把「{(string?)a["name"]}」加入禁止名单。"));
        }

        // One row per app: its name, its path or id on hover, and one action at the right; a found app already on
        // the list, or just added, shows a greyed 「已加入」.
        static void Apps(Panel list, JArray apps, string verb, Action<JObject> act, string? empty, Func<JObject, bool>? added = null, Action<JObject>? done = null)
        {
            list.Children.Clear();
            foreach (var a in apps.OfType<JObject>())
            {
                var row = new DockPanel { Margin = new Thickness(0, 4, 0, 4), ToolTip = (string?)a["id"] };
                Ui.Button? button = null;
                void Added() { button!.Content = Lang.Of("已加入"); button.IsEnabled = false; }
                button = Act(verb, () => { act(a); if (added != null) Added(); done?.Invoke(a); });
                if (added?.Invoke(a) == true) Added();
                DockPanel.SetDock(button, Dock.Right);
                row.Children.Add(button);
                row.Children.Add(new TextBlock { Text = (string?)a["name"], FontSize = 14, VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis });
                list.Children.Add(list is StackPanel { Parent: Ui.Card } ? row : new Ui.Card { Content = row, Padding = new Thickness(16, 6, 12, 6), Margin = new Thickness(0, 0, 0, 4) });
            }
            if (apps.Count == 0 && empty != null) list.Children.Add(Note(empty));
        }

        // Windows' own folder picker; the folder is only read, then converted and checked in a staging folder beside the skins.
        async Task ImportSkin()
        {
            if (importing) return;
            var folder = Native.PickFolder(new WindowInteropHelper(this).Handle, Lang.Of("选一个皮肤文件夹：含 skin.json、社区 pet.json，或只有一张 PNG"));
            if (folder == null) return;
            importing = true;
            Say($"正在导入…");
            try { var id = await Task.Run(() => Shelf.Install(folder, Mascot.CutClassic)); importing = false; panel.SetLook("skin:" + id); Say($"已导入。"); }
            catch (Exception e) { Say($"没导入：{(e is Refusal why ? why.Why : (FormattableString)$"这个文件夹读不了")}"); }
            finally { importing = false; }
        }
        // The skin in use: the capsule first, then its copy goes; the folder picked at import is never touched.
        void DropSkin()
        {
            if (!(Shelf.Folder(panel.Appearance) is string dir) || !panel.Appearance.StartsWith("skin:")) return;
            panel.SetLook("capsule");
            try { System.IO.Directory.Delete(dir, true); Say($"已删除。"); } catch (Exception e) when (e is System.IO.IOException || e is UnauthorizedAccessException) { Say($"没删掉，过一会儿再试。"); }
            Refresh();
        }

        // Install, cancel or remove; either way the host restarts to take the extension up or drop it. Not while the engine
        // is still being prepared: the plugin carries the list of packages, and the two would download at once.
        static string OfficePython => System.IO.Path.Combine(Runtime.Office, "python.exe");
        async Task Office()
        {
            if (officeStop != null) { officeStop.Cancel(); return; }
            if (System.IO.File.Exists(OfficePython))
            {
                panel.RestartHost();   // its commands, which may hold the files, end with it
                officeLine = Runtime.RemoveOffice() ? null : (FormattableString)$"有文件还在用，没卸载掉，稍后再点一次。";
                OfficeState();
                return;
            }
            var list = System.IO.Path.Combine(Paths.Home, "profiles", "deepfall", "node_modules", Modules.Plugin, "src", "office.txt");
            if (panel.Prep != null || !System.IO.File.Exists(list)) { Say($"后台还在准备运行环境，等它准备好再装办公扩展。"); return; }
            var stop = officeStop = new System.Threading.CancellationTokenSource();
            officeLine = $"安装中：选下载来源…";
            OfficeState();
            try { await Task.Run(() => Runtime.InstallOffice(list, t => officeLine = t, stop.Token)); officeLine = null; Say($"办公文档直编装好了，后台正在重启生效。"); panel.RestartHost(); }
            catch (Exception e) { officeLine = stop.IsCancellationRequested ? $"已取消。" : (FormattableString)$"没装好：{Refusal.Of(e)}。日志：{Paths.Log}"; }
            finally { officeStop = null; stop.Dispose(); OfficeState(); }
        }
        void OfficeState()
        {
            var installed = System.IO.File.Exists(OfficePython);
            officeNote.Text = Lang.T(officeStop != null || officeLine != null ? officeLine : installed ? $"已安装，约 {Runtime.Size(Runtime.Office) / 1e6:0} MB" : (FormattableString)$"未安装");
            officeAct.Content = Lang.Of(officeStop != null ? "取消" : installed ? "卸载" : "一键安装");
            officeAct.Appearance = officeStop == null && !installed ? Ui.ControlAppearance.Primary : Ui.ControlAppearance.Secondary;
            if (officeStop == null) officeTick.Stop(); else officeTick.Start();
            guideNote.Text = officeStop != null || officeLine != null ? Lang.T(officeLine) : Lang.Of(installed ? "已就绪，不用再装" : panel.Prep != null ? "运行环境还在准备，好了就能点装" : "");
            guideNote.Visibility = guideNote.Text.Length == 0 ? Visibility.Collapsed : Visibility.Visible;
            guideAct.Content = Lang.Of(officeStop != null ? "取消" : "顺手安装");
            guideAct.IsEnabled = officeStop != null || panel.Prep == null;
            guideAct.Visibility = installed && officeStop == null ? Visibility.Collapsed : Visibility.Visible;
            guideSkip.Visibility = officeStop == null && !installed ? Visibility.Visible : Visibility.Collapsed;
        }

        // A free model-list call checks the key before it is stored, as the Mac does. The answer's body is read only for the
        // makers' own words on a bad key and on a region they do not serve; neither it nor the key is shown or kept.
        async Task SaveKey()
        {
            var m = drawn!;
            var mine = Check(null);
            var value = key.Password.Trim();
            if (value.Length == 0) { Say($"先填 API Key。"); return; }
            if (value.Any(c => c <= ' ' || c > '~')) { Say(m.Unknown); return; }   // no key has these, and a request header cannot carry them
            Say($"正在向 {m.Company} 免费验证…");
            checking = m;
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
            http.DefaultRequestHeaders.TryAddWithoutValidation(m.Header, m.Header == "Authorization" ? "Bearer " + value : value);
            int code;
            string body;
            try { using var answer = await http.GetAsync(m.Check); code = (int)answer.StatusCode; body = await answer.Content.ReadAsStringAsync(); }
            catch { if (mine == asking) { checking = null; panel.Tell($"连不上 {m.Company}，检查一下网络再试。"); } return; }
            if (mine != asking) return;
            checking = null;
            if (m.Refusal(code, body) is FormattableString why) { panel.Tell(why); return; }
            if (!Native.SaveSecret(m.Target, value)) { panel.Tell(NotSaved); return; }
            foreach (var other in Maker.All) if (other.Id == m.Id && other != m) Native.DeleteSecret(other.Target);
            key.Password = "";
            panel.RestartHost(m.Id);
            panel.Tell($"验证通过，已保存，后台正在用新密钥重启。");
        }

        public void Say(FormattableString text) { note.Message = Lang.T(text); note.IsOpen = note.Message.Length > 0; }
        static void Open(string target) { try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); } catch { } }

        // ---- the pieces: pages in the side list, cards, rows and buttons ----
        void Page(string tag, string header, Ui.SymbolRegular symbol, params UIElement[] items)
        {
            header = Lang.Of(header);
            var p = Stack(new TextBlock { Text = header, FontSize = 26, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 4, 0, 18) });
            p.Tag = tag;
            foreach (var i in items) p.Children.Add(i);
            var icon = Look.Icon(symbol, 18);
            icon.Margin = new Thickness(0, 0, 12, 0);
            nav.Items.Add(new ListBoxItem { Tag = p, Margin = new Thickness(0, 1, 0, 1),
                Content = Row(icon, new TextBlock { Text = header, FontSize = 14, VerticalAlignment = VerticalAlignment.Center }) });
        }
        // The side list's rows and the theme's segments as on the Mac: Deepfall blue with white text when chosen, the theme's
        // faint fill on hover, the theme's text colour otherwise.
        static Style Pill(Type type, DependencyProperty chosenWhen, double radius)
        {
            var fill = new FrameworkElementFactory(typeof(Border), "fill");
            fill.SetValue(Border.CornerRadiusProperty, new CornerRadius(radius));
            fill.SetValue(Border.BackgroundProperty, Brushes.Transparent);
            fill.SetValue(Border.PaddingProperty, new TemplateBindingExtension(Control.PaddingProperty));
            var content = new FrameworkElementFactory(typeof(ContentPresenter));
            content.SetValue(HorizontalAlignmentProperty, new TemplateBindingExtension(Control.HorizontalContentAlignmentProperty));
            fill.AppendChild(content);
            var template = new ControlTemplate(type) { VisualTree = fill };
            var hover = new Trigger { Property = UIElement.IsMouseOverProperty, Value = true };
            hover.Setters.Add(new Setter(Border.BackgroundProperty, new DynamicResourceExtension("SubtleFillColorSecondaryBrush"), "fill"));
            var chosen = new Trigger { Property = chosenWhen, Value = true };
            chosen.Setters.Add(new Setter(Border.BackgroundProperty, new SolidColorBrush(Look.Deep), "fill"));
            chosen.Setters.Add(new Setter(Control.ForegroundProperty, Brushes.White));
            template.Triggers.Add(hover);
            template.Triggers.Add(chosen);
            var style = new Style(type);
            var segment = type == typeof(RadioButton);
            foreach (var (p, v) in new (DependencyProperty, object?)[] { (Control.TemplateProperty, template), (Control.ForegroundProperty, new DynamicResourceExtension("TextFillColorPrimaryBrush")),
                (FrameworkElement.FocusVisualStyleProperty, null), (FrameworkElement.CursorProperty, Cursors.Hand),
                (Control.HorizontalContentAlignmentProperty, segment ? HorizontalAlignment.Center : HorizontalAlignment.Left),
                (Control.PaddingProperty, segment ? new Thickness(14, 5, 14, 5) : new Thickness(12, 9, 12, 9)) })
                style.Setters.Add(new Setter(p, v));
            return style;
        }
        static (string choice, RadioButton button)[] Segments(string group, params (string choice, string label)[] items) =>
            items.Select(t => (t.choice, new RadioButton { Content = Lang.Of(t.label), GroupName = group, Style = Pill(typeof(RadioButton), ToggleButton.IsCheckedProperty, 6), MinWidth = 76 })).ToArray();
        static Border Track((string choice, RadioButton button)[] segments)
        {
            var track = new Border { CornerRadius = new CornerRadius(8), Padding = new Thickness(3), BorderThickness = new Thickness(1), Child = Row(segments.Select(t => (UIElement)t.button).ToArray()) };
            track.SetResourceReference(Border.BackgroundProperty, "ControlFillColorDefaultBrush");
            track.SetResourceReference(Border.BorderBrushProperty, "ControlStrokeColorDefaultBrush");
            return track;
        }
        static Ui.CardControl Card(Ui.SymbolRegular symbol, string header, string? detail, UIElement? right) =>
            new Ui.CardControl { Icon = Look.Icon(symbol, 20), Header = Header(header, detail), Content = right, Margin = new Thickness(0, 0, 0, 4), Padding = new Thickness(16, 14, 16, 14) };
        static StackPanel Header(string header, string? detail)
        {
            var p = Stack(new TextBlock { Text = Lang.Of(header), FontSize = 14, TextWrapping = TextWrapping.Wrap });
            if (detail != null) p.Children.Add(Small(detail));
            return p;
        }
        static DockPanel Field(string label, UIElement box)
        {
            var name = new TextBlock { Text = Lang.Of(label), Width = 96, VerticalAlignment = VerticalAlignment.Center };
            DockPanel.SetDock(name, Dock.Left);
            return new DockPanel { Margin = new Thickness(0, 8, 0, 0), Children = { name, box } };
        }
        static TextBlock Subtitle(string text) => new TextBlock { Text = Lang.Of(text), FontSize = 14, FontWeight = FontWeights.SemiBold, Margin = new Thickness(0, 14, 0, 8) };
        static TextBlock Note(string text) => new TextBlock { Text = Lang.Of(text), TextWrapping = TextWrapping.Wrap, Opacity = 0.75, Margin = new Thickness(0, 2, 0, 6) };
        static TextBlock Small(string text) => new TextBlock { Text = Lang.Of(text), FontSize = 12, Opacity = 0.7, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 2, 12, 0) };
        static StackPanel Stack(params UIElement[] items) { var p = new StackPanel(); foreach (var i in items) p.Children.Add(i); return p; }
        static StackPanel Row(params UIElement[] items)
        {
            var p = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
            foreach (var i in items) { if (i is FrameworkElement f) f.VerticalAlignment = VerticalAlignment.Center; p.Children.Add(i); }
            return p;
        }
        static Ui.Button Act(string text, Action click, bool primary = false) => Act(text, () => { click(); return Task.CompletedTask; }, primary);
        static Ui.Button Act(string text, Func<Task> click, bool primary = false)
        {
            var b = new Ui.Button { Content = Lang.Of(text), Appearance = primary ? Ui.ControlAppearance.Primary : Ui.ControlAppearance.Secondary, Padding = new Thickness(16, 6, 16, 6),
                MinWidth = 72, Margin = new Thickness(0, 0, 8, 0) };
            b.Click += async (_, __) => await click();
            return b;
        }
    }
}
