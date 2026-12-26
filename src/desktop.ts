// Local decisions use DSH's own tool. No additional desktop tool
// or window/element abstraction is exposed to the planner.
import type { Known } from './blocklist.ts'
import { absentTail, closedTail } from './teach.ts'
import { win } from './win.ts'

export const program = 'cua_run_code'
// DSH asks which window has the focus before it reads, shows or brings forward an app, and all three fail with this when
// the focus is on none: an app with no window open (Finder's desktop is not one), or a panel on its way out.
export const noWindow = 'resolve window ID failed with error -25201'

const incomplete = String.raw`/^\s*(Accessibility tree truncated|Window discovery incomplete|\[(Child list incomplete|One child could not be read))/m`

const windowTargets = String.raw`
  const windows = (await app.getWindows()).filter(w => w.isOnScreen && w.onCurrentSpace !== false)
  // The windows before any action, so the read after one can name a window it opened.
  ;(globalThis.dfKnown ??= {})[app.appHandle] = windows.map(w => w.windowId)
  // Window lists also contain status items. Match the one AX window by
  // global bounds, without reading the contents of competing documents.
  let targets = windows, frames = []
  if (windows.length > 1 && caps.appLevelAccessibility) {
    const roots = await app.getAccessibilityTree({details:true, maxDepth:1})
    frames = roots.split("\n").filter(row => /^\s*- (?:\[\d+\] )?AX(?:Window|Sheet)\b/.test(row))
      .map(row => row.match(/ bounds=\[([^\]]+)\]$/)?.[1].split(",").map(Number))
    const frame = frames.length === 1 && frames[0]
    if (frame) targets = windows.filter(({bounds:b}) => [b.x,b.y,b.width,b.height].every((n,i) => n === frame[i]))
  }
`

