# Deepfall changelog

[简体中文](CHANGELOG.md)　·　[Back to the README](README.en.md)　·　[Download the latest](https://github.com/kingcharleslzy-ai/deepfall/releases/latest)

What changed for people using Deepfall, newest first. The date under each heading is the release date (UTC), and the link next to it is that release's page with its installers. Versions before 0.14.0 are on the [releases page](https://github.com/kingcharleslzy-ai/deepfall/releases).

## What's new in 0.30.0

<sub>2026-12-31 · [v0.30.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.30.0)</sub>

- **No more false “app quit” notices for unlisted Mac apps.** After acting on a menu-bar app or other app absent from the regular running list, Deepfall now checks the existing handle directly and only reports an exit when macOS confirms the app is gone.
- **Failed or timed-out shell commands no longer show as done.** When a foreground command on Mac or PowerShell on Windows exits non-zero, times out, aborts or hits a sandbox block, the step trace marks it unfinished instead of showing a checkmark.
- **Long window summaries keep more helpful text.** When space allows, Deepfall retains sidebar and list-cell text along with nearby labels for pop-up controls (prioritizing repeated values while skipping sensitive fields).
- **Mac post-action read-back keeps focus current.** When the control tree has not changed or falls back from an empty window, Deepfall reports the current focus position without leaking sensitive fields or selected text instead of leaving a stale focus line behind.
- **No duplicate request when a retry waits past the first-token deadline.** If a busy model retries after backoff, Deepfall reuses that retry instead of discarding it and sending another request.
- **Selecting an already-running app skips an extra listing check** so another app launching at the same time does not accidentally pull the target window forward.

## What's new in 0.29.0

<sub>2026-12-29 · [v0.29.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.29.0)</sub>

- **Choose Bluebell or the minimal bar during setup.** Type, follow progress and read short replies on one line. Select **More** for long text. Right-click Bluebell or open the menu to switch looks, open Settings or save a “Didn't work” report.
- **Hold the microphone to draft a message.** With the input empty, hold to speak and release to see the transcript. Edit it before pressing Send. A tap still starts continuous listening and sends each sentence after a pause.
- **Choose a trial model.** GPT-6.2 Sol is the default. GPT-6.3 Astra uses the same credit and time limits. Usage determines the charge, and Astra uses credit faster. Switch without redeeming another code.
- **Change course or stop.** A correction continues the task. After Stop, the next instruction starts a new task. If the trial explicitly rejects a request before work begins, the next request omits that instruction and its window preview.
- **Choose what to remove.** Standard uninstall keeps local data. Uninstall everything also removes the dedicated runtime, Office support, keys, trial credentials, settings and records, including screenshots. Your documents stay. On Windows, clearing local data from a portable copy affects both copies because they share data. It leaves the installed app and its startup setting in place. Delete the portable folder yourself.

## What's new in 0.28.0

<sub>2026-12-29 · [v0.28.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.28.0)</sub>

- **Guide mode comes to Windows.** Right-click Bluebell or the tray icon and choose “Guide mode, just this once”. Deepfall points, you click.
- **Save one task at a time.** After a task ends, click “Didn't work” to save its steps and screenshots on your computer. Nothing in the report is sent automatically. Check screenshots for private information before sharing.
- **New prompts are available through the arrow keys while the panel is running.** In the default data folder, temporary screenshots and oversized tool results are cleared when the conversation ends, after ten idle minutes or at the next launch. Older text caches, old system temporary files, previous Windows input history and files in custom data folders are left in place.
- **On Mac, Deepfall skips local text recognition on screenshots.** It can still read text from window controls.
- **Enter an invite code during setup.** Official builds show the option regardless of your system region. You can skip it and choose Trial under Settings › Model later. The service determines trial availability.

## What's new in 0.27.0

<sub>2026-12-29 · [v0.27.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.27.0)</sub>

- **Office tools install automatically.** Deepfall downloads about 40 MB in the background. Your current conversation continues uninterrupted. The tools are ready for your next conversation. You can edit Word, Excel and PowerPoint files and read PDFs without installing the tools yourself. Uninstall them under Settings › Experience and they’ll stay off.
- **Deepfall sees confirmation dialogs as they appear.** On Mac and Windows, it used to take an extra step or two to notice a prompt asking whether to save a file or keep its format.
- **Stop works while your system is asking for folder access.** Click Stop to end the task immediately.
- **Edits go into the file you name.** Deepfall saves a copy only if you ask for one.
- **On Mac, you can name an app in English.** Deepfall can find the right window before it starts.
- **Setup takes one less step.** There’s no separate Office tools screen.

## What's new in 0.26.0

<sub>2026-12-28 · [v0.26.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.26.0)</sub>

- **Everyday tasks are faster on the Mac.** DeepSeek now defaults to Auto: it thinks through the first step of each task, then acts directly. If the task runs long or gets stuck, it thinks through every remaining step. If you’ve already chosen a thinking level, your choice stays in place. Otherwise, you’ll get Auto when you update. On Windows, the default changes from Off to Auto. To change it, go to Settings › Experience on Mac or Settings › Model on Windows. Only the built-in DeepSeek option offers Auto. GPT, Gemini and Kimi still default to Low.
- **Fewer clicks for file tasks.** Deepfall now uses commands to organize, rename, zip or batch-edit files and a text editing tool for individual changes. Files you’re working on stay in the app. We ran five of these tasks on 0.26.0 and 0.25.0, once or twice each: organizing a folder, editing one detail in a text file, zipping, unzipping, and replacing text in several files before renaming them. Total time fell from 143 to 43 seconds on one Windows PC and from 144 to 67 seconds on one Mac virtual machine. Times vary by computer and network.
- **No more repeated requests to work in other folders.** Commands and text edits use the permission you already gave Deepfall. It still won’t open or control apps on your blocklist, and if your system asks for folder access, you decide.
- **Quicker access to pop-ups on Windows.** When a pop-up, confirmation dialog or menu appears, Deepfall reads its contents directly without having to find it again. If several windows open at once and the target is unclear, Deepfall lists them first.
- **Deepfall checks the window before it starts.** With a built-in model, each new instruction can send the text and a screenshot of the window in front of you to your chosen model, even if you didn’t mention the screen. If you name a running app, Deepfall looks there. For a follow-up, it prefers the app it last worked in. It skips apps on your blocklist.
- **A word that happens to be an app’s name no longer launches it.** For example, “Find my invoices on the desktop” no longer opens Find My on your Mac.
- **A garbled Chinese filename doesn’t mean a damaged file.** When a command shows garbled text, Deepfall reminds the AI to try another encoding instead of trying to repair the file.
- **Fixed an occasional six-second delay on Windows** when Deepfall read the whole window again after an edit.

## What's new in 0.25.0

<sub>2026-12-27 · [v0.25.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.25.0)</sub>

- **Deepfall can borrow your mouse when background clicks fail.** First it brings the window to the front and tries again. If that still fails, it can borrow your mouse and keyboard. The panel tells you when. Move the mouse, scroll or type in any app and Deepfall pauses. After a few idle seconds it checks the window again. This is on by default for new installs and upgrades. You can turn it off in Settings › Experience.
- **Deepfall now uses DSH 0.4 to control your computer.** The first time you upgrade to this version, Deepfall downloads about 68 MB more on Mac or 131 MB more on Windows. It installs the new engine for you. After you upgrade, macOS will ask once more if DSH Computer Use can see your screen. Click **Allow**.

## What's new in 0.24.0

<sub>2026-12-27 · [v0.24.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.24.0)</sub>

- **Quitting Deepfall no longer closes the apps it opened (Windows).** Until now, when Deepfall quit, updated or restarted its background service, those apps closed with it and unsaved work was lost. **This update still has to close the old version, so save your work in those apps before you install.**
- **A new file you didn't say where to save now goes to your Documents folder.** That includes a document made inside an app. The answer usually gives the file's name and where it is; if something is missing, look in Documents. A file that already has that name is never replaced; the new one gets another name. We got this wrong before. On the Mac these files sat in the system's temporary folder: a restart deleted them, and so did macOS itself once they had been left alone for more than three days. On Windows they were not lost, but buried in Deepfall's own data folder and hard to find.
- **Finding files made earlier.** On the Mac, a file made in the last three days is still there if you haven't restarted since: press ⇧⌘G in Finder, enter `/tmp/deepfall-cwd` and move what you want to another folder. After a restart, or if it is older, macOS has most likely deleted it and it can't be brought back. On Windows they are all still there: open File Explorer and enter `%LOCALAPPDATA%\Deepfall\Data\cwd` in the address bar.
- **When it saves to Documents, macOS may ask you first (Mac).** The question is about the files already in there. If you say no, Deepfall can't touch those, and the work still goes on: a new file usually ends up in Documents all the same. If it can't, it stays in Deepfall's own data folder, where a restart doesn't delete it but **Uninstall everything…** does. Take your time with the question: the task waits for you. That step used to be cut off after 15 seconds.
- **If you use iCloud or OneDrive, keep this in mind.** When iCloud keeps your Desktop & Documents folders, or OneDrive backs up Documents, new files saved there are uploaded too. If you don't want that, name another folder when you ask.
- **You can enter an API address of your own: another provider's model, or one running on your computer (Mac and Windows).** Pick **Custom** under Settings › Model and fill in the address, the model name and the key. The API has to be compatible with OpenAI's, and the model has to take images and call tools. Enter the address exactly as your provider gives it. You can do it the first time you open Deepfall too: the page where you connect a model has a new line at the bottom, **None of these? Enter your own address**. The [README](README.en.md#use-an-address-of-your-own) explains each box.
- **It is tested before it is saved.** **Test and save** sends a few very small real requests, billed at your provider's prices. If something is wrong, it says what: the address doesn't open, the key isn't accepted, there is no such model, it can't read images, or it can't call tools.
- **Your screenshots and instructions go to the address you enter.** What happens to them there is up to its own terms. The key goes only to that address and has to be entered again for a new one. An address of your own doesn't handle voice: with DeepSeek connected, your recordings go to DeepSeek; without it, you type and can't talk.
- **So far we have run this for real with one service only: DeepSeek's own API, entered by hand on a Mac.** It wrote a document and read the screen without trouble. Other providers, models running on your own computer, and Windows have only been tried against a stand-in we built. Passing the test doesn't mean every task will go well. If something goes wrong, please [tell us](https://github.com/kingcharleslzy-ai/deepfall/issues/new).
- **When a switch to another model is refused, what you say right after no longer goes to the old company.** A switch can be refused while a task has not quite stopped. Your recording was still sent to the old company then; now Deepfall tells you that nothing was switched and nothing was sent.
- **A model that could not be switched to is no longer switched to by itself after a restart (Mac).**
- **When an app's window doesn't come to the front, Deepfall tries once more (Windows).** Before, that alone failed the step.
- **Uninstall everything… now removes the optional office extension too (Mac).** It used to leave about 122 MB behind.
- **What an uninstall leaves behind is spelled out (Windows).** Saved keys stay in Windows Credential Manager; if you don't want that, delete them under Settings › Model before uninstalling. The About page now says so.
- **If a permission is on but still shows gray, Settings tells you where to restart the background service (Mac).** That page used to say a restart was never needed, which was wrong. In setup, **Restart background service** can also be clicked again after half a minute when nothing came of it.
- **After you change the language, a message such as “wrong key” no longer stays in the old one (Mac).**
- **The welcome page, the notes and the microphone prompt are now accurate about who gets what.** They count an address of your own, and the welcome page says that what Deepfall reads goes to the model too.
- **Coming from 0.23.0, no background component has changed, so nothing is downloaded again.** From an earlier version, the Mac usually fetches a few MB, and Windows downloads the whole runtime again, so the first start takes longer.

## What's new in 0.23.0

<sub>2026-12-26 · [v0.23.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.23.0)</sub>

- **Pick your model: DeepSeek, GPT, Gemini or Kimi.** Choose one under Settings › Model and add your own key. You can keep a key for each and switch without restarting; to drop one, click **Delete key** on the same page. If you change nothing after the upgrade, it is still DeepSeek.
- **Which one to pick: DeepSeek to spend less, GPT to go faster.** On a Mac, we gave three of them the same 12 tasks, twice each, all with thinking on low. DeepSeek finished 24 of 24, GPT 20 and Gemini 22. The median time for a task was 54 seconds with GPT, 104 with Gemini and 135 with DeepSeek. The average cost was about $0.025 with DeepSeek, $0.083 with GPT and $0.149 with Gemini; the DeepSeek figure is at its normal price, and at peak hours it costs twice as much, still the least. With only 12 tasks, the difference in how many were finished may just be luck.
- **Kimi has not been tried for real yet.** It is built to Kimi's official interface, but we have not run a whole task with a real key. If something goes wrong, please [tell us](https://github.com/kingcharleslzy-ai/deepfall/issues/new).
- **Where the keys come from.** GPT takes a key from the OpenAI platform; a ChatGPT subscription does not include one, so create it separately. Gemini takes a key from Google AI Studio. Kimi takes the key that comes with a Kimi membership, with mainland China and international accounts chosen separately. Usage is billed to your own account.
- **Screenshots and instructions go only to the one you picked.** An error never moves you to another company. Speech still being recognized when you switch is dropped, never handed to the new one. Keys are kept only in the Keychain (Mac) or Credential Manager (Windows).
- **Thinking levels follow the model.** GPT and Gemini have low, medium and high; Kimi has low and high; none of the three can be switched off. A level you picked before is kept, and a model without it uses the nearest one it has. Windows can now set the level too, under Settings › Model; with DeepSeek it stays off by default.
- **Speech is recognized by the company you picked:** GPT's recognizer with GPT, Gemini's with Gemini. Kimi has none and borrows DeepSeek's; without DeepSeek connected, you type.
- **Web search is only there with DeepSeek.** The other three do without that tool: they open web pages directly or search in your browser.
- **Deepfall speaks English now, on the Mac and on Windows.** Setup, settings, menus, the bar, error messages and what the system asks you are all in English. A new install follows your system: Chinese when that is your first language, English otherwise. Coming from an earlier version, Deepfall stays in Chinese; to switch, open **设置…** (Settings) and pick English in the “语言 / Language” row of the first page. It changes at once and a running task carries on.
- **It answers in the language you speak.** With the English interface, ask in German and the progress and the answer come in German. In English you can also say “stop”, “cancel” or “never mind” to stop, “open …” or “switch to …” for an app, and on the Mac “remember …” to save a note, whichever language the interface is in.
- **Longer names and notes in English (Mac).** A quick action's name can have 24 letters, a note 120 and the whole notebook 800. Chinese characters count double, so nothing changes for text in Chinese.
- **The installer speaks English too** if you put `DEEPFALL_LANG=en` in front of `sh`; the command is in the [README](README.en.md#option-2-command-line).
- **Got an invite code? Try Deepfall without a key of your own (official packages).** Enter it the first time you open Deepfall and you are on GPT 6.2 Sol right away, with the key step skipped. No code? Click **Use my own key** and add yours as usual. Under Settings › Model you can also enter a code, see what is left and leave the trial at any time. The trial comes with a set amount of credit and a daily time limit. During the trial, your screenshots, instructions and voice recordings go through Deepfall's relay on the way to OpenAI. It isn't available where OpenAI isn't, including mainland China, Hong Kong and Macau.
- **When something is refused, Deepfall says by whom and why.** A wrong key, a used-up balance or allowance and an unsupported region are each named, with where to go. When a company asks for fewer requests, Deepfall waits as long as it says, up to a minute, and carries on instead of failing; for a longer wait it tells you how long. When a step is too large for the model to take, it says that too. When the network cannot reach the company, Deepfall tells you at once, keeps trying for half a minute or so at most, then stops and names the company; one that was reached but went silent gets its own message.
- **Changing the model or the thinking level, or starting a new conversation, no longer says “已暂停” (paused) when nothing is running.** With a task running it still does.
- **A request sent while you switch the model or the thinking level uses the new choice.** Before, it could still run on the old one. A request that was not started goes back to the input box instead of getting lost, and if the task at hand has not settled, nothing is switched and Deepfall tells you.
- **When an input box does not take a paste, the model is told to type instead (Mac).** Before, it had to find that out by itself, a step or two later.
- **Deepfall can open an app that is running with no window open (Mac).** Finder with only the desktop showing is the usual case. It used to wait a few seconds and then fail.
- **DeepSeek requests and recordings only go to the official address.** A `DEEPSEEK_BASE_URL` set for other software no longer affects Deepfall.
- **Links and buttons in Settings keep the right colors after switching between light and dark (Windows).** Before, only a restart brought them back.
- **An empty input box no longer holds back an update (Mac).** Coming from 0.22.0, you may still run into this once: if Deepfall keeps saying “手上这件做完我就自动升级” (I will upgrade once this is done) after you click **安装更新** (Install Update), press <kbd>Esc</kbd> to close the input box and the update goes on. From this version it no longer happens.
- **Uninstalling completely now moves the app to the Trash (Mac).** The confirmation always said so, but the app stayed where it was.
- **This upgrade updates one small background component.** On the Mac that is usually a few MB; on Windows the whole runtime is downloaded again, so the first start takes longer.

## What's new in 0.22.0

<sub>2026-12-23 · [v0.22.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.22.0)</sub>

- **Bluebell and the bar come in three sizes, on the Mac and on Windows.** Settings › Experience has two new rows: small, standard or large for the pet, and compact, standard or roomy for the bar. A click changes it at once and it is remembered after a restart. Peekaboo, head pats and the bar opening beside her work at every size. Until you choose, everything stays at standard, the same size as before.
- **PDFs, directly.** With the “office documents in place” extension, Deepfall now reads and merges existing PDFs and creates new ones. The libraries come with Deepfall, so they work right after the upgrade with nothing more to download. A new Chinese PDF carries its font inside the file, so it looks the same on another computer.
- **Files can be dragged into another window or app (Mac).** For example, a picture from Finder into a drawing app. The windows need not be next to each other, and they go back to where they were. Two kinds still do not work: pictures and links cannot be dragged out of a web page while the browser is in the background, and a selected piece of text cannot be dragged.
- **Pop-up menus and drop-down lists take the keyboard (Mac).** With a long list, typing and arrow keys used to be held back, so nothing could be picked.
- **A value filled in is really saved (Mac).** In some apps only the field on screen changed, and the saved file still held the old value. Filling in only writes the text: it does not press Return or click a confirm button.
- **Finding a folder in the system Save and Open panels is steadier (Mac).** Deepfall sometimes failed to recognize the “Go to Folder” box it had just opened and stopped halfway.
- **Text is less likely to land in the wrong window (Mac).** When it types into a particular window, Deepfall first asks the app which window has the cursor, and stops to check again if it is another one. A window that was just opened can be typed into right away.
- **When a click also closes the window, Deepfall still sees the result.** Before, that step showed nothing and it took one more step to look again.
- **The fill-in card of a quick action stays inside the screen (Mac).** With Bluebell in the bottom right corner, the **取消** (Cancel) and **发送** (Send) buttons at the right of the card used to be cut off.
- **Quitting or upgrading right after opening no longer hangs (Mac).** Quitting just after a start could leave the background running with a stray panel, and installing a new version just after a start could sit for 5 seconds. Both are fixed. One change comes with it: a configuration file edited by hand now takes effect after Deepfall restarts; the switches in the settings window still apply at once.
- **One unreadable file no longer sinks the task.** A file read with no result after 15 seconds is given up and the task goes on another way. Waiting for you to answer a system permission prompt does not count.
- **The thinking level is now 低 (low) by default (Mac).** Complex tasks are more likely to be finished, with less trial and error; simple ones, such as opening an app or changing a setting, may take a few seconds longer. If you never picked a level under Settings › Experience, the upgrade moves you to low; a level you picked yourself stays, 关闭 (off) included. For more speed you can go back to off at any time. On low, the step notes in the bar stay in Chinese, and each step may think for up to 60 seconds instead of 30.
- **Windows opens sooner after an upgrade.** When an upgrade brings a new engine, the old runtime is removed in the background instead of making you wait for it.
- **Upgrading on the Mac clears out the old Node.js.** Once the new version is in place, the earlier Node.js it left behind (about 220 MB) is removed.
- **The downloads are 2 to 3 MB larger,** mostly the PDF libraries: about 12.4 MB for the Mac, about 22 MB for Windows and about 14 MB for the portable build.
- **Upgrading from 0.21.0 or earlier (Mac):** it finds the new version by itself; click **安装更新** (Install update) once in the prompt, and your account and settings stay as they are.

## What's new in 0.21.0

<sub>2026-12-21 · [v0.21.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.21.0)</sub>

- **The Windows installer is over 91% smaller.** It drops from about 243 MB to about 20 MB, and the portable build from about 235 MB to about 12 MB. The runtime (Node.js and DeepSeek's official background engine, about 173 MB) is now fetched the first time it opens; the DeepSeek account page in settings shows the progress and can cancel it, and **重试** (Retry) carries on after a dropped connection. Once installed it opens at once even offline. Bluebell's built-in animations are decoded by one small library, with the same 21 moves as 0.20.0. When an upgrade brings a new engine, the new one is installed first and the old runtime set (about 600 MB) is then removed, so upgrades no longer pile up. The first run may still show “Windows protected your PC”: click More info → Run anyway.
- **Installs in mainland China without a proxy, on the Mac and on Windows.** It tries the official registry and a public mirror in China (npmmirror) for a few seconds each and downloads from the faster one; if one stalls it switches to the other, and every file is checked against the locked list, so it matches the official registry exactly. To choose which one goes first, set `DEEPFALL_MIRROR=npmmirror` or `DEEPFALL_MIRROR=official` before opening Deepfall; the other one still backs it up. A background that is already installed is reused as it is, and an incomplete new one never replaces a working old one.
- **One-click “office documents in place (Word / Excel / PPT)”.** The card is under Settings › Experience › Optional extensions on the Mac and on Windows, and onboarding has a new optional step to install it on the way or skip it. With it, Flash changes the named docx, xlsx and pptx files directly in one go; without it, it works through the apps' windows as before. It lives in its own Python 3.14.11, installs ready-built packages only with nothing compiled, never brings up the Mac's developer tools prompt, uses the public mirror in China without a proxy, restarts the background by itself after installing or removing so it takes effect at once, and is not part of the main installer.
- **The engine moves to the latest stable releases.** DSH 0.3.0-rc.4, Node.js 26.15.1 and pnpm 11.29.1, with Python 3.14.11 for the office extension. Upgrading from 0.20.0 fetches the new engine over the network; on the Mac the Accessibility and Screen Recording permissions you already gave stay as they are.
- **Action code times out after 30 seconds by default instead of hanging.** A piece of action code that does not set its own time limit runs for 30 seconds at most (it used to be 120), while one that asks for more can still have up to 600. If it timed out without touching any window, the model is told to read files with the read tool and run commands in the shell rather than try the same again.
- **The title bar says what is happening, on the Mac and on Windows.** Instead of flashing “writing action code…”, it shows the model's own line for the current step, followed by “step N · X s”; the timer stops by itself when idle.
- **Restarting the background works again on the Mac.** After installing or removing the office extension, from **重启后台** (Restart background) in the menu, or on an account switch, the background comes back instead of disappearing.
- **The Mac speaks up when the microphone hears nothing.** If no sound arrives within 6 seconds of starting to talk, it closes the microphone and suggests checking the headset, picking another default microphone or typing, instead of sitting on “preparing…”.
- **Mac onboarding can ask for the folders in one go (optional).** The permissions page has a new Desktop, Documents and Downloads button: click it and macOS asks for the three folders one after another; skip it and they are asked for when first needed, as before. Opening the page brings up no prompt.
- **Upgrading from 0.20.0, 0.19.0, 0.18.0 or 0.17.0 (Mac):** it finds the new version by itself; click **安装更新** (Install update) once in the prompt, and your account and settings stay as they are.

## What's new in 0.20.0

<sub>2026-12-20 · [v0.20.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.20.0)</sub>

- **Deepfall for Windows (Windows 10/11, x64).** The same DeepSeek Flash desktop control, floating input bar, tap-once voice and block list, with Bluebell too, and one short menu from the notification-area icon and from a right click on her. It installs for the current user, with no administrator rights and no Node.js or DSH to install first. The installer has no commercial Windows code-signing certificate for now, so the first run may show “Windows protected your PC”: click More info → Run anyway. This first version has no office document conversion engine; you can still work in office apps through their windows.
- **Bluebell with 21 moves, the same on the Mac and on Windows.** At work she changes with each step: typing at a keyboard, working a mouse, chalking sums on a blackboard while code and commands run, painting while the screen is read, surfing in sunglasses on the web, carrying a folder for files and file dialogs, and sweating over a book when a step fails or gets stuck, each for at least 1.5 seconds so nothing flickers. Pick her up with the mouse and her legs kick; rub the top of her head back and forth with no button down and flowers fly; after 3 quiet minutes she tucks herself in and sleeps on her last frame, using no power, and wakes with a stretch when the pointer comes near, you click her or press the shortcut. From 11 pm to 5 am she keeps a little lamp lit at rest; by day she now and then eats a bowl of rice or blows a big bubble; after a task of 15 seconds or more she stretches. Older skins without these moves keep working: a missing step plays working and anything else plays idle.
- **She fades only over the window being worked in.** During a task and teach me this once, every click goes straight through her; she fades to 25 % only while she sits over the window being worked in, and stays clear on an empty part of the desktop, so you can watch her type or surf.
- **Bluebell steps aside for full screen.** With a full-screen video, a borderless player or a full-screen remote desktop in front, she leaves the screen and stops moving, and comes back when it ends. The same on the Mac and on Windows.
- **Peekaboo at the left, right and top edges.** Drop her at the right edge and she holds on to it with both paws and peeks round, the whole of her against the edge; at the left edge the same, mirrored; at the top edge she hangs upside down so her face shows. Hover and she comes out and stands, move away and she goes back. A click, the shortcut or speaking brings her out at once, and the input bar opens beside the whole of her. The bottom edge and edges shared with another screen are left alone.
- **One piece of frosted glass on the Mac.** The gray box under the input field is gone; text, the caret and the hint sit right on the glass, clearer in light and dark.
- **A short menu.** The menu bar icon and a right click on Bluebell keep only show or hide the panel, quick actions, teach me this once, stop or continue a task, “upgrade now” when a new version is ready, Bluebell or the capsule, settings, restart the background and quit. Theme, motion, thinking level, block list, notebook, permissions, updates and uninstall are in Settings.
- **One rule for the front.** An app Deepfall opens for the task comes to the front once so you can see it; an app that was already open keeps working in the background and never takes your window; saying “open” or “switch to” brings it forward. The wait for your keyboard to go quiet before bringing an app forward is 0.3 seconds instead of 1, and it still never cuts in while you type.
- **Follow-ups go on in the same window.** From the second line on, a line that names no other app carries on in the window the last line used, read for the model as soon as you press Return; a plain “open X” line takes the local shortcut on later lines too. A new conversation, a block list change or that app quitting starts afresh.
- **Bluebell cheers when a task is done.** When a task that used the desktop ends well, she plays her happy one-off once, cut short by anything new; not after an error or a stop.
- **A named app in one step, in front sooner.** When a short line names just one installed app that is not running, it is opened and its window read on the computer in one step before the model starts (not for questions, negatives, either-or lines or blocked apps), so the app comes to the front about 2 seconds sooner on average. The pointer animation is 0.15 seconds instead of 0.25, and a long task clears old screenshots only once 64 have built up, keeping the cache warm longer.
- **“What am I up to?” (看看我在忙啥).** A ready-made quick action on the Mac, and a row in the Windows tray and Bluebell menu: one click and it looks at your front window and gives a tip or two, or offers to help. It costs nothing until you click it.
- **Upgrading from 0.19.0, 0.18.0 or 0.17.0 (Mac):** the app finds the new version by itself; click 安装更新 (Install Update) once and your account and settings stay as they are.

## What's new in 0.19.0

<sub>2026-12-20 · [v0.19.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.19.0)</sub>

- **Bluebell, a living desktop pet, on by default.** She breathes and blinks while idle, listens while you speak, thinks while your words are recognized, types while a task runs, cheers when it is done and tilts her head on an error or a handback. After three quiet minutes she naps; locked, asleep, covered by a full-screen app, in Low Power Mode or with Reduce Motion she stands on one still frame. She costs about 1 MB more memory than the capsule.
- **The bar opens beside her.** With nothing going on only Bluebell stays on the desktop. Click her, press the wake shortcut, start speaking or get an answer, and the input bar and reply bubble open right above her (or below, near the top of the screen), whole on screen and never over her. Drag her and an open bar follows; on release she snaps to the edge and remembers the screen and spot.
- **Out of the way while it works.** During a task or under a teach-me frame she fades and clicks pass through her to the app below; Stop stays in the bar and the menu bar.
- **Back to the capsule in one click,** from her right-click menu, the menu bar or Settings › Experience › Appearance. The capsule creates no pet and reads no image, exactly as in 0.18.0.
- **Import your own skin:** a folder with `skin.json` (PNG grids, PNG, WebP, GIF), a community `pet.json` atlas, or a single PNG. Images only, nothing runs; paths outside the folder, links and oversized images are refused.
- **Light, dark or follow the system.** Settings › Experience › Appearance › Theme, following the system by default: when the Mac switches between light and dark, the bar, the live drawer, quick cards, the teach-me bubble, Settings and setup follow at once, no restart. Light is frosted white glass with dark text; dark looks as before.
- **Upgrading from 0.18.0 or 0.17.0:** the app finds the new version by itself; click **安装更新** (Install Update) once. Your account and settings stay as they are.
- Bluebell is original Deepfall artwork under the same MIT license as the code.

<p align="center">
  <img src="assets/v019-bluebell-light.png" width="48%" alt="Light theme: Bluebell, a small blue-haired pet in a maid dress with a fish tail, sits on the desktop; above her a frosted white input bar reads 想让我帮你做什么？ (What can I do for you?), with send and microphone buttons">
  <img src="assets/v019-bluebell-dark.png" width="48%" alt="Dark theme: the same Bluebell with a frosted charcoal input bar above her reading 想让我帮你做什么？ (What can I do for you?), with send and microphone buttons">
</p>

## What's new in 0.18.0

<sub>2026-12-20 · [v0.18.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.18.0)</sub>

- **Faster clicks, and documents open in one step.** With animations on, a click now takes about 0.33 s instead of about 0.6 s (over 40% faster), and the animations stay on by default. Opening an app, or a local file in an app, is one step; when the file is already open, the old window is closed and the file read again, so an edited document never shows its old content. Measured: opening a file in WPS went from about 20 s to about 9 s, reopening after an edit from 89 s to 61 s, and setting an alarm from about 20 s to about 15 s on average.
- **One-tap actions and a local notebook.** A saved line can get a name in Settings and become a one-tap action: type or say the name and it runs. Fill-ins are asked for in a short form under the panel, and the clipboard is shown to you before it is used. The notebook holds up to 12 lines, stays on this Mac, can be viewed and edited in Settings, and goes along once with the first line of each new conversation; anything that looks like a password, code or key is not stored.
- **Teach me: it points, you click.** Turn on **只教我** (Teach me) in the menu bar menu and it only looks: an orange frame on screen marks the next thing to press, and you press it yourself. The frame follows the window and goes away when you click, scroll, switch apps, or press the shortcut or <kbd>Esc</kbd>.
- **Smoother voice and multiple screens.** With the panel up, the shortcut opens the microphone. With a Bluetooth headset it shows 在听你说… (Listening) only once sound really arrives, not before it can hear you; if nothing was understood it says so. The panel appears on the screen under the pointer, and a reply stays up while the pointer rests on the panel.
- **A steadier first setup.** Installing shows the time taken, and a slow network or a background that does not start is explained in plain words with a Retry. When Screen Recording has just been turned on, the background DSH Computer Use takes one test frame (not saved, not sent anywhere); if macOS asks once more, click Allow there and it will not interrupt a task later.
- **Leaner document work, and no developer-tools prompt.** A document made with a script has its layout checked at most once, then it is final and opened, instead of being re-tuned until time runs out. On a Mac without Xcode's command line tools, the "install command line developer tools" window no longer pops up.
- **Upgrading from 0.17.0:** 0.17.0 finds the new version by itself; click **安装更新** (Install Update) once.

## What's new in 0.17.0

<sub>2026-12-19 · [v0.17.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.17.0)</sub>

- **The app updates itself, with one click.** Deepfall installed from the `.dmg` now carries [Sparkle 2](https://sparkle-project.org) in-app updates: it checks once when it opens and every 12 hours after. When a new version is out it asks you, and one click on **安装更新** (Install Update) is the whole consent. If a task is running, the upgrade waits until that task is done; the panel says so, and the menu bar menu lets you skip this time. Both the update feed and the download are signature-checked, and anything that does not match is refused.
- **"Check for updates on launch" can be switched off at any time.** It lives in Settings › About & Uninstall › Updates and is on by default. With it off, nothing goes out on its own; press **检查更新** (Check for updates) when you want to look. Installs from the terminal or npm have no built-in updater and keep the manual check, which opens the release page.
- **Window border and pointer animations out of the box.** While it operates an app, the window edge lights up in blue and the pointer flies to the spot it is about to click, so you can see what it is doing. The animator is DSH's own, signed and notarized inside the `.dmg`. To turn it off, switch off **操作时显示蓝框和指针动画** in Settings › Experience; the spot is then marked without motion, a little faster.
- **Fewer needless stops.** A hand resting on the mouse no longer stalls a task. Typing in another window (a password prompt, say) before it has picked the app to operate no longer stops it. A finished task is no longer reported as unchecked, and "open X and do Y" no longer opens an app that does not exist.
- **A failed upgrade can repair itself.** **Retry** after an upgrade error reinstalls the bundled plugin, filling in files missing from a damaged copy. Checking for updates no longer freezes the panel.

<p align="center">
  <img src="assets/v017-settings-experience.png" width="48%" alt="Settings, Experience pane: the first switch, 操作时显示蓝框和指针动画 (show the blue border and pointer animation while operating), is on; its note says the window edge lights up blue and the pointer flies to the spot, and that turning it off only marks the spot, a little faster. Below are the live actions and code drawer switch, the no-microphone hint switch and the four thinking levels">
  <img src="assets/v017-settings-about-update.png" width="48%" alt="Settings, About & Uninstall pane: version 0.17.0, host and panel running, start at login on; under 更新 (Updates), the 启动时自动检查更新 (check for updates on launch) switch is on, with a note that it checks when Deepfall opens and every 12 hours after, a line saying a new version asks you once and waits for the task at hand, and a 检查更新 (Check for updates) button">
</p>

**Upgrading from 0.16.x:** older versions have no built-in updater, so download the 0.17.0 `.dmg` by hand this once (see [Upgrading from an earlier version](#upgrading-from-an-earlier-version) below). From 0.17.0 on, new versions come to you.

## What's new in 0.16.1

<sub>2026-12-19 · [v0.16.1](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.16.1)</sub>

- **Permission buttons respond on macOS 27.3.** The permission buttons in the onboarding and Settings open System Settings again every time, and from 27.3 Accessibility lands on Privacy & Security instead of doing nothing.
- **The microphone asks even when opened straight from the disk image.** The first click on the microphone shows the macOS prompt instead of a silent refusal; after a refusal it says where to turn it on, or to type instead.
- **Bluetooth headsets and AirPods no longer get stuck.** When the headset switches to its call mode as the mic opens, the panel picks up the new audio input and keeps listening instead of staying on "listening" forever; if the headset drops and no other microphone is left, it says so and closes the mic.
- **The input box grows with your text.** It grows from one to four lines and then scrolls inside in whole lines, with no half-cut line at the top. Return sends, Shift+Return adds a line.
- **Problems surface on their own.** With the panel collapsed, a failure, a stop that needs your check or a block-list refusal opens it with an orange notice; waiting on a system prompt is shown in the bar too.
- **Another source when a page will not load.** Without a proxy, two failed fetches from the same site in a row make it look for another source instead of retrying the same place.
- **It talks like a person.** Panel notices and replies are a sentence or two in everyday words, without formatting symbols or jargon.

## What's new in 0.16.0

<sub>2026-12-19 · [v0.16.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.16.0)</sub>

- **Clearer ownership of grants: folder prompts say "Deepfall".** The background process is now started and kept by the signed `Deepfall` app. When it needs to read Desktop, Downloads or Documents, macOS asks on behalf of "Deepfall" with a plain reason, instead of an unfamiliar "node". Start at login and opening the app by hand use the same background process, so one grant covers both.
- **Permission guidance follows your macOS version, and Settings › System Permissions is regrouped.** It tells you where to look on your version: Accessibility before macOS 27, Device Control and Data Access on 27, and from 27.3 macOS may open System & App Protection Override. Each card asks only for the grant you clicked, so Screen Recording no longer pops up Accessibility too. The pane is split into 电脑操作（核心必需） (computer control, required) and 按需使用 (on demand): Calendar and Reminders show their live status, and a Desktop, Downloads and Documents row explains that macOS asks when first needed and leads to System Settings.
- **Steadier computer control.** When the host already returned a whole window's controls after an action, that is used directly instead of reading the same window again. A long web page in the current window can be read as text in parts of about 6000 characters with no extra permission; it says plainly when it read only part, and never returns passwords, input contents or link addresses. A file access that times out or is canceled no longer counts as your permanent refusal.
- **Steadier upgrades and uninstall.** Reinstalling from the terminal keeps your custom folders, keychain item name and start-at-login switch. Uninstall waits for the background process to exit fully before it removes the data and the keychain item, and only then moves the app to the Trash.
- **A layered standard for computer control.** New abilities go into one of four layers (general desktop actions, general local tools, guarded system interfaces, pluggable extensions) and are changed once at that layer's shared entry, never patched for a single app. The ten rules are in [AGENTS.md](AGENTS.md).

<p align="center">
  <img src="assets/v016-settings-permissions.png" width="48%" alt="Settings, System Permissions pane: the top group, computer control (required), lists Accessibility and Screen Recording for DSH Computer Use, both allowed, with a note to turn it on in Device Control and Data Access; the on-demand group below lists the microphone, Calendar and Reminders for Deepfall, all allowed, and a last row, Desktop, Downloads and Documents, asked by macOS when first needed, with a button to open System Settings">
  <img src="assets/v016-settings-about.png" width="48%" alt="Settings, About & Uninstall pane: version 0.16.0, host and panel running, the computer-use helper not running (normal before any action), start at login on; the Update row says it is the latest version (current v0.16.0)">
</p>

### Upgrading from an earlier version

Download the new `.dmg`, drag `Deepfall` into Applications to replace the old one, then **open the new app once**. It upgrades the background plugin to the same version by itself and keeps your DeepSeek account, custom folders, start-at-login switch and preferences, with no need to go through the onboarding again.

## What's new in 0.15.0

<sub>2026-12-18 · [v0.15.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.15.0)</sub>

- **Keeps working while you use other apps, and yields at once in its own.** Moving, scrolling or typing in another app no longer stops it. A key press or click in the app it is operating stops it right away, and it rereads the window and continues by itself once you are idle.
- **Steadier and faster.** The panel sets the desktop picture itself: that step takes about 0.3 seconds, with no trip to System Settings. After a pixel click on a self-drawn area such as a web canvas, a fresh screenshot comes straight back, so the next click lands more accurately. False "stuck" reminders are gone.
- **Writes to Calendar and Reminders directly.** Say "remind me to send the report at 9 tomorrow" or "add a meeting on Friday afternoon" and it creates the item in Apple's Reminders or Calendar. The system asks once for each the first time, and a refusal is never asked again. Put Calendar or Reminders on the block list and it will not write to them.
- **Smoother everyday use.** In the input box, <kbd>↑</kbd> and <kbd>↓</kbd> walk the lines you sent in this conversation, and <kbd>↓</kbd> brings back an unsent draft. The menu bar menu keeps favorite instructions; picking one while a task runs only fills the box and does not interrupt the task. Settings › About & Uninstall gains a **检查更新** (Check for updates) button.
- **It never force quits your apps.** It will not use Activity Monitor, the Force Quit window or the command line to kill a desktop app you are using. When an app hangs, it stops and tells you.

## What's new in 0.14.1

<sub>2026-12-18 · [v0.14.1](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.14.1)</sub>

- **The real whale icon.** The Dock, Launchpad and Applications now show the deep-blue icon with a bright blue whale.
- **One Deepfall in Spotlight.** The panel carried inside the plugin no longer counts as a second app, so Spotlight and Launchpad list only the one you installed.
- **A slim 2–3 line code strip.** While working, the strip under the panel shows only the latest one to three whole lines of steps and code instead of covering half the screen. It **does not catch the mouse**, so a button under it still gets clicked.
- **Four thinking levels.** Settings › Experience offers Off, Low, Medium and High. Off is the default and the fastest; raise it for complex cross-app tasks. Switching starts a new conversation.
- **A fresh conversation after 10 idle minutes.** A new instruction after a long pause starts clean, so earlier context does not lead it astray.
- **Quit apps stay quit.** An instruction such as "quit Safari" goes through the app's own Quit menu, and the app is not opened again afterward.

## What's new in 0.14.0

<sub>2026-12-18 · [v0.14.0](https://github.com/kingcharleslzy-ai/deepfall/releases/tag/v0.14.0)</sub>

### 1. A native five-step onboarding: no terminal, live permission lights

The first time you open `Deepfall.app`, five steps (Welcome → Connect → Permissions → Wake → Try it) get you going. A new Mac without DSH or Node.js is fine: the onboarding downloads and installs the dedicated background service by itself (1–5 minutes depending on your network) and leaves your everyday DSH alone. Each permission turns green the moment you allow it in System Settings, with no restart.

<p align="center">
  <img src="assets/v014-onboarding-welcome.png" width="32%" alt="Onboarding Welcome step: the whale icon, Deepfall and three key points">
  <img src="assets/v014-onboarding-permissions.png" width="32%" alt="Onboarding Permissions step: Accessibility and Screen Recording allowed with green lights, the microphone still to allow">
  <img src="assets/v014-onboarding-wake.png" width="32%" alt="Onboarding Wake step: the current shortcut ⌥ Space shown large, five presets below and three tip cards">
</p>

### 2. A native settings window with six panes (<kbd>⌘</kbd> + <kbd>,</kbd>)

Deepfall icon in the menu bar › **设置…** (<kbd>⌘</kbd> + <kbd>,</kbd>). Six panes: **General & Wake** (shortcut, start at login, rerun the onboarding), **DeepSeek Account**, **Permissions**, **App Block List**, **Experience** (pointer animation, code strip, no-microphone hint, thinking level) and **About & Uninstall** (live status, copy diagnostics, one-click full uninstall).

<p align="center">
  <img src="assets/v014-settings-general.png" width="45%" alt="Settings, General & Wake pane: the current shortcut, five presets, record a new shortcut and the start-at-login switch">
  <img src="assets/v014-settings-experience.png" width="45%" alt="Settings, Experience pane: switches for the pointer flight animation, opening the live code drawer by default and the no-microphone hint, and the thinking level with Off, Low, Medium and High, Off selected">
</p>

### 3. One-line live progress and a 2–3 line code strip that clicks pass through

While working, the panel says in one short line what it is doing: looking at the screen, writing action code, clicking. Click the small arrow to open the dark code strip below, which shows the latest one to three whole lines of steps and action code. While a task runs, the strip **does not catch the mouse**: anything Deepfall needs to click under it still gets clicked. When the task ends you can scroll back and select the code.

<p align="center">
  <img src="assets/v014-live-code-drawer.png" width="70%" alt="The panel while working: 正在点击… (clicking) with a red stop button, and the dark code strip below showing three whole lines of steps and action code, with circle 9 on the canvas visible through it">
</p>

### 4. Faster and steadier

Measured on one Mac: clicking 12 circles in order on a web canvas in as little as **11.7 seconds with 0 misclicks**; editing a quantity and a status and totaling amounts in a back-office-style web ledger in **20.6 seconds**; cross-app office work with **0 system prompts**.
