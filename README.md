<h1 align="center">Deepfall</h1>

<h3 align="center">专为 DeepSeek 打造的开源桌面 AI 助手 · Mac 和 Windows 双端</h3>

<p align="center">
  按一下 <kbd>⌥</kbd> + <kbd>空格</kbd>（Windows 是 <kbd>Alt</kbd> + <kbd>空格</kbd>），说句话或打几个字。DeepSeek Flash 看着你的屏幕，跨应用替你把事做完。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-15.4%2B-111111?logo=apple&logoColor=white" alt="macOS 15.4+">
  <img src="https://img.shields.io/badge/Apple%20Silicon-Intel-0A84FF" alt="Apple Silicon | Intel">
  <img src="https://img.shields.io/badge/Apple-Notarized-34C759?logo=apple&logoColor=white" alt="Notarized">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078D4" alt="Windows 10 | 11 x64">
  <img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT">
</p>

<p align="center">
  <a href="https://github.com/kingcharleslzy-ai/deepfall/releases/latest"><img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-macOS%20.dmg%20%C2%B7%20%E7%BA%A6%2013.2%20MB-0A84FF?style=for-the-badge&logo=apple&logoColor=white" height="48" alt="下载 Mac 版（.dmg，约 13.2 MB）"></a>
  <a href="https://github.com/kingcharleslzy-ai/deepfall/releases/latest"><img src="https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Windows%20.exe%20%C2%B7%20%E7%BA%A6%2022.3%20MB-0078D4?style=for-the-badge" height="48" alt="下载 Windows 版（.exe，约 22.3 MB）"></a>
  <br>
  <sub>两个按钮都打开同一个发布页：Mac 点 <code>Deepfall-版本号.dmg</code>，Windows 点 <code>Deepfall-Setup-win-x64.exe</code>（另有约 14.7 MB 免安装便携版）</sub>
  <br>
  <sub>Windows 首次运行若提示“Windows 已保护你的电脑”，点「更多信息 → 仍要运行」，见 <a href="#windows-版">Windows 版</a></sub>
</p>

<p align="center">
  <a href="README.en.md"><strong>English</strong></a>　·　<a href="#安装">安装</a>　·　<a href="#权限和隐私">隐私</a>　·　<a href="#常见问题">常见问题</a>　·　<a href="CHANGELOG.md">更新记录</a>　·　<a href="https://github.com/kingcharleslzy-ai/deepfall/issues/new">反馈</a>
</p>

