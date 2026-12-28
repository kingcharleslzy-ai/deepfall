<h1 align="center">Deepfall</h1>

<h3 align="center">Open-source desktop AI assistant built for DeepSeek · macOS and Windows</h3>

<p align="center">
  Press <kbd>⌥</kbd> + <kbd>Space</kbd> (<kbd>Alt</kbd> + <kbd>Space</kbd> on Windows) and say or type what you want. Deepfall reads your screen and gets it done across your apps.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/macOS-15.4%2B-111111?logo=apple&logoColor=white" alt="macOS 15.4+">
  <img src="https://img.shields.io/badge/Apple%20Silicon-Intel-0A84FF" alt="Apple Silicon | Intel">
  <img src="https://img.shields.io/badge/Apple-Notarized-34C759?logo=apple&logoColor=white" alt="Notarized">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078D4" alt="Windows 10 | 11 x64">
  <img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT">
</p>

<p align="center">
  <a href="https://github.com/kingcharleslzy-ai/deepfall/releases/latest"><img src="https://img.shields.io/badge/Download-macOS%20.dmg%20%C2%B7%20about%2013.2%20MB-0A84FF?style=for-the-badge&logo=apple&logoColor=white" height="48" alt="Download for Mac (.dmg, about 13.2 MB)"></a>
  <a href="https://github.com/kingcharleslzy-ai/deepfall/releases/latest"><img src="https://img.shields.io/badge/Download-Windows%20.exe%20%C2%B7%20about%2022.3%20MB-0078D4?style=for-the-badge" height="48" alt="Download for Windows (.exe, about 22.3 MB)"></a>
  <br>
  <sub>Both buttons open the same release page: on a Mac pick <code>Deepfall-&lt;version&gt;.dmg</code>, on Windows pick <code>Deepfall-Setup-win-x64.exe</code> (a portable build of about 14.7 MB is there too)</sub>
  <br>
  <sub>If the first run on Windows shows “Windows protected your PC”, click More info → Run anyway; see <a href="#windows">Windows</a></sub>
</p>

<p align="center">
  <a href="README.md"><strong>简体中文</strong></a>　·　<a href="#install">Install</a>　·　<a href="#permissions-and-privacy">Privacy</a>　·　<a href="#faq">FAQ</a>　·　<a href="CHANGELOG.en.md">Changelog</a>　·　<a href="https://github.com/kingcharleslzy-ai/deepfall/issues/new">Feedback</a>
</p>

<p align="center">
  <img src="assets/en-hero.gif" width="720" alt="Screen recording: Deepfall gets one request, sets two filters on an apartment listings page, sorts it by rent, then types the three cheapest into a new TextEdit document">
  <br>
  <sub>“Find 2-bedrooms under $2,500, cheapest first. Put the top three in a new TextEdit document.”<br>One request, two apps. Real recording, sped up 5×; the listings are made up.</sub>
</p>