// Defined once per sandbox before the first program. dfFind reads at most 400
// nodes and returns the whole tree, cleaned of per-row noise, whenever it fits.
// Past the limit it keeps, in order: header rows, focused and editable controls,
// rare keyword hits with their small container (a table row with its buttons),
// named controls inside the content area, then window chrome.
// DSH starts each program with an empty process.env, so the DEVELOPER_DIR that
// bin/deepfall sets on a Mac without the command line tools is handed back here:
// python3 and the other stubs a program spawns then fail at once, with no install dialog.
export const helpers = (process.env.DEVELOPER_DIR ? 'process.env.DEVELOPER_DIR = ' + JSON.stringify(process.env.DEVELOPER_DIR) : '') + String.raw`
// One rule for the front (#574): an app a program's getApp starts comes forward once, through DSH's own activate
// and its keyboard-quiet wait; an app already running stays in the background. A pid is always a running app, and
// dfOpen (quiet) brings its app forward itself. Running apps are compared by id, which DSH lists on Mac and Windows.
if (!cua.dfSelect) {
  cua.dfSelect = cua.getApp
  cua.getApp = async (selector, quiet) => {
    if (quiet || /^\d+$/.test(String(selector))) return cua.dfSelect(selector)
    const up = async () => new Set((await cua.listApps()).filter(a => a.isRunning).map(a => a.id))
    const before = await up().catch(() => undefined), app = await cua.dfSelect(selector)
    if (before && [...await up().catch(() => before)].some(id => !before.has(id))) await app.activate().catch(() => undefined)
    return app
  }
}
var dfSecret = /AXSecureTextField|密码|口令|验证码|密钥|password|passcode|secret|token/i
var dfBrief = (tree, keywords, maxChars) => {
  const max = Math.max(600, Number(maxChars) || 4000)
  const words = [].concat(keywords ?? []).map(k => String(k).toLowerCase()).filter(Boolean)
  const raw = String(tree).split("\n").filter(l => l.trim() && !dfSecret.test(l))
  const depth = raw.map(l => l.match(/^\s*/)[0].length >> 1)
  const rows = raw.map((l, i) => " ".repeat(Math.min(depth[i], 10)) + l.trim()
    .replace(/ (?:expanded=false|selection=\[\d+,\d+\]|selectionWritable=true|subrole=AX(?:Landmark\w+|EmptyGroup)|url="[^"]*")/g, "").slice(0, 160))
  const all = rows.join("\n")
  if (all.length <= max) return all
  const end = i => { let j = i + 1; while (j < rows.length && depth[j] > depth[i]) j++; return j }
  const parent = i => { for (let j = i - 1; j >= 0; j--) if (depth[j] < depth[i]) return j; return -1 }
  const texty = i => /"[^"]+"/.test(rows[i])
  const order = new Set([0, 1])
  // The newest overlay (sheet, dialog, popover, open menu) whole and first, after freefall c1bfb38e: the next step acts on it.
  const layer = rows.findLastIndex((l, i) => i > 1 && /\bAX(?:Sheet|Popover|Menu)\b|subrole=AX(?:System)?Dialog\b/.test(l))
  if (layer > 1) for (let j = layer; j < end(layer); j++) order.add(j)
  rows.forEach((l, i) => { if (${incomplete}.test(l) || /\bfocused\b/.test(l) || /\bAX(?:TextField|SearchField|ComboBox|TextArea|PopUpButton|Slider|Incrementor)\b/.test(l)) order.add(i) })
  const hits = words.map(w => rows.flatMap((l, i) => l.toLowerCase().includes(w) && i > 1 ? [i] : [])).filter(h => h.length).sort((a, b) => a.length - b.length)
  for (const list of hits) for (const i of list) {
    let top = i
    for (let p = parent(top); p > 1 && end(p) - p <= 24; p = parent(p)) top = p
    if (list.length <= 3 && end(top) - top <= 24) { for (let j = top; j < end(top); j++) if (texty(j)) order.add(j) } else order.add(i)
  }
  const content = Math.max(0, rows.findIndex(l => /\bAXWebArea\b/.test(l)))
  const named = i => /^\s*- \[\d+\] AX(?:Button|Link|RadioButton|CheckBox|MenuButton|MenuItem|Tab)\b[^\n]*? "[^"]+"/.test(rows[i])
  rows.forEach((_, i) => { if (i >= content && named(i)) order.add(i) })
  rows.forEach((_, i) => { if (i < content && named(i)) order.add(i) })
  const note = "（全树 " + rows.length + " 行" + (${incomplete}.test(all) ? "，读取已按节点上限截断" : "") + "）"
  const keep = new Set()
  let used = note.length + 40
  for (const i of order) { const n = rows[i].length + 3; if (used + n <= max) { used += n; keep.add(i) } }
  let out = "", last = -1
  for (const i of [...keep].sort((a, b) => a - b)) { out += (rows.slice(last + 1, i).some((_, k) => texty(last + 1 + k)) ? "…\n" : "") + rows[i] + "\n"; last = i }
  return out + note + (keep.size < order.size ? " 另有 " + (order.size - keep.size) + " 个控件未列出。" : "")
}
var dfNoWindow = e => String(e?.message ?? e).includes("${noWindow}")
// A window that is just closing or opening has the focus nowhere for a moment: read again for at most 0.8 s.
var dfRead = async (target, options) => {
  for (let i = 0; ; i++) try { return await target.getAccessibilityTree(options) } catch (e) {
    if (i > 3 || !dfNoWindow(e)) throw e
    await new Promise(r => setTimeout(r, 200))
  }
}
var dfFind = async (target, keywords, maxChars, options) =>
  dfBrief(await dfRead(target, { maxElements: 400, ...options }), keywords, maxChars)
// The text of every web area in one window, read only: no element ids, link targets, field values,
// or secure and editable subtrees. 6000 characters a call; { from } pages through the same result.
// A cut or unreadable source tree is said so, since paging cannot fill what was never read.
var dfReadPage = async (win, { from = 0 } = {}) => {
  let page = globalThis.dfPage
  if (!from || page?.win !== win) {
    const tree = String(await win.getAccessibilityTree({ maxElements: 5000 })), out = []
    let web = -1, skip = -1, line = ""
    const flush = () => { if (line.trim()) out.push(line.trim()); line = "" }
    for (const row of tree.split("\n")) {
      const m = row.match(/^(\s*)- (?:\[\d+\] )?(AX\w+)(.*)$/); if (!m) continue
      const d = m[1].length, role = m[2]
      if (web >= 0 && d <= web) { web = -1; flush() }
      if (skip >= 0 && d <= skip) skip = -1
      if (role === "AXWebArea") { if (web < 0) web = d; continue }
      if (web < 0 || skip >= 0) continue
      if (dfSecret.test(row.replace(/ url="[^"]*"/, "")) || /^AX(?:TextField|TextArea|SearchField|ComboBox)$/.test(role) || /valueWritable=true/.test(m[3])) { skip = d; continue }
      const text = m[3].match(/(?:^|\s)(?:= )?"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\n/g, " ").replace(/\\(.)/g, "$1").trim()
      if (role === "AXHeading") { flush(); if (text) out.push("## " + text); continue }
      if (role === "AXCell") { line += " | "; continue }
      if (!/^AX(?:StaticText|Link|Image)$/.test(role)) { flush(); continue }
      if (text && !line.endsWith(text + " ") && out.at(-1) !== "## " + text) line += (role === "AXImage" ? "[图 " + text + "]" : text) + " "
    }
    flush()
    const whole = out.join("\n"), cut = /^Accessibility tree truncated/m.test(tree)
    const gap = /^\s*\[(?:Child list incomplete|One child could not be read)|^Window discovery incomplete/m.test(tree)
    page = globalThis.dfPage = { win, whole, note: !/\bAXWebArea\b/.test(tree) ? "这个窗口没有网页区域，请改用 dfFind 或看图。" : !whole ? "网页区域没有可读文字（可能是画布或尚未加载），请看图。" :
      cut ? "源树已在读取上限处截断：以上只是页面前段，翻页补不齐，需滚动页面后重读或看图，不要说已读完全文。" : gap ? "页面有区域不可读，以上内容可能缺漏，不要说已读完全文。" : "" }
  }
  const text = page.whole.slice(from, from + 5800), next = from + 5800 < page.whole.length
  return inspect(text + (next ? "\n（本次只到第 " + (from + 5800) + " 字，余文用 await dfReadPage(dfWin, { from: " + (from + 5800) + " }) 续读）" : "") + (page.note ? "\n" + page.note : "")), text
}
// The tree alone serves the first step when it came back whole and its content
// (a browser's page, never its shell or the menu bar) shows the request: two of
// its words beyond the app's own name in text rows, with most leaf rows
// carrying text, or a focused field to type into and no blank leaf at all.
// Self-drawn windows (a canvas, an office suite's document area) fail both.
var dfEnough = (brief, words, appName) => {
  if (/\n（全树 \d+ 行/.test(brief) || ${incomplete}.test(brief)) return false
  const rows = brief.split("\n"), menu = rows.findIndex(l => /\bAXMenuBar/.test(l)), field = /\bAX(?:TextField|SearchField|ComboBox|TextArea)\b/
  const body = rows.slice(Math.max(2, rows.findIndex(l => /\bAXWebArea\b/.test(l)) + 1), menu < 0 ? rows.length : menu)
  const leaves = body.filter((l, i) => !(body[i + 1]?.search(/\S/) > l.search(/\S/)))
  const blank = leaves.filter(l => !field.test(l) && (/\bAX(?:Unknown|Image)\b/.test(l) || !/(?: |description=)"[^"]/.test(l))).length
  const text = body.filter(l => /\bAX(?:StaticText|TextArea|Link|Heading|Cell)\b/.test(l)).join("\n").toLowerCase()
  return blank * 2 < leaves.length && words.filter(w => !appName.toLowerCase().includes(w.toLowerCase()) && text.includes(w.toLowerCase())).length >= 2 ||
    !blank && body.some(l => field.test(l) && /\bfocused\b/.test(l))
}
// The opening read: target app, its one window and its tree with the request's
// words; a screenshot the post-execute scan reuses only when the tree is not enough.
// start (#586): the host allows starting the one app the line names when it is not running.
var dfDiscover = async (head, aliases, front, order, words, teach, last, start) => {
  const show = a => a.name + " | " + a.id + " | " + a.pid
  inspect("frontmost: " + (front ? show(front) : "未知") + "\nwindowOrder: " + JSON.stringify(order.map(show)))
  const caps = await cua.getCapabilities()
  if (caps.sessionLocked !== false || !caps.permissions.accessibility) return inspect(caps)
  // Name matching is only a hint; list every running app as well, so a
  // differently named target never costs Flash another listApps round.
  const apps = (await cua.listApps()).filter(a => a.isRunning)
  const candidates = apps.filter(a => aliases.some(([,id])=>id===a.id) ||
    a.displayName.length > 1 && head.includes(a.displayName.toLowerCase())).map(({id,pid,displayName})=>({id,pid,displayName}))
  inspect({candidates, running:apps.map(({id,pid,displayName})=>displayName + " | " + id + (pid ? " | " + pid : ""))})
  const named = apps.filter(a => a.pid && (aliases.some(([,id]) => id === a.id) || candidates.some(c => c.id === a.id)))
  // A follow-up that names no app goes on in the app the last line worked in, while it still runs (#574).
  const prior = !named.length && !aliases.length && last ? apps.filter(a => a.pid && [a.id, String(a.pid), a.displayName].some(v => v && v.toLowerCase() === last.toLowerCase())) : []
  // The one app the line names is not running (#586): open it here once, as dfOpen does (forward once, after the
  // keyboard-quiet wait, its window drawn), then read it below by pid, so Flash's first step already acts.
  const sole = !named.length && !prior.length && start && !teach ? [...new Set(aliases.map(([, id]) => id))] : []
  const started = sole.length === 1 ? await dfOpen(sole[0], undefined, true).then(async () => (await cua.listApps()).find(a => a.pid && a.isRunning && a.id === sole[0]), () => undefined) : undefined
  // Otherwise a stopped target or a short alias is not a reason to inspect another
  // application's document. Let Flash resolve the target from the app list.
  // Teaching reads the window in front all the same, with that fact beside it: the word may be no app's name here.
  const absent = teach && !named.length && aliases.length ? "「" + aliases[0][0] : ""
  if (!absent && !named.length && !prior.length && !started && (aliases.length || /打开|启动|切换到|进入|\b(?:open|launch|start|switch to)\b/iu.test(head))) return
  const match = started ?? (named.length ? (named.length === 1 ? named[0] : undefined) : prior.length ? (prior.length === 1 ? prior[0] : undefined) : front && apps.find(a => a.pid === front.pid))
  if (!match || /deepfall/i.test(match.displayName + " " + match.id)) return absent ? inspect(absent + "${closedTail}") : undefined
  const app = await cua.getApp(String(match.pid))
  ${windowTargets}
  if (absent && !windows.length) return inspect(absent + "${closedTail}"), { app }
  if (absent) inspect(absent + "${absentTail}")
  // getWindows follows the window server's front-to-back order, so with several
  // document windows the first one carrying an AX window frame is the frontmost.
  const pick = targets.length === 1 ? targets[0] : windows.find(({bounds:b}) =>
    frames.some(f => f && [b.x,b.y,b.width,b.height].every((n,i) => n === f[i])))
  const list = windows.slice(0, 12).map(w => [w.windowId, w.title.slice(0, 100), w.bounds])
  if (!pick) return inspect({ dfApp: match.displayName, windows: list }), { app }
  const win = await app.getWindow(pick.windowId)
  // Teaching only looks: the whole tree with frames, which the host turns into a numbered digest.
  if (teach) return inspect(await win.getAccessibilityTree({ details: true, maxElements: 400 })), { app, win }
  const brief = await dfFind(win, words, 12000), shot = !dfEnough(brief, words, match.displayName)
  inspect("dfApp = 应用「" + match.displayName + "」的对象，dfWin = 窗口 " + pick.windowId + " 的对象，均可直接调用。" + (targets.length === 1 ? "" :
    "dfWin 是该应用最前面的窗口，下面只读了它；若用户原话指的是列表里的别的窗口，用 dfApp.getWindow(id) 切换：" + JSON.stringify(list)), brief)
  if (shot) try { inspect(await win.getScreenshot()) } catch { /* The tree alone still serves the first step. */ }
  inspect("现场已就绪：dfApp、dfWin 是可直接调用的应用和窗口对象（不是字符串），上面的编号来自刚读的控件树" + (shot ? "、坐标来自上面这张刚截的图" : "") +
    "，现在就能用，都在后台送达：按钮 await dfWin.invoke(\"编号\")，标有 valueWritable=true 的字段 await dfWin.setValue(\"编号\", \"文字\")，无法表达时才 await dfWin.click(\"编号\")" + (shot ? " 或 await dfWin.click([x, y])" : "；这个窗口控件树齐全，按编号操作，遇到树里没有的自绘区域再截图") +
    "。可用助手：dfFind(dfWin, [关键词]) 定位控件；dfMenu(dfApp, \"文件 > 另存为\") 后台触发菜单命令；dfDialog(dfApp, \"/绝对路径/文件名\") 一步填好系统存储或打开面板；" +
    "dfPasteFile(dfApp, \"/绝对路径\") 把临时目录里的图片或文件贴到已点好的插入位置。下一步直接操作，不要再截图、读树或检查变量。")
  return { app, win }
}
// Menu-bar direct invoke with fail-closed matching, after Cua Driver invoke_menu and Peekaboo MenuService (MIT).
// The Apple menu, recent-item lists, path-like titles and submenus over 30 items never reach the model.
var dfMenuRows = tree => {
  const rows = [], path = []; let base = -1, top = 0
  for (const line of tree.split("\n")) {
    const m = line.match(/^(\s*)- (?:\[(\d+)\] )?(AX\w+)(.*)$/); if (!m) continue
    const d = m[1].length >> 1
    if (m[3] === "AXMenuBar") { base = d; continue }
    if (base < 0 || m[3] === "AXMenu") continue
    if (d <= base) break
    const level = (d - base - 1) >> 1, title = m[4].match(/ "((?:[^"\\]|\\.)*)"/)?.[1]
    if (!level) top++
    path.length = level; path[level] = title ?? ""
    if (top > 1 && title) rows.push({ id: m[2], path: [...path], key: path.join("\n"), off: /^[^"]* disabled\b/.test(m[4]) || !m[2] })
  }
  const kids = new Map(rows.map(r => [r.key, 0]))
  for (const r of rows) { const p = r.path.slice(0, -1).join("\n"); if (kids.has(p)) kids.set(p, kids.get(p) + 1) }
  return rows.map(r => ({ ...r, kids: kids.get(r.key), hide: r.path.some((t, i) => /最近|recent|\/\S+\//i.test(t) || kids.get(r.path.slice(0, i).join("\n")) > 30) }))
}
var dfMenu = async (app, want, retried) => {
  const norm = s => String(s).trim().replace(/(?:…|\.{3})$/, "").replace(/\s*\(&?\w\)$/, "").replace(/&/g, "").toLowerCase()
  const tree = await app.getAccessibilityTree({ includeMenus: true, maxDepth: 8, maxElements: 6000 })
  const rows = dfMenuRows(tree), parts = String(want).split(">").map(norm).filter(Boolean)
  const show = r => r.path.join(" > ") + (r.off ? "（灰色）" : r.kids ? "（有子菜单）" : "")
  const hits = rows.filter(parts.length > 1 ? r => r.path.length === parts.length && r.path.every((t, i) => norm(t) === parts[i])
    : r => !r.hide && norm(r.path.at(-1)) === parts[0])
  if (hits.length !== 1) {
    // Wording differs ("另存为" vs "保存为…"): list the deepest matched parent's items, then substring matches, then the top menus.
    const under = k => rows.filter(r => !r.hide && r.path.length === k + 1 && r.path.slice(0, k).every((t, i) => norm(t) === parts[i]))
    let near = hits
    for (let k = parts.length - 1; !near.length && k > 0; k--) near = under(k)
    if (!near.length) near = rows.filter(r => !r.hide && parts.some(p => norm(r.path.at(-1)).includes(p)))
    if (!near.length) near = under(0)
    return inspect((hits.length ? "有 " + hits.length + " 个同名菜单项，请改用完整路径" : "没有找到菜单项「" + want + "」" +
      (/truncated \(maxElements/.test(tree) ? "（菜单没读全）" : "")) + "，未触发。候选：\n" + near.slice(0, 20).map(show).join("\n"))
  }
  const hit = hits[0], label = hit.path.join(" > ")
  // A native app in the background reports stale grey items: bring it forward once and read again.
  if (hit.off && !retried) { await app.activate(); return dfMenu(app, want, "activated") }
  if (hit.off) return inspect("「" + label + "」当前是灰色，未触发。常见原因：没有选中对象、没有打开文稿、有对话框挡着。")
  if (hit.kids) return inspect("「" + label + "」是子菜单，未触发。下一级：\n" + (rows.filter(r => !r.hide && r.path.length === hit.path.length + 1 &&
    r.key.startsWith(hit.key + "\n")).map(show).join("\n") || "（不列出，请给出完整路径）"))
  let done = (await app.invoke(hit.id)).dispatched
  if (!done) for (const a of (await app.listActions(hit.id)).filter(a => /^(?:AX)?(?:Press|Pick)$/.test(a))) if (!done) done = (await app.performAction(hit.id, a)).dispatched
  if (!done) throw Error("菜单项「" + label + "」没有派发成功，请读取窗口核对。")
  return inspect((retried ? "菜单项原为灰色，已把应用切到前台后触发菜单「" : "已后台触发菜单「") + label + "」。窗口编号已更新，以下面的最新窗口变化为准。"), true
}
// Standard save and open panels by full path through Go to Folder, after Peekaboo DialogService file-dialog navigation (MIT).
// Paths under the protected user folders are never stat'ed here (that would raise the system folder prompt).
var dfDialog = async (app, path, menuPath) => {
  const fs = await import("node:fs/promises"), home = (await import("node:os")).homedir(), pause = ms => new Promise(r => setTimeout(r, ms))
  if (!/^\/(?!.*\/\.\.?(?:\/|$))/.test(path)) return inspect("dfDialog 需要绝对路径，未操作。")
  const guarded = ["Desktop", "Documents", "Downloads", "Library/Mobile Documents"].some(d => path.startsWith(home + "/" + d + "/"))
  const existed = !guarded && !!(await fs.stat(path).catch(() => undefined))
  if (!guarded && !existed && !(await fs.stat(path.replace(/\/[^/]*$/, "") || "/").catch(() => undefined))?.isDirectory())
    return inspect("目录不存在：" + path.replace(/\/[^/]*$/, "") + "，未发任何按键。")
  const read = () => dfRead(app, { details: true, maxDepth: 6 }), panel = t => /\bid="(?:(?:save|open)-panel|GoToWindow)"/.test(t)
  // The Go to Folder field carries the same system identifier in every app. File rows are writable fields too, so counting fields misreads it.
  const field = t => t.split("\n").find(l => /\bid="PathTextField"/.test(l))
  let tree = await read()
  if (!panel(tree) && menuPath) {
    if (await dfMenu(app, menuPath) !== true) return
    for (let i = 0; i < 12 && !panel(tree = await read()); i++) await pause(250)
  }
  if (!panel(tree)) return inspect("没有打开的系统存储或打开面板（应用自绘的对话框请在对话框里直接操作），未发任何按键。")
  let go = field(tree)
  if (!go && !(await app.pressKey("g", ["command", "shift"])).dispatched) throw Error("前往文件夹快捷键没有派发成功，请读取窗口核对。")
  for (let i = 0; i < 6 && !go; i++) { await pause(250); go = field(tree = await read()) }
  if (!go) throw Error("没有出现前往文件夹输入框，请读取窗口核对。")
  const id = go.match(/\[(\d+)\]/)[1]
  if (!(await app.setValue(id, path)).dispatched) { await app.pressKey("a", ["command"]); await app.typeText(path) }
  await app.pressKey("return")
  let closed = false
  for (let i = 0; i < 6 && !closed; i++) { await pause(250); closed = !field(tree = await read()) }
  if (!closed) {
    await app.pressKey("escape")
    // The box takes a moment to go, and what comes next reads the window at once.
    for (let i = 0; i < 6 && field(tree); i++) { await pause(250); tree = await read() }
    return inspect("无法切换到该路径，请确认目录存在：" + path + "。已关闭前往框，面板保持原样。")
  }
  await app.pressKey("return")
  for (let i = 0; i < 20 && panel(tree); i++) { await pause(250); tree = await read() }
  if (panel(tree)) throw Error("文件面板还开着，未确认保存或打开，请读取窗口核对。")
  if (/\bAXSheet\b|subrole=AXDialog/.test(tree)) return inspect("面板已关闭，但出现了新的对话框，未处理：\n" + dfBrief(tree, [], 1500))
  const size = !guarded && !existed && (await fs.stat(path).catch(() => undefined))?.size
  return inspect(existed ? "已选定并打开 " + path : size ? "已保存到 " + path + "（" + size + " 字节）" : "已在面板里确认 " + path + "，面板已关闭。"), true
}
// Clipboard delivery of a file reference (default) or a PNG bitmap, temporary-write and owned-only
// restore semantics after Peekaboo ClipboardTemporaryWrite (MIT). The host writes, pastes with ⌘V and restores.
var dfPasteFile = async (app, path, as = "file") => {
  if (!(await app.paste("deepfall-clip:" + (as === "image" ? "image" : "file") + ":" + path)).dispatched)
    throw Error("图片或文件没有粘贴成功，请读取窗口核对。")
  return inspect("已把 " + path + " 粘贴到当前插入位置，请读取窗口核对落点。"), true
}
// Waits for a window to settle, after freefall 736c8378 and trycua #9785's bounded observation: read(i) samples it
// and says true once two samples in a row agree (or there is something to show at once). False when cap ms ran out.
var dfSettle = async (read, cap) => {
  const end = Date.now() + cap
  for (let i = 0; ; i++) {
    await new Promise(r => setTimeout(r, i ? 130 : 100))
    if (await read(i)) return true
    if (Date.now() + 130 >= end) return false
  }
}
// Opens or switches to an app, or opens a file in it, in one step (after trycua #9647's open-app tool). The app is
// found and admitted through cua first, so the block list and access checks apply; the file then goes to that very
// app through the system's open. Returns [app, window] once the window has settled, at most 2 s, with its tree.
// cua finds a stopped app by substring of its unlocalized bundle name, so past an exact name or a name ending the app is
// the one dfNames (the names Finder shows, read by the panel) gives, else the one installed match, else for a spaced name
// the one match of it joined up or of its first word. Several or none still fail; getApp applies the block list first.
// quiet: the opening read opens the app and reads the window itself, so nothing is shown here.
var dfOpen = async (query, path, quiet) => {
  const q = String(query).normalize("NFKC").trim().toLowerCase(), exact = row => [row.id, row.displayName].some(s => s?.toLowerCase() === q)
  const tail = row => (row.displayName ?? "").toLowerCase().endsWith(" " + q)
  const pick = rows => { const e = rows.filter(exact); return e.length ? e : rows.filter(tail) }
  let apps = pick(await cua.listApps())
  if (!apps.length) {
    const found = await cua.findApps(String(query)), known = typeof dfNames === "object" && Object.hasOwn(dfNames, q) && dfNames[q]
    apps = pick(found)
    if (!apps.length && known) apps = (await cua.findApps(known)).filter(row => row.id === known)
    if (!apps.length && !found.length && /\s/.test(q)) for (const s of [q.replace(/\s+/g, ""), q.split(/\s+/)[0]])
      if (!apps.length) { const rows = await cua.findApps(s).catch(() => []); if (rows.length === 1) apps = rows }
    if (!apps.length) apps = found
  }
  if (apps.length !== 1) throw Error(apps.length ? "有多个应用匹配「" + query + "」，请说全名。" : "未找到唯一匹配的应用「" + query + "」。请核对名称或应用标识。")
  const { id, displayName: name } = apps[0], select = () => cua.getApp(apps[0].identity || id, true)
  let app = await select(), pid = apps[0].isRunning && apps[0].pid, reopened = false
  const file = path === undefined ? "" : String(path).split("/").pop().toLowerCase(), base = file.replace(/\.[^.]*$/, "")
  if (path !== undefined) {
    path = String(path)
    const fs = await import("node:fs/promises"), home = (await import("node:os")).homedir()
    if (!/^\/(?!.*\/\.\.?(?:\/|$))/.test(path)) throw Error("dfOpen 需要文件的绝对路径，未打开：" + path)
    // Paths under the protected user folders are not stat'ed here (that would raise the system folder prompt); open reports a missing one.
    const guarded = ["Desktop", "Documents", "Downloads", "Library/Mobile Documents"].some(d => path.startsWith(home + "/" + d + "/"))
    if (!guarded && !(await fs.stat(path).catch(() => undefined))) throw Error("文件不存在：" + path + "，未打开。")
  }
  // A process still quitting or not answering would take the open request and hang loading it: wait at most 4 s until it
  // answers or is gone, and select a gone app again so the system starts it afresh.
  // An app whose focus is on no window does answer; DSH can neither show it nor bring it forward, so the system will.
  // Not so once its window was closed below: that may have been its last, and the app on its way out.
  let stray = false, tree
  const strays = e => stray = dfNoWindow(e), answers = () => app.getAccessibilityTree({ maxDepth: 1 }).then(t => (stray = false, !!(tree = t)), e => strays(e) && !reopened)
  const gone = async () => !(await cua.listApps()).some(a => a.pid === pid)
  const steady = async () => {
    if (!pid || await answers()) return
    await dfSettle(async () => await gone() || answers(), 4000)
    if (await gone()) { app = await select(); pid = 0 }
  }
  await steady()
  // The system's open only brings an already open document forward, without reading the file again. Close its window
  // first (its close button, else ⌘W) and wait at most 1.5 s for it to go; one that stays, as for an unsaved-changes
  // prompt, is left as it is and nothing is opened.
  // The same file: its whole name, a path ending in it, the name with its extension and more after a space, or the
  // bare name followed by a title separator (" — 已编辑", " - Word", " | …"); "report final.docx" is another file.
  const mine = title => { const t = title.toLowerCase().trim()
    return [file, base].some(n => t === n || t.endsWith("/" + n) || (n !== base ? t.startsWith(n + " ") : t.startsWith(n) && /^\s+[—–|-]/.test(t.slice(n.length)))) }
  if (base && pid) for (const o of (await app.getWindows()).filter(w => w.isOnScreen && w.onCurrentSpace !== false && mine(w.title))) {
    const w = await app.getWindow(o.windowId)
    const close = String(await w.getAccessibilityTree({ maxDepth: 1 })).match(/^\s*- \[(\d+)\] AXButton subrole=AXCloseButton(?! disabled)/m)?.[1]
    if (!(close ? await w.invoke(close) : await w.pressKey("w", ["command"])).dispatched) continue
    if (!(await dfSettle(() => app.getWindows().then(ws => !ws.some(x => x.windowId === o.windowId), () => true), 1500)))
      return inspect("「" + name + "」里的「" + o.title.slice(0, 100) + "」没有关掉（可能在问是否保存），未强关，也没有重新打开：\n" + await dfFind(w, [], 3000)), [app, w]
    reopened = true
  }
  if (reopened) await steady()
  // With a file, open loads it in this app; without, it is a click on the app's Dock icon: forward, with a window if it has none.
  const open = async (...file) => {
    const { execFile } = await import("node:child_process")
    await new Promise((ok, no) => execFile("/usr/bin/open", [id.startsWith("/") ? "-a" : "-b", id, ...file], { timeout: 10000 },
      (e, _, err) => e ? no(Error("用「" + name + "」打开 " + (file[0] ?? "窗口") + " 失败：" + (String(err).trim() || e.message).split("\n")[0])) : ok()))
  }
  if (path !== undefined) await open(path)
  else {
    const past = e => { if (!strays(e)) throw e }, seen = ws => ws.some(w => w.isOnScreen)
    let ws = await app.getWindows()
    // An app just started shows its first window when it is ready, soon or late: no longer starting once it answers and neither
    // its menus nor its windows have changed for 2 s, or 8 s with a window made and not shown yet; 30 s at most.
    if (!pid && ${!win}) for (let last, since = Date.now(), end = since + 30000; !seen(ws) && Date.now() < end; ws = await app.getWindows()) {
      const now = await answers() && tree + JSON.stringify(ws)
      if (!now || now !== last) { last = now; since = Date.now() }
      else if (Date.now() - since >= (ws.some(w => w.bounds.width >= 160 && w.bounds.height >= 120) ? 8000 : 2000)) break
      await new Promise(r => setTimeout(r, 200))
    }
    // show() brings back a window that is minimized (in the tree) or in another Space. With none to bring back it asks as the
    // Dock does, then waits 30 s on an app that opens none.
    const none = tree && !seen(ws) && !/\bAXWindow\b/.test(tree) && !ws.some(w => w.onCurrentSpace === false)
    if (!stray && !none && !seen(ws)) await app.show().catch(past)
    // Asked even when it cannot succeed: it waits until the user's keyboard is quiet, and a hidden app is back with its windows.
    await app.activate().catch(past)
    if (stray || none && !seen(await app.getWindows())) await open()
  }
  let wins = [], win, sig
  const settled = await dfSettle(async () => {
    wins = (await app.getWindows()).filter(w => w.isOnScreen && w.onCurrentSpace !== false && w.bounds.width >= 160 && w.bounds.height >= 120)
    win = base ? wins.find(w => mine(w.title)) ?? wins.find(w => w.title.toLowerCase().includes(base)) : wins[0]
    const next = win && JSON.stringify([win.windowId, win.title, win.bounds]), same = !!next && next === sig
    sig = next
    return same
  }, 2000)
  const shown = win ?? wins[0]
  if (!shown) throw Error("「" + name + "」没有出现窗口" + (base ? "，文件可能没打开" : "") + "，请截图核对。")
  ;(globalThis.dfKnown ??= {})[app.appHandle] = wins.map(w => w.windowId)
  const w = await app.getWindow(shown.windowId)
  // In front by now, so nothing moves: the session learns which app the next line goes on in (#574).
  if (stray) await app.activate().catch(() => undefined)
  if (quiet) return [app, w]
  inspect("已打开「" + name + "」" + (reopened ? "，已先关掉旧窗口并重新读入文件" : "") + (base && !win ? "，但窗口标题里没有「" + base + "」，文件可能还在加载或没打开" : "") + (settled ? "" : "（窗口仍在变化）") +
    "。返回 [应用, 窗口]，窗口 " + shown.windowId + "「" + shown.title.slice(0, 100) + "」：\n" + await dfFind(w, [], 4000))
  return [app, w]
}
// Top-level names are not on globalThis by themselves; a program looking there took the helpers for missing.
Object.assign(globalThis, { dfFind, dfReadPage, dfMenu, dfDialog, dfPasteFile, dfOpen })
`