- **Mac 和 Windows 都是原生应用。** Mac 版是带 Apple Developer ID 签名、经苹果公证的 `.dmg`，约 13.2 MB，Apple 芯片和 Intel 通用；Windows 10／11（x64）安装包约 22.3 MB，也有约 14.7 MB 的免安装便携版。双击就装，不用终端，也不用管理员权限。
- **国内不开代理也能装好。** 第一次准备后台、安装扩展时，它先各试几秒官方源和国内公共镜像（npmmirror），从快的那个下，下不动自动换，每个文件都按锁定清单校验。
- **专为 DeepSeek Flash 调优的中文桌控。** 中文界面，直接说中文就行，也可以[换成英文](#界面语言)；默认就用它，点得准、跑得快，你一接手它就让。也可以[换成你自己的 GPT、Gemini 或 Kimi](#换成-gptgemini-或-kimi)，或者[自己填一个接口地址](#自己填接口地址)。
- **干活过程看得见，随时能改口、能叫停。** 标题栏实时显示模型对这一步的说明和「第 N 步 · 已用 X 秒」；再说一句就按新要求接着做，说“停”或点“停止”就停。
- **可选一键「办公文档直编」。** 在新手引导或设置里一键装上、一键卸掉，批量改点名的 Word、Excel、PPT 文件时直接在文件层改完，也能读、合并和生成 PDF；不装也照常在应用界面里操作，扩展用的 Python 环境不占主安装包。
- **桌宠蓝铃，或者极简胶囊。** 默认桌面上住着原创桌宠蓝铃：干活时跟着每一步换动作，在她头顶来回轻蹭会撸头撒花，拖到屏幕边会躲猫猫，3 分钟没动静就盖被子睡着、不再耗电；不想要就右键一键切回低调的极简胶囊。
- **本机运行，克制透明。** 小窗和后台之间只走私有管道，不开任何监听端口；密钥存在 Mac 钥匙串或 Windows 凭据管理器里；不想让它碰的应用放进禁止名单；模型调用走你自己的 API Key，用多少付多少。

<p align="center">
  <img src="assets/hero-demo.gif" width="512" alt="Deepfall 0.21 宣传片预览动图：说一句话后，AI 指针自己在网页里筛选、排序、点星标，跨到文本编辑打字，在通讯录建名片，在 WPS 逐格点出 =SUM 公式；还演示蓝铃变透明不挡你的鼠标、没活时 3 分钟睡着、蓝铃和胶囊两种形态，以及 Windows 版">
  <br>
  <sub>宣传片预览：Mac 虚拟机实拍剪辑，结尾含 Windows 真机片段；部分段落加速，右上角标有倍速。录屏拍不进鼠标指针，片中 AI 指针按真实操作日志重画，画面左下角有注明。演示数据均为虚构。</sub>
</p>

## 它能帮你干哪些真活

把下面任意一句原样说给它，或贴进小窗：

| 想干什么 | 直接说 |
| --- | --- |
| **跨软件搜图做 PPT** | 用浏览器找一张海边日落的照片，右键另存。回到 WPS，做三页周末旅行计划，把照片放在封面。 |
| **算账填表** | 用计算器算 128 × 17 + 36，把算式和结果写进文本编辑的新文稿，先别保存。 |
| **网页上连点操作** | 在浏览器打开 example.com，点进页面上的链接，告诉我最后的网页标题和地址。 |
| **整理文件** | 在下载文件夹里新建“周末旅行”，下面分“原片”和“精选”。已有的不要覆盖，最后打开给我看。 |
| **读屏问答** | 看一下我眼前这个窗口，告诉我表格里金额最大的是哪一行。 |

做到一半想改主意？直接再说一句“换成青岛，保留这张图”，它会停稳、重新看窗口，按新要求接着做。说“停”“停下”“取消”就是叫停。

想让它只教不做？不用先切模式，直接说“教我怎么操作，先别动手”“圈出来给我看”就行；也可以从菜单打开“这次只教我：圈出来，你自己点”。普通会话和只教模式都会看当前窗口和截图，用醒目的圆角框、椭圆圈、下划线、半透明高亮、焦点圆环、指向箭头、文字气泡和彩色便利贴标出下一步。强调色会按实际底色挑；可以一次放多个框和多张带字的便利贴，字号由 AI 按内容调整，自动避开目标和彼此、找屏幕空位摆放。带无障碍控件的窗口按真实控件编号定位；游戏、画布、图片等没有内容控件的界面，则按最新截图的像素坐标定位并自动换算，所以物品栏这种自定义绘制界面也能逐个贴标签（密集标注一次最多 64 个标记）。气泡和便签可以逐字打出，外框随文字长到完整大小；生成引导后立即显示，不等最终回复。AI 可以按内容选择显示多少秒（默认 30 秒，`0` 表示不限时）。移动鼠标、点击、按键盘、滚轮或拖拽截图选区都不会让标注消失；只有切换到其他应用、目标窗口缩放或关闭、到时、手动收起，或你提交下一条新指令时才会消失。`guide_screen` 会把包含叠加层的真实屏幕预览直接回传给 AI，让它能看到自己刚画的便签和箭头并检查位置、遮挡。

排查问题时，可在启动 Deepfall 前设置环境变量 `DEEPFALL_DEBUG_LOG=full`（也支持 `1`、`true`、`on`）。重启后会在 Windows 的 `%LOCALAPPDATA%\Deepfall\Data\logs\debug\`（Mac 为 `~/Library/Application Support/Deepfall/logs/debug/`）生成 `deepfall-日期-时间.md`，按时间记录完整交互流程：用户输入、助手回复、工具调用与结果、窗口快照解析、引导工具请求、失败原因与即时发送到面板的标注计划。日志默认关闭；该模式会保存对话正文，分享前请自行检查敏感内容。

**最新 0.26.0**　Mac 上日常小事更快了：DeepSeek 默认换成“自动”，每件事先想一步，接着直接做，做久了或卡住了再一步步想。Windows 上的默认档也从“关闭”换成了“自动”。选过思考等级的保持原样。Windows 上看窗口更利索，弹出小窗、确认框或菜单时就能直接读到里面的内容。你每说一句新指令，它会先看一眼你眼前的窗口，把文字和截图一起发给你选的模型，禁止名单里的软件不看。**从 0.24.0 以前的 Windows 版升级，先存好 Deepfall 打开的文件。** 旧版退出会连同那些软件一起关掉。[全部更新记录 →](CHANGELOG.md)

<p align="center">
  <img src="assets/v019-bluebell-light.png" width="48%" alt="浅色主题：桌面上坐着蓝发女仆装、带鱼尾的小桌宠蓝铃，她头顶弹出白色磨砂玻璃输入条，里面写着“想让我帮你做什么？”，右边是发送和麦克风按钮">
  <img src="assets/v019-bluebell-dark.png" width="48%" alt="深色主题：同一只蓝铃，头顶弹出深炭色磨砂玻璃输入条，里面写着“想让我帮你做什么？”，右边是发送和麦克风按钮">
</p>

> 目前是**实验版**。长任务可能要几分钟，复杂界面仍可能出错。先在没有隐私内容的窗口里试，重要操作让它停在确认前。

## 用起来是这样

- **说人话就行。** 按快捷键直接开口，或点一下小窗打字。Chrome、WPS、Finder 和其他桌面应用，它自己点、自己输、自己核对。
- **平时不抢鼠标。** 你用别的软件，它照常干活。你一碰它正在操作的那个，它马上停手，等你停下 3 秒再接着做。后台实在点不动，它先把窗口切到前面再试，还不行才借一下你的鼠标和键盘。借的时候小窗会写明，你一动它就停。不想借，在「设置 › 体验」里关掉。
- **下载即用，不动你的环境。** Mac 是一个约 13.2 MB 的 `.dmg`，拖进“应用程序”双击打开；Windows 是一个约 22.3 MB 的安装包，双击装好。新手引导自动装好后台。独立后台、独立数据目录、零监听端口，日常 DSH 里的插件、钩子和补丁它一概不加载。

<p align="center">
  <img src="assets/09-hero-workspace.png" width="100%" alt="Deepfall 实拍：屏幕顶部的小窗显示“执行中”和红色“停止”按钮，下方浏览器正在自动搜索资料">
</p>

## 悬浮小窗与顶栏菜单

小窗只有一条，挨着蓝铃弹出；用极简胶囊时，停在屏幕顶部正中。它不抢焦点、不挡窗口。

| 状态 | 实拍 | 这时候在干嘛 |
| --- | --- | --- |
| **待机** | <img src="assets/01-panel-idle-standby.png" width="400" alt="待机小窗：蓝鲸图标、Deepfall、点击打字和右侧麦克风"> | 点“点击打字”切到打字；点右侧麦克风开始收音，直接说，停顿约 1.5 秒自动成句并开始执行，可以一句接一句。 |
| **打字** | <img src="assets/02-panel-typing.png" width="400" alt="打字态：输入框里写着“算一下 19 乘 23”，右侧是发送按钮和麦克风"> | 回车或点蓝色箭头发送，<kbd>⇧</kbd> + 回车换行，<kbd>Esc</kbd> 退出。 |
| **悬停收起** | <img src="assets/03-panel-hover-fold.png" width="400" alt="鼠标悬停时小窗左上角出现 × 按钮"> | 鼠标移上去，左上角出现 ×。点它或再按一次快捷键：收起并关麦，**正在做的任务不受影响**。 |
| **简洁回复气泡** | <img src="assets/05-panel-reply-bubble.png" width="400" alt="小窗下方展开回复气泡：19 乘 23 等于 437。"> | 答案展开在小窗下面，一句话说清。纯操作类任务不弹气泡，只亮 2 秒“已完成”。 |
| **顶栏菜单** | 点菜单栏图标或右键蓝铃，是同一份菜单 | 只留常用的几行：唤出小窗／收起小窗（标着快捷键）、快捷动作（存过才出现）、这次只教我、停止当前任务／继续（有任务时才出现）、立即升级到新版（真有新版时才出现）、切换回极简胶囊／开启桌面宠物蓝铃、设置…（<kbd>⌘</kbd> + <kbd>,</kbd>）、重启后台、退出 Deepfall。外观主题、蓝铃和悬浮条的大小、蓝铃动效和导入、思考等级、禁止名单、小本子、权限、检查更新、卸载都在设置里。 |

## 为什么不只是套壳

把模型接上截图和鼠标，谁都能做。难的是让 DeepSeek Flash 点得准、跑得快、不添乱。Deepfall 为此做了这几件事：

**1. 用苹果原生视觉先把屏幕“标好坐标”**
每截一张图，小窗会在本机用苹果自带的文字识别扫一遍，把屏幕上能点的文字和色块连同像素坐标整理成一张表交给 Flash。Flash 不用自己猜位置，自绘界面、网页画布这类没有标准控件的地方也能点准。扫描有时间上限，超时或失败就照常用原图，不拖慢任务。

**2. 提速：能后台点就不抢前台，能一次做完就不来回问**
优先按控件编号在后台点击和输入，平时不把应用拽到前台。蓝框和指针动画默认打开，方便看清它在点哪；想再快一点可以在设置 › 体验里关掉。同一画面上的一组动作合成一段程序一次做完，末尾只核对一次。你一呼出小窗，会话就在后台预热。

**3. 独立进程，和你日常的 DSH 隔离**
Deepfall 自带一个无界面的专用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 后台：独立进程、独立数据目录、独立插件清单，由系统托管。它只装配电脑操作需要的官方部件，不加载你日常 DSH 里的插件、全局钩子、规则文件、技能和补丁，也不读你项目里的 AGENTS.md。你那边怎么折腾都不影响它，它也不动你那边的任何文件。

**4. 你接手，它就停**
平时你用别的软件，它照常干活。你一碰它正在操作的应用，它就停手。小窗显示“借一下你的鼠标，你一动我就停”时，在哪个应用里动鼠标、滚动或打字都能让它暂停。它会松开按住的键和鼠标按钮，等你停手 3 秒，重新看一遍窗口再继续。小窗只判断你有没有动手，不记录你按了什么键。

**5. 隐私与零本机端口**
小窗和后台之间只用一对私有管道通信，**不开任何监听端口**。小窗会话只在内存里，不写会话文件。语音先在本机判断是不是人声，只有说话片段才发去转成文字（默认发给 DeepSeek），本机录音文件识别完即删。程序报错里的本机安装路径会先去掉再交给模型。

## 安装

两端都无需管理员权限，无需先安装 DSH、Homebrew 或 Node.js。全部安装包都在同一个[最新发布页](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)：

| 你的电脑 | 下载这个 | 大小 |
| --- | --- | --- |
| Mac（macOS 15.4+，Apple 芯片或 Intel） | `Deepfall-版本号.dmg`，见[方式一](#方式一推荐零终端下载-dmg) | 约 13.2 MB |
| Mac，习惯用终端 | 一行命令，见[方式二](#方式二命令行安装) | — |
| Windows 10／11（x64） | `Deepfall-Setup-win-x64.exe`，见 [Windows 版](#windows-版) | 约 22.3 MB |
| Windows，不想安装 | 便携版 `DeepfallApp-win-Portable.zip` | 约 14.7 MB |

### 方式一（推荐，零终端）：下载 `.dmg`

1. 打开 [最新发布页](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)，下载里面的 **`.dmg` 安装包**（文件名是 `Deepfall-版本号.dmg`，约 13.2 MB，Apple Silicon 与 Intel 通用）。安装包带 Apple Developer ID 签名并通过苹果官方公证，双击打开不会被系统拦截。
2. 打开 `.dmg`，把 `Deepfall` 拖进“应用程序”，再双击打开。
3. 第一次安装就跟着 6 步新手引导走完：引导会联网自动装好专用后台（新电脑没装过 DSH 或 Node.js 也会自动装好，视网络 1～5 分钟，国内不开代理也会自动挑快的源，不碰你的日常 DSH），帮你连上模型（默认 DeepSeek）、打开系统权限（桌面、文稿、下载文件夹可以顺手一键授权，也可以跳过）、选好唤醒快捷键、可选装上「办公文档直编」，最后试跑一句。从旧版升级的，双击打开新应用一次即可，见下面的[从旧版升级](#从旧版升级)。

<p align="center">
  <img src="assets/v024-setup-welcome.png" width="32%" alt="新手引导第一步“欢迎”：蓝鲸图标、Deepfall 和三条要点说明">
  <img src="assets/v014-onboarding-permissions.png" width="32%" alt="新手引导“权限”页：辅助功能、屏幕录制已允许并亮绿灯，麦克风待允许">
  <img src="assets/v014-onboarding-wake.png" width="32%" alt="新手引导“唤醒”页：大号显示当前快捷键 ⌥ 空格，下方五个预设和三张说明卡片">
</p>

### 方式二：命令行安装

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/latest/download/install.sh | sh
```

安装器会校验发布包，缺 Node.js 时装一份只给 Deepfall 用的独立运行时，装好专用 DSH 宿主（0.4.0-rc.1）和插件，把 `Deepfall.app` 放进 `~/Applications` 并启动。需要能访问 GitHub、npm 和 DeepSeek，缺 Node 时还要访问 nodejs.org。重跑同一条命令就是重装。

### Windows 版

支持 Windows 10 和 Windows 11 的 64 位（x64）电脑，装在当前用户下，不需要管理员权限，也不用另装 Node.js 或 DSH。

1. 打开 [最新发布页](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)，下载 **`Deepfall-Setup-win-x64.exe`**（约 22.3 MB）。不想安装的，也可以下载约 14.7 MB 的免安装便携版 `DeepfallApp-win-Portable.zip`，解压后运行里面的 `Deepfall.exe`。
2. 双击安装。安装包是开源构建，暂时没有 Windows 商业代码签名，第一次运行如果出现“Windows 已保护你的电脑”，点 **「更多信息 → 仍要运行」** 即可。
3. 装好后右下角托盘出现 Deepfall 图标，桌面上是蓝铃。按 <kbd>Alt</kbd> + <kbd>空格</kbd> 或点蓝铃开始说话、打字；托盘图标和右键蓝铃是同一份菜单：显示或收起小窗、看看我在忙啥、继续任务、停止当前任务、切回极简胶囊、设置…、重启后台、退出 Deepfall。

第一次打开要联网准备约 173 MB：Node.js 运行环境和 DeepSeek 官方后台引擎，按发布时测过的版本装好，一般几分钟。国内不开代理也行：它会先各试几秒官方源和国内公共镜像（npmmirror），从快的那个下，下不动自动换另一个，下好的文件都按锁定清单逐个校验。设置窗“模型”页能看到进度，可以取消，断网后点「重试」从断点接着来；这期间填好密钥也不会打断它。它们放在 `%LOCALAPPDATA%\Deepfall\Runtime`，升级 Deepfall 时引擎版本没变就不用重下，换了新引擎会装好新的再自动删掉旧的那套；卸载 Deepfall 不会删它，不用了可以手动删掉这个文件夹（约 630 MB）。便携版 `DeepfallApp-win-Portable.zip` 和安装版共用这份运行环境，也不会添加开机自启。

和 Mac 版的不同：不带办公文档转换引擎（「办公文档直编」扩展照样可以一键装，也可以直接在 WPS、Office 的界面里操作），命令行用 PowerShell，密钥存在 Windows 凭据管理器里。

### 连上 DeepSeek

日常 DSH 里已有官方登录或密钥的，在引导的“连接”一步或设置窗“模型”里一键复用。没有的话，到 [DeepSeek 开放平台](https://platform.deepseek.com/api_keys) 拿一个 API Key 粘贴进去，验证通过后才存进本机钥匙串。命令行安装也可以加 `--setup-key`：

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/latest/download/install.sh | sh -s -- --setup-key
```

Deepfall 本身免费开源，调用模型可能产生费用。不要把密钥填进小窗的输入框。

### 换成 GPT、Gemini 或 Kimi

默认用 DeepSeek Flash，不想换就什么都不用动。想换，在「设置 › 模型」里选一家，粘贴它的 Key，点「验证并保存」。新存的 Key 要重启后台才生效：Mac 上点「立即重启生效」，Windows 会自己重启。几家的 Key 可以都存着，以后点一下就换，不用再重启；换模型会开启新对话。

| 用哪家 | Key 从哪拿 | 说话由谁识别 |
| --- | --- | --- |
| DeepSeek（默认） | [DeepSeek 开放平台](https://platform.deepseek.com/api_keys)，或复用日常 DSH 的登录 | DeepSeek |
| GPT | [OpenAI 平台](https://platform.openai.com/api-keys)。ChatGPT 会员不带 Key，要另建一把 | GPT |
| Gemini | [Google AI Studio](https://aistudio.google.com/apikey) | Gemini |
| Kimi | Kimi 会员页，[国内](https://www.kimi.com/code/console)和[海外](https://www.kimi.ai/code/console)的 Key 不通用 | DeepSeek；没连 DeepSeek 就只能打字 |

截图和指令只发给你选的那一家，说话的录音发给负责识别的那一家，出错了也不会自己换到另一家。Key 只存在 Mac 钥匙串或 Windows 凭据管理器里，费用算在你自己的账户上。联网搜索只有用 DeepSeek 时才有，另外三家会直接打开网页查。

各家拿到截图和指令以后怎么用，看各家的规定：

- **OpenAI**：默认[不拿接口的内容去训练](https://developers.openai.com/api/docs/guides/your-data)。
- **Google**：开了付费的 Key 也不会；免费额度的[会拿去改进产品，还可能有人查看](https://ai.google.dev/gemini-api/terms)。在欧洲经济区、瑞士和英国，Google 要求这类程序只用开了付费的 Key。
- **Kimi**：会员条款允许它用来训练和改进模型，[国内](https://www.kimi.com/user/agreement/modelUse)和[海外](https://www.kimi.ai/user/agreement/modelUse)都是。
- **DeepSeek**：[隐私政策](https://cdn.deepseek.com/policies/zh-CN/deepseek-privacy-policy.html)允许它去掉身份信息后用来训练和改进模型。

官方安装包可以填邀请码，不用自己的 Key，直接用 GPT 6.2 Sol 试用；试用时截图、指令和录音先经过 Deepfall 的中转，再到 OpenAI。自己编译的没有这个功能。

### 自己填接口地址

上面四家都不是你要的，可以自己填：别家服务商的模型，或者你自己电脑上跑的。在「设置 › 模型」里选“自己填”；第一次打开时，点连接那一页下面的“都不是？自己填接口地址”。

**先看型号行不行。** 要满足三样，缺一样都用不了：

- 接口兼容 OpenAI；
- 能看图，它要看着屏幕干活；
- 会调工具，不然它动不了手。

**再填三个框：**

| 填什么 | 怎么填 |
| --- | --- |
| 接口地址 | 照服务商写的填，一般以 `/v1` 结尾。外面的地址只收 `https`；这台电脑上和局域网里的，`http` 也行 |
| 型号名 | 照服务商写的填，一字不差 |
| API Key | 服务商给你的那把；自己电脑上跑的没有就空着 |

点「试连并保存」，它会**真发几个很小的请求**过去，看这个型号会不会调工具、看不看得清图，费用照那边的价钱算。通了才存进 Mac 钥匙串或 Windows 凭据管理器，然后自动重启后台，当前对话会结束；不通会说清卡在哪一步。只能存一个，换地址要重新填 Key。

用之前要知道：

- **截图和指令会发到你填的那个地址。** 那边留不留、拿去做什么，看它自己的规定，填之前先想好信不信得过。Key 只发给这个地址，出错了也不会换到别家。
- **它不管听写。** 连了 DeepSeek 的，说话的录音发给 DeepSeek 转成文字；没连 DeepSeek，就先打字，不能说话。
- **没有联网搜索。** 要查资料，它会直接打开网页。
- **试通了，不等于什么活都做得好。** 目前只在 Mac 上拿 DeepSeek 的官方接口真跑过，写文档、看屏幕都做成了。别家的服务和自己电脑上跑的模型还没试。碰到问题请[告诉我们](https://github.com/kingcharleslzy-ai/deepfall/issues/new)。Deepfall 按 128K 的上下文来用它，上下文比这小的，活一长可能会出错。

### 系统授权

引导的“权限”一步会带你为 **DSH Computer Use** 打开“辅助功能”和“屏幕录制”，打开后自动变绿；不同 macOS 版本的位置不同，引导会照你的系统版本说明。麦克风由 **Deepfall** 单独申请，只打字可以不给。以后随时可以在设置窗“系统权限”里查看。

### 从旧版升级

`.dmg` 装的 0.17.0 及以后会自己更新：有新版弹窗问你，点一次“安装更新”就好。

还在用 0.16.x 或更早版本的，旧版没有内置更新，请手动升级这一次：到[最新发布页](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)下载新版 `.dmg`，把 `Deepfall` 拖进“应用程序”覆盖旧版，然后**双击打开新应用一次**。它会自动把后台插件升级到同一版本，原来的 DeepSeek 账号、自定义目录、登录时自动启动开关和各项偏好都保留，不用重走新手引导。

<details>
<summary><strong>手动安装、从源码构建、换路径</strong></summary>

- **手动下载发布包**　从[最新发布页](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)下载 `install.sh`、`SHA256SUMS` 和 `dsh-flash-control-版本号.tgz` 到同一个目录，运行 `sh install.sh --tgz dsh-flash-control-版本号.tgz`（“版本号”换成你下载到的那个，例如 `0.26.0`）。脚本会先按 `SHA256SUMS` 校验安装包。
- **指定版本**　`DEEPFALL_VERSION=x.y.z sh install.sh` 安装某一个发布版本；不指定时安装最新发布版本。
- **从源码构建**　需要支持 macOS 15.4 的 Xcode 工具链。在源码目录运行 `npm ci && npm run build && npm pack`，会生成 `dsh-flash-control-版本号.tgz`，再运行 `sh packaging/install.sh --tgz dsh-flash-control-版本号.tgz`。自己打 `.dmg` 用 `sh packaging/build-dmg.sh`。
- **换路径**　`DEEPFALL_HOME`、`DEEPFALL_HOST`、`DAILY_DSH_HOME`、`DEEPFALL_NODE_DIR` 可分别覆盖数据目录、宿主目录、日常 DSH 目录和 node 所在目录。

</details>

## 日常控制

| 你想 | 这样做 |
| --- | --- |
| 开口下指令 | 按 <kbd>⌥</kbd> + <kbd>空格</kbd>，直接说。停顿约 1.5 秒自动成句。 |
| 打字下指令 | 点一下小窗（蓝铃模式点蓝铃），或在菜单里选“唤出小窗”，也可以双击“应用程序”里的 Deepfall。 |
| 中途改主意 | 再说一句或再发一条。原任务不取消，它按改动接着做。 |
| 自己接手一下 | 平时在别的应用里操作不打断它。点一下它正在操作的应用，或在里面打字。借用键鼠时，在哪儿动鼠标都行。它会暂停，等你停手 3 秒再看一遍窗口。接连打断几次，它会多等一会儿，最后等你点“继续”。 |
| 翻出发过的指令 | 在输入框里按 <kbd>↑</kbd>／<kbd>↓</kbd>，只在本次对话里有效，开新对话后清空。 |
| 常用的话一键发 | 在设置里把常用的话存成快捷动作并起个名字，以后从菜单“快捷动作”里点一下，或打字、说出名字就执行。 |
| 彻底叫停 | 点小窗上的“停止”，或说“停”“停下”“取消”，用英文说 stop、cancel、never mind 也行。<kbd>Esc</kbd> 不是停止键，按了停不下任务。 |
| 看它正在写的代码 | 点小窗上的小箭头展开代码条；想每次都展开，在设置 › 体验里打开。 |
| 收起小窗、关掉麦克风 | 再按一次快捷键，或点悬停时左上角的 ×。任务继续。 |
| 只关麦不收起 | 点小窗右侧的麦克风图标。 |
| 清空上下文重新开始 | 菜单里“重启后台”，会先结束当前对话；闲置 10 分钟后的下一句也会自动开新对话。 |
| 改设置 | 菜单里“设置…”（<kbd>⌘</kbd> + <kbd>,</kbd>）。 |
| 检查新版本 | `.dmg` 装的默认自己检查，也可以在设置 › 关于与卸载 › “检查更新”手动查，有新版弹窗问你，点“安装更新”即可。命令行或 npm 装的点“检查更新”会打开发布页。 |
| 完全退出 | 菜单里“退出 Deepfall”。后台一起退出，不会偷偷重启。 |

### 界面语言

有中文和英文。新装的跟随系统：系统的首选语言是中文就用中文，其他的都用英文。从旧版升级上来的一直是中文，不会自己变。想换，在设置窗“常规与唤醒”的“语言 / Language”那一行选，点了马上换，正在做的事接着做。

界面是中文时，它一直用中文回你；界面是英文时，回话跟着你说的走，说德语就回德语。“停”“打开……”和 Mac 上的“记住……”这几句，中文英文都听得懂，跟界面是哪种语言没关系。

### 自定义唤醒快捷键

设置窗“常规与唤醒”里有五个预设：<kbd>⌥</kbd> 空格（默认）、<kbd>⌃</kbd><kbd>⌥</kbd> 空格、<kbd>⌘</kbd><kbd>⇧</kbd> 空格、<kbd>⌃</kbd><kbd>⌘</kbd> 空格、<kbd>⌥</kbd> D。也可以点“录制新快捷键…”，按下自己的组合（需含 ⌘、⌃、⌥ 之一，<kbd>Esc</kbd> 取消）。新组合被别的应用占用时会保留原来的。“恢复默认”一键改回。

### 应用禁止名单

不想让它碰的应用（比如网银、聊天软件），在设置窗“应用禁止名单”里添加。加入后立即生效，当前任务里已经在操作的应用也会被拦下。名单默认为空，保存在本机，重启后仍有效。Deepfall 永远不操作自己的小窗。

### 语音说明

- 只有小窗展开并显示“正在听”时才收音。收起小窗、点麦克风图标或锁屏，麦克风立即关闭。
- 本机先判断是不是人声，只把说话片段发给 DeepSeek（选了 GPT 或 Gemini 就发给那一家）转成文字，随后当作你打的字执行。自己填的地址不管听写，没连 DeepSeek 就先打字。单段最长约两分钟。
- 任务进行中说话等于改口。长任务不想被环境人声打断，就把小窗收起来，任务照常跑。

### 后台服务与命令行

Deepfall 的后台由系统（`launchd`）托管，经已签名的 `Deepfall` 主程序带起：登录后自动启动，关掉终端也不会退出；崩溃后不会自动重启。是否随登录启动可以在设置窗“常规与唤醒”里开关。命令行入口在 `~/Library/Application Support/Deepfall/home/profiles/deepfall/node_modules/dsh-flash-control/bin/deepfall`：

| 命令 | 作用 |
| --- | --- |
| `deepfall status` | 看后台、小窗、电脑操作辅助进程是否在运行 |
| `deepfall start` / `deepfall stop` | 启动、停止后台 |
| `deepfall uninstall` | 移除开机自启 |
| `deepfall uninstall --all` | 完全卸载：停后台、移除开机自启，删掉 Deepfall 的数据目录、办公扩展和专用钥匙串条目，日常 DSH 不动 |

**卸载**　最省事的是设置窗“关于与卸载” › “一键完全卸载…”：停后台、移登录项、删 Deepfall 数据、办公扩展和专用钥匙串条目，再把应用移到废纸篓。命令行用 `deepfall uninstall --all`，再把 `Deepfall.app` 拖进废纸篓。

**批量改办公文件（可选）**　在「设置 › 体验 › 可选扩展」点「办公文档直编」的「一键安装」（Mac 和 Windows 都有，国内网络自动走公开镜像，下载约 40 MB，随时可卸载），要批量改点名的 docx、xlsx、pptx 时 Flash 会直接在文件层一次改完；没装就在应用界面里操作。它装在独立的办公 Python 环境里（Mac 是 `~/.local/share/deepfall/office-venv`，Windows 是 `%LOCALAPPDATA%\Deepfall\office-venv`），不碰系统 Python；也可用 `DEEPFALL_OFFICE_PYTHON` 指向别的 Python。

## 权限和隐私

- **一次授权。** 在 macOS 里允许辅助功能和屏幕录制后，Deepfall 可以查看和操作所有应用，不再逐个询问。不想让它碰的应用放进禁止名单。
- **发给模型的内容。** 你的指令、应用控件上的文字、目标窗口的截图、它替你读的文件，只发给你选的那一家，默认是 DeepSeek；自己填了接口地址的，就发到那个地址。你每说一句新指令，它会先看一眼你眼前的窗口，点名了正在运行的软件就看那个，文字和截图跟着指令一起发；禁止名单里的软件不看，自己填的接口地址不做这一步。用语音时还有说话片段的录音，发给负责识别的那一家。用邀请码试用时，这些先经过 Deepfall 的中转，再到 OpenAI。请不要在小窗里输入密码或验证码。
- **它不会替你做的事。** 密码、验证码、登录和系统权限弹窗只能你本人处理。删除、付款、发送、安装这类动作，你原话明确说了才做。它不会强行结束你正在用的桌面应用。
- **桌面、下载、文稿。** 第一次要读这几个文件夹里的文件，或要把没说存哪的新文件存进“文稿”时，系统可能会以 **Deepfall** 的名义询问，并写明用途；也可以在新手引导的权限页点一下可选的「桌面、文稿、下载」按钮，一次问完这三个文件夹。拒绝后，Deepfall 碰不了原有的文件，新文件多半仍能存进“文稿”，放不进去的留在 Deepfall 自己的数据文件夹里；想改主意，可以在设置窗“系统权限”里前往系统设置重新打开。它只读你点名的文件或让它整理的文件夹，不会为了试探权限去翻别的目录。你要是开了 iCloud 的“桌面与文稿文件夹”，存进“文稿”的文件也会跟着传到你的 iCloud；Windows 上让 OneDrive 备份了“文档”的，也一样。
- **日历和提醒事项。** 第一次让它新建提醒或日程时，系统会为“提醒事项”和“日历”各问一次授权，由小窗 **Deepfall** 申请；拒绝后它不再追问，可以随时在系统设置里改。
- **和日常 DSH 的两处交集。** 一是登录：选择复用日常 DSH 登录时，Deepfall 读取日常 DSH 已保存的登录来连 DeepSeek；存了专用 API Key 后就完全用自己的。二是系统授权：辅助功能和屏幕录制授给官方的 DSH Computer Use 辅助程序。除此之外互不相干。
- **检查更新。** 只下载一份签过名的版本清单，不上传你的个人信息；关掉“启动时自动检查更新”后不再自动联网检查。
- **诊断信息不带隐私。** 设置窗里“复制诊断信息”只含版本、架构和运行状态，不含密钥、用户名或文件路径。

> Deepfall 干活时，不要同时让日常 DSH 也执行电脑操作。一台电脑只有一套键鼠，两边会互相干扰。

## 常见问题

**要钱吗？**
Deepfall 免费开源。模型调用走你自己的账号或 API Key，可能产生费用。

**要先装 DSH、Node.js 或别的插件吗？**
不用。Mac 下载 `.dmg`、Windows 下载安装包，打开后新手引导会装好它自己需要的一切，新电脑也能直接用。

**第一次装后台特别慢（比如在国内网络）？**
第一次安装要下载后台组件，视网络 1～5 分钟。Mac 和 Windows 都会先各试几秒官方源和国内公开镜像（npmmirror），从快的那个下，下不动自动换另一个，不用开代理，也不用改 `~/.npmrc`。装的版本都按锁定清单逐个校验，和官方源一字不差。想固定先用哪个，打开前设环境变量 `DEEPFALL_MIRROR=npmmirror` 或 `DEEPFALL_MIRROR=official`，另一个仍会兜底。已经装好的后台再次打开时直接沿用，不重新下载；新的没装全，旧的照常用。

**会和我日常 DSH 里的插件、补丁冲突吗？**
不会。它是另一个进程、另一个数据目录，不加载你那边的任何插件、钩子和补丁。

**它会一直偷听吗？**
不会。只有小窗展开并显示“正在听”时才收音，收起即关麦。非人声在本机就被丢掉，不会上传。

**为什么我在别的软件里动鼠标，它也停了？**
看看小窗。它借用鼠标和键盘时，你在哪儿动手它都会让给你。平时只有你碰它正在操作的应用，它才会停。那个应用在前台时，按快捷键收起小窗也算。想一直自己用鼠标，到「设置 › 体验」关掉默认开启的「后台点不动时，借用我的鼠标」。想结束任务，点“停止”。

**锁屏或屏幕休眠后任务怎么没了？**
锁屏、屏幕休眠时它会停下并关麦，解锁后不会自动续跑，请重新下指令。长任务期间请保持屏幕常亮。

**快捷键和别的软件冲突？**
在设置窗“常规与唤醒”里换一个预设，或录制自己的组合。

**升级后又要麦克风授权？**
从 `.dmg` 安装的 0.14.0 起，应用带 Developer ID 签名并经苹果公证；从更早的本地签名版本升级上来时，系统可能会再问一次麦克风，按提示允许即可。

**界面是中文的吗？**
中文和英文都有。系统是中文的，装好就是中文，也可以在设置里换，见[界面语言](#界面语言)。

**从 0.8.4 及更早的网页插件升级？**
先结束对话、退出 DSH Web，运行 `dsh plugin --profile web remove dsh-flash-control` 卸掉旧插件，再按上面的步骤安装。禁止名单不会自动带过来，请重新添加。

## 一起把它变好

[告诉我们哪一步卡住了](https://github.com/kingcharleslzy-ai/deepfall/issues/new)。最有用的是：一条能重试的指令、应用名称与版本、起始页面、预期结果和实际停在哪。发截图前请遮住私人内容；设置窗“复制诊断信息”的内容可以直接贴。贡献代码前请先读 [AGENTS.md](AGENTS.md)。

## 致谢与许可

Deepfall 由社区独立维护，与 DeepSeek、OpenAI、Google 和 Kimi 都没有官方隶属关系，灵感来自 OpenAI Skydive。感谢这些项目，保留的上游许可见 `third-party/`，仅适用于各自的上游内容：

| 项目 | 借鉴了什么 | 许可 |
| --- | --- | --- |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | 插件框架、[电脑操作能力](https://api-docs.deepseek.com/zh-cn/guides/computer_use/)，以及随应用分发的窗口蓝框和指针动画程序 | [MIT](third-party/LICENSE.DSH) |
| [Sparkle](https://github.com/sparkle-project/Sparkle) | `.dmg` 版的应用内自动更新与签名校验 | [MIT](third-party/LICENSE.Sparkle) |
| [Freefall](https://github.com/walidboulanouar/freefall) | 快捷操作、重复动作反馈的思路，设置窗口的布局 | [MIT](third-party/LICENSE.Freefall) |
| [Peekaboo](https://github.com/steipete/Peekaboo) | 菜单直达、文件对话框按路径跳转、剪贴板临时写入后还原的做法 | [MIT](third-party/LICENSE.Peekaboo) |
| [Cua](https://github.com/trycua/cua) | 菜单栏直接调用、匹配不上就不动的做法 | [MIT](third-party/LICENSE.Cua) |
| [pypdf](https://github.com/py-pdf/pypdf) | 办公扩展读写现有 PDF 的库，7.4.2 原样随插件分发 | [BSD-3-Clause](third-party/LICENSE.pypdf) |
| [reportlab](https://www.reportlab.com/opensource/) | 办公扩展生成 PDF 的库，5.2.0 随插件分发，去掉了没用到的 DarkGarden 字体 | [BSD-3-Clause](third-party/LICENSE.reportlab) |
| [charset-normalizer](https://github.com/jawah/charset_normalizer) | reportlab 依赖的库，3.5.3 原样随插件分发 | [MIT](third-party/LICENSE.charset-normalizer) |

桌宠“蓝铃（Bluebell）”是 Deepfall 原创美术，和代码一样用 MIT 协议，见 [skins/bluebell/LICENSE-ARTWORK](skins/bluebell/LICENSE-ARTWORK)。