- **It does the clicking and typing for you.** Ask in one sentence. Deepfall works in Chrome, Word, Finder and your other desktop apps, then checks the result. With an optional add-on it also edits Word, Excel and PowerPoint files directly, and reads, merges and creates PDFs.
- **You see every step.** The panel shows what it is doing right now, with the step number and the time. Click the small arrow to watch the code it writes.
- **You can stop it or change your mind at any time.** Say one more sentence and it carries on with the change. Say “stop” or click **Stop** and it stops.
- **Deepfall usually leaves your mouse alone.** You can keep using other apps while it works. Click or type in the app Deepfall is using and it pauses right away. It resumes after 3 idle seconds. If a background click fails, Deepfall brings the window to the front and tries again. It only borrows your mouse and keyboard if that fails too. The panel tells you when. Move the mouse and it pauses. You can turn this off in Settings › Experience.
- **Your choice of model.** DeepSeek Flash is the default and the one Deepfall is tuned for. [GPT, Gemini and Kimi](#switch-to-gpt-gemini-or-kimi) work too, or [enter an address of your own](#use-an-address-of-your-own). Bring your own key, or [try it with an invite code](#got-an-invite-code).
- **Careful with your data.** Screenshots and instructions go only to the company whose model you picked, or to the address you entered, and voice recordings to the company that recognizes them; with an invite code they pass through Deepfall's relay first. Your key stays in the Mac keychain or Windows Credential Manager. Apps on your block list are off limits.
- **Mac and Windows, English and Chinese.** Double-click to install, with no terminal and no administrator rights. In English, Deepfall answers in the language you speak to it.
- **Bluebell the desktop pet, or a minimal bar.** Bluebell is an original character who lives on your desktop. She changes pose with each step, sends flowers flying when you rub her head, plays peekaboo at the screen edge and falls asleep after 3 quiet minutes. Prefer something quieter? Right-click her and switch to the minimal bar.

## What it can actually do

Say any of these, or paste one into the panel:

| Job | Say |
| --- | --- |
| **Find an image, build slides** | Search the web for a beach at sunset and save one of the photos. Put it on the cover of a three-slide PowerPoint about a weekend in San Diego. |
| **Do the math, fill it in** | Work out 128 × 17 + 36 in Calculator. Put the expression and the result in a new TextEdit document. Leave it unsaved. |
| **Click through a web page** | Go to example.com in the browser, follow the link and tell me the title and address of the page it opens. |
| **Tidy files** | In Downloads, create a Weekend folder with Originals and Picks inside. Leave everything already there alone, and show me the folder when you're done. |
| **Read the screen and answer** | Look at the window in front of me. Which row of the table has the largest amount? |

Changed your mind midway? Say “Make it Monterey and keep that photo.” Deepfall stops cleanly, rereads the window and continues with the change.

Want it to show you instead of doing it? Just ask, for example “show me how, don't click yet”; you can also turn on **Guide mode, just this once: I point, you click** from the menu. Both ordinary sessions and Guide mode read the current window and screenshot, then mark the next step with rounded frames, ellipses, underlines, translucent highlights, focus rings, directional arrows, text bubbles and coloured sticky notes. It picks a high-contrast colour for what is actually behind the control, adjusts typed text size, and lays out multiple boxes and notes in free space so they stay clear of targets and each other. Accessible windows use real control ids; games, canvases, pictures and other custom-drawn surfaces can use rectangles in the newest screenshot's pixel coordinates, converted automatically by the host, so a dense inventory can get one label per item (up to 64 marks in one call). Bubble and note text can type itself out character by character, with the card growing to its full size as the text appears. A guide appears immediately when generated rather than waiting for the final reply. The AI chooses how many seconds it stays (30 by default; `0` means no time limit). Moving the pointer, clicking, pressing keys, using the wheel and dragging a screenshot selection keep the overlay visible; only switching to another app, resizing or closing the target window, timeout, manual dismissal or submitting a new instruction clears it. On Windows, `guide_screen` also returns a real screen preview containing the overlay, so the AI can inspect its own notes and arrows for placement, overlap and legibility.

For debugging, set `DEEPFALL_DEBUG_LOG=full` (also `1`, `true` or `on`) before starting Deepfall. A timestamped `deepfall-date-time.md` is written under `%LOCALAPPDATA%\Deepfall\Data\logs\debug\` on Windows (or `~/Library/Application Support/Deepfall/logs/debug/` on Mac), recording the full interaction flow: user inputs, assistant replies, tool calls and results, window snapshot parsing, guide requests/failures and the overlay plan sent immediately to the panel. It is off by default and includes conversation text, so check for sensitive content before sharing.

<p align="center">
  <img src="assets/en-working.png" width="100%" alt="Deepfall at work: the bar at the top of the screen shows the current step and a red Stop button while Safari looks something up on Wikipedia by itself">
  <br>
  <sub>Page on screen: <a href="https://en.wikipedia.org/wiki/Half_Dome">Half Dome</a> on Wikipedia, CC BY-SA 4.0. Photo: Thomas Wolf, www.foto-tw.de, <a href="https://creativecommons.org/licenses/by-sa/3.0">CC BY-SA 3.0</a>.</sub>
</p>

**New in 0.26.0**　Everyday tasks are faster on the Mac. DeepSeek now defaults to Auto. It thinks through the first step, then acts directly. If the task runs long or gets stuck, it thinks through every remaining step. On Windows, the default changes from Off to Auto. If you’ve chosen a thinking level, it stays the same. On Windows, Deepfall reads pop-ups, confirmation dialogs and menus as soon as they appear, without a separate search. With each new instruction, it first checks the window in front of you and sends its text and a screenshot to your chosen model. It skips apps on your blocklist. **Updating from a Windows version older than 0.24.0? Save your work first.** The old version closes the apps it opened when it quits. [Full changelog →](CHANGELOG.en.md)

<p align="center">
  <img src="assets/en-bluebell-light.png" width="48%" alt="Light theme: Bluebell, a small blue-haired pet in a maid dress with a fish tail, sits on the desktop under an input bar that reads “What can I do for you?”">
  <img src="assets/en-bluebell-dark.png" width="48%" alt="Dark theme: the same Bluebell under a dark input bar">
</p>

> **Experimental.** Longer tasks can take several minutes and complex layouts can still trip it up. Start with windows that hold nothing private, and ask it to stop before consequential actions.

## The panel and the menu

There is one slim panel. It opens next to Bluebell, or at the top center of the screen if you use the minimal bar.

| State | What is happening |
| --- | --- |
| **Standby** | <img src="assets/en-panel-standby.png" width="340" alt="The panel on standby: whale icon, Deepfall, “Click to type” and a microphone"><br>Click the panel to type, or the microphone to talk. About 1.5 seconds of silence ends the sentence and starts the task. You can keep going, sentence after sentence. |
| **Typing** | <img src="assets/en-panel-typing.png" width="340" alt="Typing “What's a 20% tip on $64?”, with send and microphone buttons on the right"><br>Press Return or the blue arrow to send, <kbd>⇧</kbd> + Return for a new line, <kbd>Esc</kbd> to leave. |
| **Hide on hover** | <img src="assets/en-panel-hide.png" width="340" alt="With the mouse over the panel, an × appears at the top left"><br>Move the mouse over the panel and an × appears. Click it, or press the shortcut again, to hide the panel and turn the mic off. **The running task is not affected.** |
| **Short reply** | <img src="assets/en-panel-reply.png" width="340" alt="The answer under the panel: 20% of $64 is $12.80, making the total $76.80"><br>The answer opens below the panel in one sentence. If there is nothing to answer, you just see Done for 2 seconds. |
| **Menu** | Click the menu bar icon or right-click Bluebell for Show panel / Hide panel, Quick actions, Guide mode (it points, you click), Stop this task, Continue, Update now (when there is a new version), Switch to the minimal bar / Bring back Bluebell, Settings…, Restart background service and Quit Deepfall. Everything else is in Settings. |

## More than a wrapper

Anyone can wire a model to screenshots and a mouse. The hard part is making it click accurately, move fast and stay out of your way. Deepfall does that with these pieces:

**1. Your Mac labels the screen first**
For every screenshot, Apple's built-in text recognition runs on your Mac and turns clickable text and color blocks into a table with pixel coordinates. The model does not have to guess positions, so custom-drawn interfaces and web canvases can be clicked accurately too. If the scan times out or fails, the task goes on with the original image.

**2. It works in the background and finishes in one pass**
Clicks and typing go straight to the controls in the background whenever possible, without pulling apps to the front. A set of actions on one screen runs as one program and is checked once at the end. The session warms up as soon as you open the panel. The blue border and moving pointer show you where it clicks; switch them off in Settings › Experience for a little more speed.

**3. Its own process, separate from your everyday DSH**
Deepfall runs on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH), as a background service with its own process, data folder and plugin list. If you also use DSH yourself, nothing you do there affects Deepfall, and Deepfall never touches your files there. It loads only the official parts computer use needs, and none of your plugins, global hooks, rule files, skills or patches. It does not read AGENTS.md files in your projects.

**4. It pauses when you step in**
Normally you can work in other apps. Deepfall pauses when you use the app it’s working in. When the panel says Deepfall is borrowing your mouse, moving it, scrolling or typing in any app makes Deepfall pause. It releases any keys and mouse buttons it’s holding. After 3 idle seconds it checks the window again before continuing. The panel checks for activity without recording what you type.

**5. Privacy and no local ports**
The panel and the background process talk over a private pair of pipes. **No listening ports are opened.** Panel sessions live only in memory and are never written to session files. Voice is checked for speech on your computer first. Only spoken segments are sent for transcription (to DeepSeek by default), and local recordings are deleted once transcribed. Local install paths are removed from error messages before they reach the model.

## Install

You need no administrator rights, and nothing else has to be installed first. Every installer is on the same [latest release page](https://github.com/kingcharleslzy-ai/deepfall/releases/latest):

| Your computer | Download | Size |
| --- | --- | --- |
| Mac (macOS 15.4+, Apple Silicon or Intel) | `Deepfall-<version>.dmg`, see [Option 1](#option-1-recommended-no-terminal-download-the-dmg) | about 13.2 MB |
| Mac, if you prefer Terminal | one command, see [Option 2](#option-2-command-line) | — |
| Windows 10/11 (x64) | `Deepfall-Setup-win-x64.exe`, see [Windows](#windows) | about 22.3 MB |
| Windows, without installing | portable `DeepfallApp-win-Portable.zip` | about 14.7 MB |

In mainland China it installs without a proxy: it downloads from the official source or a public mirror, whichever is faster, and checks every file against a locked list.

### Option 1 (recommended, no terminal): download the `.dmg`

1. Open the [latest release page](https://github.com/kingcharleslzy-ai/deepfall/releases/latest) and download `Deepfall-<version>.dmg`. It is signed with an Apple Developer ID and notarized by Apple, so Gatekeeper opens it without a warning.
2. Open the `.dmg`, drag `Deepfall` into Applications and double-click it.
3. Follow the setup. It installs the background service, which takes 1–5 minutes depending on your network, and connects a model with an invite code or your own key. Then it walks you through the permissions, lets you pick the shortcut, offers the optional “Edit Office files in place” and ends with a test run.

Already have Deepfall? See [Upgrading from an earlier version](#upgrading-from-an-earlier-version).

<p align="center">
  <img src="assets/en-setup-welcome.png" width="32%" alt="Setup, Welcome page: the whale icon, Deepfall and three key points">
  <img src="assets/en-setup-permissions.png" width="32%" alt="Setup, Permissions page: Accessibility and Screen Recording are allowed, the microphone is still to do">
  <img src="assets/en-setup-wake.png" width="32%" alt="Setup, Wake page: the current shortcut, ⌥ Space, shown large above five presets and three tips">
</p>

### Option 2: command line

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/latest/download/install.sh | DEEPFALL_LANG=en sh
```

The installer checks the release package and installs the dedicated DSH host (0.4.0-rc.1) and the plugin, plus a Node.js runtime used only by Deepfall if Node is missing. Then it puts `Deepfall.app` in `~/Applications` and opens it. It needs access to GitHub, npm and DeepSeek, plus nodejs.org when Node is missing. Without `DEEPFALL_LANG=en` it speaks Chinese. Running the same command again reinstalls.

### Windows

For 64-bit (x64) PCs with Windows 10 or 11. It installs for the current user only.

1. Open the [latest release page](https://github.com/kingcharleslzy-ai/deepfall/releases/latest) and download **`Deepfall-Setup-win-x64.exe`**. If you would rather not install, get the portable `DeepfallApp-win-Portable.zip`, unzip it and run the `Deepfall.exe` inside.
2. Double-click it. The installer has no commercial Windows code-signing certificate for now, so the first run may show “Windows protected your PC”: click **More info → Run anyway**.
3. A Deepfall icon appears in the notification area and Bluebell on the desktop. Press <kbd>Alt</kbd> + <kbd>Space</kbd> or click Bluebell to talk or type. Click the tray icon or right-click Bluebell for the menu.

The first time it opens, it downloads about 173 MB, usually in a few minutes: the Node.js runtime and DeepSeek's official background engine, at the versions this release was tested with. The Model page in Settings shows the progress and can cancel it. After a dropped connection, press **Retry** to carry on where it stopped. You can save your key meanwhile.

Both live in `%LOCALAPPDATA%\Deepfall\Runtime`, and the portable build shares them. Upgrading Deepfall downloads nothing again while the engine stays the same; when the engine moves on, the new one is installed first and the old set is then removed by itself. Uninstalling Deepfall leaves that folder; delete it by hand (about 630 MB) if you no longer need it. The portable build never adds itself to startup.

How it differs from the Mac: there is no office document conversion engine (“Edit Office files in place” still installs in one click, and Deepfall can always work in the windows of your office apps), the command line is PowerShell, and keys are kept in Windows Credential Manager.

### Got an invite code?

Official packages take an invite code, so you can try GPT 6.2 Sol without a key of your own. Enter it when you first open Deepfall, or later under Settings › Model. The trial comes with a set amount of credit and a daily time limit. During the trial, your screenshots, instructions and voice recordings go through Deepfall's relay on the way to OpenAI. The relay counts usage and doesn't keep any of it. Builds you compile yourself don't have this.

<p align="center">
  <img src="assets/en-setup-invite.png" width="48%" alt="Setup, Invite code page: a box for the code, a Start trial button, and a note that the trial goes through Deepfall's relay server on the way to OpenAI">
</p>

### Connect DeepSeek

Get an API key from the [DeepSeek Platform](https://platform.deepseek.com/api_keys) and paste it in during setup or under Settings › Model. It is stored only after it passes a check, and only in the Mac keychain or Windows Credential Manager. If you already use DSH with an official sign-in or key, you can reuse that with one click in the same place. The command-line installer also takes `--setup-key`:

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/latest/download/install.sh | DEEPFALL_LANG=en sh -s -- --setup-key
```

Never paste a key into the panel's input box.

### Switch to GPT, Gemini or Kimi

Choose a company under Settings › Model, paste its key and click **Check and save**. A new key takes effect once the background restarts: on the Mac click **Restart now**, on Windows it restarts by itself. You can keep a key for each and switch with one click from then on, without another restart. Switching starts a new conversation.

| Model | Where the key comes from | Who recognizes speech |
| --- | --- | --- |
| DeepSeek (default) | [DeepSeek Platform](https://platform.deepseek.com/api_keys), or your everyday DSH sign-in | DeepSeek |
| GPT | [OpenAI Platform](https://platform.openai.com/api-keys). A ChatGPT subscription does not include a key; create one separately | GPT |
| Gemini | [Google AI Studio](https://aistudio.google.com/apikey) | Gemini |
| Kimi | The Kimi membership page. Keys from [mainland China](https://www.kimi.com/code/console) and [international](https://www.kimi.ai/code/console) accounts are not interchangeable | DeepSeek; without DeepSeek connected, you type |

Screenshots and instructions go only to the company you picked, voice recordings to the one that recognizes them, and an error never moves you to another one. Usage is billed to your own account. Web search is only there with DeepSeek; the other three open web pages directly.

What each company may do with your screenshots and instructions is up to its own terms:

- **OpenAI** does [not train on API data](https://developers.openai.com/api/docs/guides/your-data) unless you opt in.
- **Google** does not use them to improve its products when the key has billing turned on. With a free-tier key [it does, and people may review them](https://ai.google.dev/gemini-api/terms). In the European Economic Area, Switzerland and the UK, Google requires apps like this one to use keys with billing turned on.
- **Kimi**'s membership terms let it use them to train and improve its models, for both [mainland China](https://www.kimi.com/user/agreement/modelUse) and [international](https://www.kimi.ai/user/agreement/modelUse) accounts.
- **DeepSeek**'s [privacy policy](https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html) lets it use them to train and improve its models. The [Chinese version](https://cdn.deepseek.com/policies/zh-CN/deepseek-privacy-policy.html) adds that identifying details are removed first.

### Use an address of your own

If none of the four is what you want, enter your own: a model from another provider, or one running on your computer. Pick **Custom** under Settings › Model, or, the first time you open Deepfall, click **None of these? Enter your own address** at the bottom of the page where you connect a model.

**Check the model first.** It needs all three of these:

- an API compatible with OpenAI's;
- image input, because Deepfall works by looking at the screen;
- tool calling, or it cannot click or type anything.

**Then fill in three boxes:**

| Box | What to enter |
| --- | --- |
| Address | Exactly what your provider gives, usually ending in `/v1`. Addresses on the internet must be `https`; on this computer or your local network `http` works too |
| Model name | Exactly as your provider writes it |
| API key | The one your provider gave you. Leave it empty for a model on your own computer that has none |

**Test and save** sends **a few very small real requests** to see whether the model calls tools and can read a picture. They are billed at your provider's prices. Only an address that passes is saved, in the Mac keychain or Windows Credential Manager; the background then restarts by itself and the current conversation ends. If it doesn't pass, Deepfall says which step failed. It keeps one address at a time, and a new address needs its key entered again.

Before you use it:

- **Your screenshots and instructions go to the address you enter.** What happens to them there is up to its own terms, so make sure you trust it. The key goes only to that address, and an error never moves you to another company.
- **It doesn't handle voice.** With DeepSeek connected, your recordings go to DeepSeek to be turned into text. Without DeepSeek connected, you type; talking doesn't work.
- **There is no web search.** Deepfall opens web pages directly instead.
- **Passing the test doesn't mean every task will go well.** So far we've only tried this with one real service, DeepSeek's own API on a Mac. It wrote a document and read the screen. We haven't tried other providers or models running on your own computer yet. Please [tell us](https://github.com/kingcharleslzy-ai/deepfall/issues/new) if something goes wrong. Deepfall assumes a 128K context window; with a smaller one, longer tasks may fail.

### Permissions

Setup takes you to System Settings to grant **DSH Computer Use** Accessibility and Screen Recording, and each turns green once allowed. DSH Computer Use is DeepSeek's official helper, which reads the screen and clicks for Deepfall. **Deepfall** asks for the microphone separately; typing works without it. You can check them any time under Settings › Permissions.

### Upgrading from an earlier version

From 0.17.0 on, Deepfall installed from the `.dmg` updates itself: a new version asks you, and one click on **Install Update** does it.

On 0.16.x or earlier, upgrade by hand this once. Download the new `.dmg` from the [latest release page](https://github.com/kingcharleslzy-ai/deepfall/releases/latest), drag `Deepfall` into Applications to replace the old one, then **open the new app once**. It upgrades the background plugin by itself and keeps your DeepSeek account, custom folders, start-at-login switch and preferences. A Deepfall from before the English interface stays in Chinese; see [Language](#language) to change it.

<details>
<summary><strong>Manual install, building from source and other paths</strong></summary>

- **Manual download**　From the [latest release page](https://github.com/kingcharleslzy-ai/deepfall/releases/latest), download `install.sh`, `SHA256SUMS` and `dsh-flash-control-<version>.tgz` into one directory and run `sh install.sh --tgz dsh-flash-control-<version>.tgz` (put the version you downloaded in place of `<version>`, for example `0.26.0`). The script checks the package against `SHA256SUMS` first.
- **A specific version**　`DEEPFALL_VERSION=x.y.z sh install.sh` installs one release. Without it, the latest release is installed.
- **Build from source**　You need an Xcode toolchain with a macOS 15.4 or newer SDK. In the source directory run `npm ci && npm run build && npm pack`, which writes `dsh-flash-control-<version>.tgz`, then `sh packaging/install.sh --tgz dsh-flash-control-<version>.tgz`. To build your own `.dmg`, run `sh packaging/build-dmg.sh`.
- **English messages**　Put `DEEPFALL_LANG=en` in front of `sh` in any of these commands.
- **Other paths**　`DEEPFALL_HOME`, `DEEPFALL_HOST`, `DAILY_DSH_HOME` and `DEEPFALL_NODE_DIR` override the data directory, the host directory, the everyday DSH directory and the directory that holds node.
- **Download source**　Set `DEEPFALL_MIRROR=official` or `DEEPFALL_MIRROR=npmmirror` before opening to pick which one is tried first; the other still backs it up.

</details>

## Everyday controls

| You want to | Do this |
| --- | --- |
| Speak an instruction | Press <kbd>⌥</kbd> + <kbd>Space</kbd> and talk. |
| Type an instruction | Click the panel (or Bluebell), choose **Show panel** in the menu, or double-click Deepfall in Applications. |
| Change your mind midway | Say or send another line. The task is not canceled. |
| Step in yourself | Normally, using other apps won’t interrupt Deepfall. Click or type in the app Deepfall is using. While Deepfall borrows your mouse, moving it anywhere pauses the task. After 3 idle seconds Deepfall checks the window again. If you step in repeatedly, it waits longer and eventually waits for you to click Continue. |
| Bring back a sent line | Press <kbd>↑</kbd> or <kbd>↓</kbd> in the input box. This covers the current conversation only and is cleared when a new one starts. |
| Send a favorite in one go | Save it as a named quick action in Settings, then pick it from Quick actions in the menu, or type or say its name. |
| Stop for good | Click **Stop** on the panel, or say “stop”, “cancel” or “never mind” and nothing else. “Stop the timer” is a new instruction, not a stop. <kbd>Esc</kbd> will not end the task. |
| Watch the code it writes | Click the small arrow on the panel. To open it every time, turn it on in Settings › Experience. |
| Hide the panel and turn the mic off | Press the shortcut again, or click the × at the top left. Work continues. |
| Turn the mic off but keep the panel | Click the microphone icon on the right of the panel. |
| Start over with a clean context | Choose **Restart background service** in the menu. The first line after ten idle minutes also starts a new conversation. |
| Change settings | **Settings…** in the menu (<kbd>⌘</kbd> + <kbd>,</kbd>). |
| Check for a new version | The `.dmg` app checks on its own; you can also press **Check for updates** under Settings › About & uninstall. Installs from the terminal or npm open the release page instead. |
| Quit completely | **Quit Deepfall** in the menu. The background process quits too and is not restarted behind your back. |

### Language

Deepfall speaks English and Chinese. A new install follows your system: Chinese when that is your first language in System Settings (or in Windows), English otherwise. One from before the English interface stays in Chinese after the upgrade until you change it. To choose yourself, open Settings and pick one in the **语言 / Language** row of the first page, General & wake (常规与唤醒 in Chinese). It switches at once, and a running task carries on.

With the English interface, ask in German and it answers in German. With the Chinese one, it answers in Chinese. “Stop”, “open …” and, on the Mac, “remember …” work in both languages, whatever the interface is set to.

### Custom wake shortcut

Settings › General & wake offers five presets: <kbd>⌥</kbd> Space (default), <kbd>⌃</kbd><kbd>⌥</kbd> Space, <kbd>⌘</kbd><kbd>⇧</kbd> Space, <kbd>⌃</kbd><kbd>⌘</kbd> Space and <kbd>⌥</kbd> D. Or click **Record a new shortcut…** and press your own combination (it must include ⌘, ⌃ or ⌥; <kbd>Esc</kbd> cancels). If another app already holds the new combination, the old shortcut stays. **Reset** puts the default back.

### App block list

Add apps you want left alone, such as banking or chat, under Settings › App block list. It applies at once, including to apps the current task already uses. The list starts empty, is stored on your computer and survives restarts. Deepfall never operates its own panel.

### About voice

- The mic is on only while the panel is open and shows Listening. Hiding the panel, clicking the microphone icon or locking the screen turns it off at once.
- Speech is detected on your computer first. Only spoken segments go to DeepSeek (or to GPT or Gemini when you picked one of them) for transcription; with an invite code they reach OpenAI through Deepfall's relay. An address of your own doesn't handle voice, so without DeepSeek connected you type. The text is then handled exactly like typed input. One segment can last about two minutes.
- Speaking during a task counts as a change of instruction. For a long task in a noisy room, hide the panel. The task keeps running.

### Background service and command line

macOS (`launchd`) starts Deepfall's background process at login, through the signed `Deepfall` app, and it survives closing the terminal. It is not restarted after a crash. Starting at login can be switched under Settings › General & wake. The command-line entry is `~/Library/Application Support/Deepfall/home/profiles/deepfall/node_modules/dsh-flash-control/bin/deepfall`:

| Command | What it does |
| --- | --- |
| `deepfall status` | Shows whether the background process, the panel and the computer-use helper are running |
| `deepfall start` / `deepfall stop` | Starts or stops the background process |
| `deepfall uninstall` | Removes the login item |
| `deepfall uninstall --all` | Full uninstall: stops the background process, removes the login item, Deepfall's data folder, the optional office extension and its own keychain item. Your everyday DSH is left alone |

These answer in the language Deepfall is set to; put `DEEPFALL_LANG=en` or `DEEPFALL_LANG=zh` in front to pick the other.

**Uninstall**　The easiest way is Settings › About & uninstall › **Uninstall everything…**: it stops the background process, removes the login item, Deepfall's data, the office extension and its own keychain item, and moves the app to the Trash. From the command line, run `deepfall uninstall --all`, then drag `Deepfall.app` to the Trash.

**Batch edits to office files (optional)**　Click Install next to “Edit Office files in place” under Settings › Experience. It downloads about 40 MB and can be removed any time. Deepfall then edits a named docx, xlsx or pptx directly in the file in one pass; without it, Deepfall works in the app window. It lives in its own Python environment (`~/.local/share/deepfall/office-venv` on the Mac, `%LOCALAPPDATA%\Deepfall\office-venv` on Windows) and never touches the system Python. Set `DEEPFALL_OFFICE_PYTHON` to use another Python.

## Permissions and privacy

- **One consent.** Once macOS grants Accessibility and Screen Recording, Deepfall may read and control any app without asking app by app. Put apps you want left alone on the block list.
- **What goes to the model.** Your instructions, text from app controls, screenshots of target windows and files it reads for you go only to the company you picked, DeepSeek by default, or to the address you entered. With each new instruction, Deepfall first checks the window in front of you. If you name a running app, it checks that app instead. It sends the window text and a screenshot along with your instruction. It skips apps on your blocklist and skips this step entirely if you entered your own API address. With voice, the recordings of spoken segments also go to the company that recognizes them. If you use an invite code, all of this goes through Deepfall's relay on the way to OpenAI. Keep passwords and verification codes out of the panel.
- **What it will not do for you.** Passwords, verification codes, sign-ins and system permission prompts are yours alone. Deleting, paying, sending or installing happens only when your own words say so. It never force quits a desktop app you are using.
- **Desktop, Downloads and Documents.** The first time it needs a file in one of these folders, or saves you a new file in Documents because you didn't say where, macOS may ask on behalf of **Deepfall** and shows why. Setup can also ask for all three at once, if you like. If you say no, Deepfall can't access existing files. New files usually still go to Documents. If they can't, they stay in Deepfall's own data folder. Settings › Permissions leads you to System Settings to turn it back on. It only reads the file you named or the folder you asked it to tidy, and never looks through other folders to test access. If iCloud keeps your Desktop & Documents folders, files saved in Documents are uploaded to your iCloud as well; the same goes for OneDrive on Windows when it backs up Documents.
- **Calendar and Reminders.** The first time it creates a reminder or an event, macOS asks once for Reminders and once for Calendar, on behalf of the **Deepfall** panel. After a refusal it does not ask again; you can change it in System Settings at any time.
- **Two touchpoints with your everyday DSH.** Sign-in: when you choose to reuse it, Deepfall reads the sign-in your everyday DSH has saved in order to reach DeepSeek. With its own API key stored, it uses only that. System permissions: Accessibility and Screen Recording are granted to the official DSH Computer Use helper. Beyond these, the two are unrelated.
- **Update checks.** Only a signed version list is downloaded and nothing about you is sent. With **Check for updates automatically** off, it does not go online to check on its own.
- **Diagnostics stay private.** **Copy diagnostics** in Settings copies only the version, architecture and running state, with no keys, user names or file paths.

> While Deepfall is working, do not run computer-use tasks in your everyday DSH at the same time. One Mac has one keyboard and mouse, and the two would interfere.

## FAQ

**Does it cost anything?**
Deepfall is free and open source. Model calls run on your own account or API key and may incur charges. With an invite code, they use the credit that comes with it.

**Do I need DSH, Node.js or another plugin first?**
No. Setup installs everything it needs, even on a brand-new computer.

**The first install is very slow.**
It downloads the background service, which takes 1–5 minutes depending on your network. If one download source stalls, it switches to another by itself. A background service that is already installed is kept on the next open with nothing downloaded, and if a new one does not install completely, the old one keeps working.

**Is it always listening?**
No. The mic is on only while the panel is open and shows Listening. Non-speech audio is dropped on your computer and never uploaded.

**Why did Deepfall pause when I moved the mouse in another app?**
Check the panel. While Deepfall borrows your mouse and keyboard, it pauses when you use them in any app. Normally it pauses only when you use the same app. If that app is in front, pressing the shortcut to hide the panel counts too. To keep the mouse to yourself, go to Settings › Experience and turn off “Borrow my mouse when background clicks don't work”. It’s on by default. To end the task, click **Stop**.

**Why did my task end after the screen locked or went to sleep?**
Deepfall stops and turns the mic off when the screen locks or sleeps, and does not resume by itself after you unlock. Give the instruction again. Keep the display awake for long tasks.

**The shortcut clashes with another app.**
Pick another preset under Settings › General & wake, or record your own.

**macOS asks for the microphone again after an upgrade.**
From 0.14.0 the app in the `.dmg` is signed with a Developer ID and notarized by Apple. When upgrading from an earlier, locally signed version, macOS may ask once more. Allow it when asked.

**Upgrading from the web plugin (0.8.4 or earlier)?**
End the conversation, quit DSH Web and run `dsh plugin --profile web remove dsh-flash-control` to remove the old plugin, then follow the steps above. The block list is not carried over, so add your apps again.

## Help make it better

[Show us where it got stuck](https://github.com/kingcharleslzy-ai/deepfall/issues/new). The most useful report has an instruction that can be retried, the app and version, the starting screen, the expected result and where the task actually stopped. Remove private content from screenshots; the text from **Copy diagnostics** can be pasted as is. Please read [AGENTS.md](AGENTS.md) before contributing code.

## Credits and licenses

Deepfall is community-maintained and independent of DeepSeek, OpenAI, Google and Kimi. It is inspired by OpenAI Skydive. Thanks to these projects. Their license notices are kept in `third-party/` and apply only to their respective upstream materials:

| Project | What Deepfall borrows | License |
| --- | --- | --- |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | The plugin framework, [Computer Use](https://api-docs.deepseek.com/guides/computer_use/), and the window border and pointer animator shipped with the app | [MIT](third-party/LICENSE.DSH) |
| [Sparkle](https://github.com/sparkle-project/Sparkle) | In-app updates and signature checks for the `.dmg` app | [MIT](third-party/LICENSE.Sparkle) |
| [Freefall](https://github.com/walidboulanouar/freefall) | Ideas for shortcuts and repeated-action feedback, and the settings window layout | [MIT](third-party/LICENSE.Freefall) |
| [Peekaboo](https://github.com/steipete/Peekaboo) | Direct menu invoke, path-based navigation in file dialogs, and restoring the clipboard after a temporary write | [MIT](third-party/LICENSE.Peekaboo) |
| [Cua](https://github.com/trycua/cua) | Menu-bar direct invoke that does nothing when it cannot match | [MIT](third-party/LICENSE.Cua) |
| [pypdf](https://github.com/py-pdf/pypdf) | The library the office extension uses for existing PDFs, 7.4.2 shipped unmodified with the plugin | [BSD-3-Clause](third-party/LICENSE.pypdf) |
| [reportlab](https://www.reportlab.com/opensource/) | The library the office extension uses to make PDFs, 5.2.0 shipped with the plugin without its unused DarkGarden font | [BSD-3-Clause](third-party/LICENSE.reportlab) |
| [charset-normalizer](https://github.com/jawah/charset_normalizer) | A library reportlab needs, 3.5.3 shipped unmodified with the plugin | [MIT](third-party/LICENSE.charset-normalizer) |

The desktop pet Bluebell is original Deepfall artwork under the same MIT license as the code; see [skins/bluebell/LICENSE-ARTWORK](skins/bluebell/LICENSE-ARTWORK).