// Installed apps by every name the panel read (localized as Finder shows it, bundle and file names), folded like the
// block list; "" marks a name two apps share. Defined with the helpers for dfOpen.
export function appNames(apps: readonly Known[]) {
  const names: Record<string, string> = {}
  for (const k of apps) for (const n of [k.name, ...k.aliases]) {
    const key = n.normalize('NFKC').trim().toLowerCase()
    if (key) names[key] = (names[key] ?? k.id) === k.id ? k.id : ''
  }
  return '\nvar dfNames = ' + JSON.stringify(names) + '\n'
}

export type Front = { name: string, id: string, pid: number }

// The request's first clause, and the installed apps it names by any name the panel read.
const headOf = (text: string) => text.split(/[，,。；;\n]/u, 1)[0].slice(0, 120).toLowerCase()
export const named = (text: string, names: ReadonlyMap<string, string>) => {
  const head = headOf(text)
  return [...names].filter(([name]) => name.length > 1 && head.includes(name.toLowerCase()))
}

// Hints only. A name in the request never grants access or chooses a window.
// One running app the request names is read first, otherwise the front app;
// the caller has already removed blocked apps from the front candidates.
// last: the app the session's last line worked in (its pid, id or name), read when the line names no app.
// start: the one app the line names may be started when it is not running (#586; the caller checked the line and the block list).
// Never on Windows, whose app list has no pids for the read to select by.
export function discover(text: string, names: ReadonlyMap<string, string>, front?: Front, order: Front[] = [], teach = false, last?: string, start = false) {
  const head = headOf(text), aliases = named(text, names)
  start &&= !win
  // Generic words from the request: quoted text, codes such as order numbers, short phrases.
  const words = [...new Set([...text.matchAll(/[“"「『‘]([^”"」』’]{1,40})[”"」』’]/gu)].map(m => m[1])
    .concat(text.match(/[A-Za-z0-9][\w.-]{2,}/g) ?? [], text.split(/[\s，,。；;：:、！!？?“”"「」『』‘’'（）()]+|的|和|与|把|将|并|再|然后/u)
      .filter(w => w && w.length >= 2 && w.length <= 6)))].slice(0, 8)
  return String.raw`
var dfFound = typeof dfDiscover === "function" ? await dfDiscover(${JSON.stringify(head)},${JSON.stringify(aliases)},${JSON.stringify(front ?? null)},${JSON.stringify(order)},${JSON.stringify(words)}${teach ? ',true' : last || start ? ',false,' + JSON.stringify(last ?? null) + (start ? ',true' : '') : ''}) : undefined
var dfApp = dfFound?.app, dfWin = dfFound?.win, dfTree = undefined
`
}

export function openApp(query: string) {
  // Kept as dfApp and dfWin, so the next line can go on in the same window (#574).
  return `var [dfApp, dfWin] = await dfOpen(${JSON.stringify(query)})\n`
}

// DSH drags only between two points of one window, and the drop lands in the frontmost window at that screen point. For
// drag(from, to, { into }) the other window comes to the front, the source slides under the drop point without changing size,
// so nothing in it reflows, and slides back afterwards. The other window's newest picture is shown last, so the read after the
// program is not of the source, which a drop leaves unchanged.
export const dropHelpers = String.raw`
if (!cua.dfGet) { cua.dfGet = cua.getApp; cua.getApp = async (...args) => {
  const app = await cua.dfGet(...args), get = app.getWindow, pause = ms => new Promise(r => setTimeout(r, ms))
  app.getWindow = async id => {
    const w = await get(id), drag = w.drag
    w.dfRect = async () => (await app.getWindows()).find(x => x.windowId === id)?.bounds
    w.dfFront = async () => { await w.getAccessibilityTree({ maxDepth: 1 }); await w.performAction("0", "AXRaise"); await app.activate() }
    w.drag = async (from, to, { into, ...options } = {}) => {
      if (!into || into.windowId === id) return drag(from, to, options)
      if (!into.dfRect) throw Error("into 要传 getWindow 得到的目标窗口对象。")
      const size = async v => options.relative ? { width: 1000, height: 1000 } : v.getScreenshot()
      const move = async (x, y) => { await w.getAccessibilityTree({ maxDepth: 1 }); await w.performAction("0", "AXWindow.AXPosition.Set", { x, y })
        await dfSettle(async () => { const r = await w.dfRect(); return !!r && Math.abs(r.x - x) < 2 && Math.abs(r.y - y) < 2 }, 1500) }
      await into.dfFront()
      const home = await w.dfRect(), goal = await into.dfRect(), shot = await size(into)
      if (!home || !goal || !(to[0] >= 0 && to[1] >= 0 && to[0] < shot.width && to[1] < shot.height)) throw Error("来源或目标窗口不在屏幕上，或终点不在目标窗口的截图里，没有拖动。")
      const x = goal.x + to[0] * goal.width / shot.width, y = goal.y + to[1] * goal.height / shot.height
      const under = (at, start, length) => Math.min(Math.max(start, at - length + 8), at - 8)
      const left = under(x, home.x, home.width), top = under(y, home.y, home.height), moved = left !== home.x || top !== home.y
      if (moved) await move(left, top)
      const now = await w.dfRect(), own = await size(w)
      const out = await drag(from, [Math.round((x - now.x) * own.width / now.width), Math.round((y - now.y) * own.height / now.height)], options).finally(() => pause(700).then(() => moved && move(home.x, home.y)).catch(() => {}))
      await into.getScreenshot().then(shot => inspect("拖放后的目标窗口：", shot), () => {})
      return out
    }
    return w
  }
  return app
} }
`
