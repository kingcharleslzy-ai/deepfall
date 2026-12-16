<p align="center">
  <img src="assets/deepfall.png" width="100%" alt="Deepfall — Computer use with DeepSeek Flash for macOS">
</p>

<p align="center">
  <a href="README.md"><strong>简体中文</strong></a>　·　<a href="#install">Install</a>　·　<a href="https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.8.4">Download 0.8.4</a>　·　<a href="#permissions-and-data">Privacy</a>　·　<a href="https://github.com/kingcharleslzy-ai/deepfall/issues/new">Feedback</a>
</p>

<h2 align="center">Press ⌥ Space. Give your Mac a task.</h2>

<p align="center">
  Type in a small panel at the top of your screen. Watch your apps respond.<br>
  Change the instructions mid-task or stop and take over.
</p>

<p align="center">
  <img src="assets/panel.svg" width="540" alt="The macOS panel takes a request, asks for Calculator access and shows the answer, 456.">
  <br>
  <sub>Actual panel screenshots, illustrative timing　·　<a href="assets/ready.png">Ready</a> → <a href="assets/prompt.png">Ask</a> → <a href="assets/approval.png">Allow</a> → <a href="assets/answer.png">Result</a></sub>
</p>

Deepfall is an independent community plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness). Run DSH Web locally, then use the native macOS panel to give instructions and read replies without switching back to a chat tab. This is an **experimental release**. The panel labels and local command shortcuts are currently in Chinese.

## Try it

| Task | Instruction |
| --- | --- |
| Watch Calculator work | 用计算器算 38 × 12，读回结果，不看历史。 |
| Switch dictionaries | In Dictionary, select the English–Chinese dictionary, look up “lighthouse” and leave the result on screen. |
| Stop before creating anything | In Grapher’s New Graph window, switch to 3D, select Spherical System and stop before creating the graph. |

The first example asks Calculator to multiply 38 by 12 and read the display. It clears the current value. Use standard mode with unit conversion off. For the other examples, enable the dictionary or open the New Graph window first. Start with a window that contains no private data.

**Change your mind**　Click **改口** or press the shortcut again while a task runs. Wait for the previous task to pause, then give new instructions. **停止** stops the task. Esc dismisses the editor. Stopping does not undo completed actions.

## Install

Use macOS 15.4 or later, [Node.js](https://nodejs.org/) 24.22.3 through 24.x or 26.13.1 and above, pnpm, and DSH Web. This build targets `@deepseek-ai/dsh@0.3.0-rc.2`. The panel includes both Apple Silicon and Intel binaries. Desktop operation has been tested on Apple Silicon only.

**1. Set up DSH**　Skip this step if you already have the matching CLI and pnpm.

```sh
npm install --global @deepseek-ai/dsh@0.3.0-rc.2 pnpm@11.25.0
```

**2. Download, verify and install**　Quit any running DSH Web instance first. Keep the downloaded archive in place. DSH references the local file.

```sh
dir="$HOME/.local/share/deepfall"
pkg="dsh-flash-control-0.8.4.tgz"
url="https://github.com/kingcharleslzy-ai/deepfall/releases/download/v0.8.4"
mkdir -p "$dir" && (
  cd "$dir" &&
  curl -fL "$url/$pkg" -o "$pkg" &&
  echo "dc05e481cd23dbaef89e2dce0e2e915c75cb5c6549fd5998b206ecf331699f12  $pkg" | shasum -a 256 -c - &&
  dsh plugin --profile web add "$PWD/$pkg"
) && dsh web
```

**3. Enable Computer Use**　Configure an official DeepSeek account or API key in DSH Web. Flash must accept image input. Enable Computer Use (自动电脑操作) in Plugins. In Deepfall settings, click **检查权限** to request Accessibility and Screen Recording, then **重新检查** to refresh.

**4. Open the panel**　Keep DSH Web running. Press <kbd>⌥</kbd> + <kbd>Space</kbd> or click Deepfall at the top of the screen. Return sends, Shift + Return inserts a line break. If the shortcut is taken, try Control + Option + Space or **唤出 Deepfall** in settings.

<details>
<summary><strong>Troubleshooting, source builds and removal</strong></summary>

- **Missing panel**　Run `dsh plugin --profile web list --depth 0` and look for `dsh-flash-control`. Confirm DSH Web is running on your Mac.
- **Model configuration**　Use the official endpoint. Leave session titles and summaries on the current model. Third-party gateways are unsupported.
- **Permissions**　Restart the component macOS names if prompted, then recheck permissions. The panel is ad hoc signed and has not been notarized by Apple. If macOS blocks the prebuilt panel, you can build from source.

Use an Xcode toolchain with a macOS 15.4 or newer SDK. From the source directory, run the following commands and keep the resulting archive in place.

```sh
npm ci
npm run build
npm pack
dsh plugin --profile web add "$PWD/dsh-flash-control-0.8.4.tgz"
dsh web
```

To uninstall, end the panel session, quit DSH Web and run this command.

```sh
dsh plugin --profile web remove dsh-flash-control
```

</details>

## Permissions and data

- Check the app name before approving a request. By default, Deepfall asks for access as needed. **本次对话宽松模式** allows new apps for the current session without individual prompts. Previously denied apps and system input remain subject to their own permissions.
- Turning this mode off restores prompts for new apps. Choose **结束对话** to end the panel session. To revoke a saved permission, select **再次询问** next to the app in DSH.
- DSH handles model requests. Instructions, text from app controls and screenshots of target windows may be sent to DeepSeek. Keep passwords and verification codes out of the panel. For consequential actions, ask Deepfall to stop before saving, sending or deleting.

## Under the hood

Some calculator, app-launch and TextEdit requests have [local shortcuts](src/instant.ts). For longer unfamiliar tasks, the [controller](src/control.ts) can ask Flash for a draft plan while DSH discovers apps or reads a window. The draft costs one additional model request. Execution never waits for it.

Flash can group actions in a short [native DSH Computer Use program](https://api-docs.deepseek.com/guides/computer_use/). The plugin checks window focus and can flag revisited control states. Batching is opportunistic. Deepfall does not automatically search the web for instructions.

**What worked in a small hands-on run**　On one Mac, Deepfall reached the requested end state in Automator, Dictionary, Grapher and LibreOffice Writer. In a separate three-word lookup, Back failed to return to the second word. Deepfall reported the failure. Background clicks, window changes and response times can still be inconsistent.

## Share a task

[Show us where it got stuck](https://github.com/kingcharleslzy-ai/deepfall/issues/new). A useful report includes the exact instruction, app and version, starting screen, expected result and where the task actually stopped. Remove private content from screenshots.

Deepfall is independent of DeepSeek and OpenAI. Thanks to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) for the plugin and Computer Use infrastructure, and [Freefall](https://github.com/walidboulanouar/freefall) for ideas on shortcuts and repeated-action feedback. The [DSH](third-party/LICENSE.DSH) and [Freefall](third-party/LICENSE.Freefall) notices apply to their respective upstream materials.
