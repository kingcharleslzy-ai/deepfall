// Offline checks of the shared src/ on a simulated Windows (process.platform = 'win32'), and that the Mac
// branch is untouched. Bundles each module with the repository's own esbuild; nothing touches a real desktop.
// Run from the repository root: node --test native/windows/tests/src.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { createRequire, syncBuiltinESMExports } from 'node:module'
import { build } from 'esbuild'
import { nativeProtocol } from '@deepseek-ai/dsh-cua/native-schema'

const out = mkdtempSync(join(tmpdir(), 'df-src-'))
const calls = []
globalThis.__dfExecCalls = calls
// node:child_process is replaced, so a Windows path that still ran /usr/bin/getconf or plutil would show here.
const spy = { name: 'spy', setup(b) {
  b.onResolve({ filter: /^node:child_process$/ }, () => ({ path: 'cp', namespace: 'spy' }))
  b.onLoad({ filter: /.*/, namespace: 'spy' }, () => ({ contents: `
    const rec = (n) => (...a) => { globalThis.__dfExecCalls.push([n, a[0]]); throw Object.assign(Error('spawn blocked'), { code: 'ENOENT' }) }
    export const execFileSync = rec('execFileSync'), execFile = rec('execFile'), spawn = rec('spawn')`, loader: 'js' }))
} }
async function load(name, platform) {
  const file = join(out, `${name}-${platform}.mjs`)
  await build({ entryPoints: [`src/${name}.ts`], bundle: true, platform: 'node', format: 'esm', outfile: file, plugins: [spy], logLevel: 'silent',
    // Each bundle sees one platform: the module-level `win` is decided at load.
    banner: { js: `Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)}, configurable: true });` } })
  return import(pathToFileURL(file).href)
}
const real = process.platform
const ctx = () => ({ get: () => undefined, logger: { warn() {}, info() {} }, effect() {} })

test('Windows tools: no Apple tools, no office engine, PowerShell in the foreground', async () => {
  const win = await load('control', 'win32')
  assert.deepEqual([...win.open].sort(), ['edit', 'pwsh', 'read', 'read_image', 'web_fetch', 'web_search'])
  const mac = await load('control', 'darwin')
  assert.equal(mac.open.size, 12)
  assert.ok(mac.open.has('apple_schedule') && mac.open.has('apple_wallpaper') && mac.open.has('bash'))
  Object.defineProperty(process, 'platform', { value: real })
})

test('Windows read-back reuses the selected app object; the Mac keeps its pid selection', async () => {
  const win = await load('control', 'win32')
  const w = win.refresh('Notepad', 'h1', 'w1', false, 0)
  assert.match(w, /globalThis\.dfApps\?\.\[appHandle\]/)
  assert.doesNotMatch(w, /a\.isRunning && a\.pid/)
  assert.doesNotMatch(w, /目标应用已退出运行/)
  const mac = await load('control', 'darwin')
  const m = mac.refresh('Notepad', 'h1', 'w1', false, 0)
  assert.match(m, /cua\.getApp\(String\(alive\[0\]\.pid\)\)/)
  assert.doesNotMatch(m, /dfApps/)
  Object.defineProperty(process, 'platform', { value: real })
})

test('Windows rules are smaller than the Mac fixed input of 8,020 bytes', async () => {
  const { winHelpers } = await load('win', 'win32')
  const { guidance, helpers } = await load('desktop', 'win32')
  const winGuidance = guidance(false)
  assert.match(helpers, /guide_screen:\s*\(args\)\s*=>\s*tools\.guide_screen\(args\)/)
  assert.ok(Buffer.byteLength(winGuidance) < 8020, String(Buffer.byteLength(winGuidance)))
  assert.doesNotMatch(winGuidance, /apple_|⌘|osascript|mdfind|DSH_OFFICE|document_render/)
  assert.match(winGuidance, /主动引导/)
  assert.match(winGuidance, /details:true/)
  assert.match(winGuidance, /guide_screen/)
  assert.match(winHelpers, /cua\.getApp = async/)
  Object.defineProperty(process, 'platform', { value: real })
})

test('Guide plans resolve only real snapshot ids and allow the one read-only overlay tool', async () => {
  for (const platform of ['darwin', 'win32']) {
    const t = await load('teach', platform)
    const tree = 'AX scope=window offsets=UTF-16 bounds=global-points\n- [1] AXWindow "Photos" bounds=[100,80,800,600]\n  - [2] AXButton "Quick Selection" bounds=[310,200,52,42]\n  - [3] AXTextField "Name" bounds=[220,300,300,36]'
    const snap = t.snapshot(tree, { gen: 4, pid: 42, windowId: 9001 }, { n: 0 }, '照片')
    assert.ok(snap && snap.items.size === 2)
    const plan = t.guidePlan({ marks: [
      { type: 'box', ref: 1, color: '#00e5ff' },
      { type: 'arrow', ref: 1, color: '#00e5ff', side: 'bottom' },
      { type: 'bubble', ref: 1, text: '  1. Select the quick tool  ', color: '#ffd60a', tone: 'dark', fontSize: 18, typing: false },
      { type: 'note', text: 'Tip: press W for the quick tool', color: '#ffe66d', fontSize: 24 },
      { type: 'ellipse', ref: 1, color: '#ff453a' },
      { type: 'underline', ref: 2, color: '#32d74b' },
      { type: 'highlight', ref: 2, color: '#ffe66d' },
      { type: 'spot', ref: 1, color: '#bf5af2' },
    ] }, snap, 4)
    assert.deepEqual(plan.window, [100, 80, 800, 600])
    assert.equal(plan.windowId, 9001)
    assert.equal(plan.duration, 30)
    assert.deepEqual(plan.marks.map(m => m.type), ['box', 'arrow', 'bubble', 'note', 'ellipse', 'underline', 'highlight', 'spot'])
    assert.equal(plan.marks[0].color, '#00E5FF')
    assert.equal(plan.marks[1].side, 'bottom')
    assert.equal(plan.marks[2].text, '1. Select the quick tool')
    assert.equal(plan.marks[2].tone, 'dark')
    assert.equal(plan.marks[2].fontSize, 18)
    assert.equal(plan.marks[2].typing, false)
    assert.equal(plan.marks[3].color, '#FFE66D')
    assert.equal(plan.marks[3].fontSize, 24)
    assert.equal(plan.marks[3].typing, true)
    assert.equal(plan.marks[3].rect, undefined)
    assert.deepEqual(plan.marks[4].rect, [310, 200, 52, 42])
    assert.equal(plan.marks[7].type, 'spot')
    const lasting = t.guidePlan({ duration: 0, marks: [{ type: 'note', text: '一直显示到用户操作' }] }, snap, 4)
    assert.equal(lasting.duration, 0)
    const long = t.guidePlan({ duration: 600, marks: [{ type: 'note', text: '十分钟' }] }, snap, 4)
    assert.equal(long.duration, 600)
    assert.throws(() => t.guidePlan({ duration: -1, marks: [{ type: 'note', text: 'x' }] }, snap, 4), /duration/)
    assert.throws(() => t.guidePlan({ duration: 1.5, marks: [{ type: 'note', text: 'x' }] }, snap, 4), /duration/)
    const defaults = t.guidePlan({ marks: [{ type: 'note', text: '默认字号' }, { type: 'bubble', text: '默认字号' }] }, snap, 4)
    assert.equal(defaults.marks[0].fontSize, 18)
    assert.equal(defaults.marks[1].fontSize, 16)
    assert.equal(defaults.marks[0].color, '#FFE66D')
    assert.equal(defaults.marks[0].typing, true)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'note', text: 'ok', typing: 'yes' }] }, snap, 4), /typing/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', ref: 99 }] }, snap, 4), /不在最近一次读取/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', ref: 1, color: 'red' }] }, snap, 4), /#RRGGBB|十六进制/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'bubble', text: '   ' }] }, snap, 4), /text/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'note', text: 'ok', fontSize: 40 }] }, snap, 4), /fontSize/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'bubble', text: 'ok', fontSize: 21 }] }, snap, 4), /气泡是 12 到 20/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'bubble', text: '字'.repeat(121) }] }, snap, 4), /气泡最多 120/)
    assert.throws(() => t.guidePlan({ marks: Array.from({ length: 65 }, () => ({ type: 'note', text: 'x' })) }, snap, 4), /最多 64/)
    const dense = t.guidePlan({ marks: Array.from({ length: 64 }, (_, i) => ({ type: i % 2 ? 'arrow' : 'note', rect: [10 + i, 20, 14, 14], text: i % 2 ? undefined : `项目${i / 2}` })) }, snap, 4,
      { windowId: 9001, width: 800, height: 600, bounds: { x: 100, y: 80, w: 800, h: 600 } })
    assert.equal(dense.marks.length, 64)
    assert.deepEqual(dense.marks[0].rect, [110, 100, 14, 14])
    assert.deepEqual(dense.marks[1].rect, [111, 100, 14, 14])
    assert.throws(() => t.guidePlan({ marks: [{ type: 'ellipse' }] }, snap, 4), /ellipse.*ref|ref 编号/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'star', ref: 1 }] }, snap, 4), /\.type/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', ref: 1 }] }, snap, 3), /最新窗口读取/)
    // Canvas/game labels use screenshot pixels; the host maps them to the native window exactly like CUA mouse input.
    const shot = { windowId: 9001, width: 400, height: 300, bounds: { x: 100, y: 80, w: 800, h: 600 } }
    const pixels = t.guidePlan({ marks: [
      { type: 'box', rect: [50, 30, 20, 10], color: '#00E5FF' },
      { type: 'arrow', rect: [50, 30, 20, 10], color: '#00E5FF' },
      { type: 'note', rect: [50, 30, 20, 10], text: '白色羊毛' },
      { type: 'note', x: 100, y: 80, text: '目标点' },
    ] }, snap, 4, shot)
    assert.deepEqual(pixels.marks[0].rect, [200, 140, 40, 20])
    assert.deepEqual(pixels.marks[1].rect, [200, 140, 40, 20])
    assert.deepEqual(pixels.marks[2].rect, [200, 140, 40, 20])
    assert.deepEqual(pixels.marks[3].rect, [300, 240, 2, 2])
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', rect: [1, 2, 3, 4] }] }, snap, 4), /同一窗口的最新截图/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', rect: [1, 2, 3, 4] }] }, snap, 4, { ...shot, windowId: 2 }), /同一窗口的最新截图/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', rect: [500, 2, 3, 4] }] }, snap, 4, shot), /不在最新截图范围/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', ref: 1, rect: [1, 2, 3, 4] }] }, snap, 4, shot), /只能选一种/)
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', rect: [1, 2, 0, 4] }] }, snap, 4, shot), /宽和高必须大于 0/)
    // A screenshot alone is enough for custom-drawn/canvas content; no getState tree is required for rect labels.
    const shotOnly = t.guidePlan({ marks: [{ type: 'note', rect: [10, 20, 30, 40], text: '快捷栏', typing: false }] }, undefined, undefined, shot)
    assert.equal(shotOnly.windowId, 9001)
    assert.equal(shotOnly.pid, 0)
    assert.deepEqual(shotOnly.window, [100, 80, 800, 600])
    assert.deepEqual(shotOnly.marks[0].rect, [120, 120, 60, 80])
    assert.throws(() => t.guidePlan({ marks: [{ type: 'box', ref: 1 }] }, undefined, undefined, shot), /details:true/)
    const old = t.pick('[1] Click the tool', snap, 4)
    assert.equal(old.text, 'Click the tool')
    assert.deepEqual(old.mark.marks.map(m => m.type), ['box', 'bubble'])
    assert.equal(old.mark.marks[1].text, 'Click the tool')
    assert.equal(old.mark.marks[1].typing, true)
    assert.equal(old.mark.duration, 30)
    // A late answer from an older read never marks the current window, and a read-only guide can still be called.
    assert.equal(t.pick('[1] Click', snap, 3).mark, undefined)
    assert.equal(t.teachGate('cua_run_code', 'guide_screen', false, {}, new Set(), new Set()), undefined)
    assert.equal(t.teachGate('cua_run_code', 'guide_screen', true, {}, new Set(), new Set()), undefined)
    assert.ok(t.teachGate('cua_run_code', 'bash', false, {}, new Set(), new Set()))
    assert.equal(t.teachGate('cua_run_code', 'cua', true, { method: 'getApp', params: { selector: 'calc.exe' } }, new Set(), new Set(['calc.exe'])), undefined)
    assert.ok(t.teachGate('cua_run_code', 'cua', true, { method: 'getApp', params: { selector: 'notepad.exe' } }, new Set(), new Set(['calc.exe'])))
    assert.ok(t.teachGate('cua_run_code', 'cua', true, { method: 'click', params: {} }, new Set(), new Set()))
    assert.match(t.teachRules, /guide_screen/)
    assert.match(t.teachRules, /底色/)
    // Native Windows detailed tree (pid/hwnd ids, no header, Window root, flags before the quoted label).
    const winTree = '- [42/100] Window "无标题 - 画图" patterns=["Transform", "Window"] bounds=[-9,-9,1938,1038]\n  - [42/100/4/3] MenuItem expanded=false "文件" patterns=["Invoke"] bounds=[5,34,60,40]\n  - [42/100/4/47] Button "橡皮擦" = "false" automationId="EraserTool" patterns=["Toggle"] bounds=[294,141,40,40]\n  - [42/100/4/160] Button expanded=false "Copilot" automationId="CopilotDropDownButton" patterns=["Invoke"] bounds=[1353,107,42,57]\n  - [42/100/4/190] Edit valueWritable=true "缩放" = "100%" automationId="EditableText" patterns=["Value"]'
    const ws = t.snapshot(winTree, { gen: 1, pid: 42, windowId: 100 }, { n: 0 }, '画图')
    assert.ok(ws, 'Windows detailed tree should produce a snapshot')
    assert.deepEqual(ws.window, { x: -9, y: -9, w: 1938, h: 1038 })
    assert.equal(ws.items.size, 3)
    assert.equal(ws.items.get(1).label, '文件')
    assert.equal(ws.items.get(2).label, '橡皮擦')
    assert.deepEqual(ws.items.get(2).rect, { x: 294, y: 141, w: 40, h: 40 })
    assert.equal(ws.items.get(3).label, 'Copilot')
    assert.match(ws.digest, /Button "Copilot"/)
    const wp = t.guidePlan({ marks: [{ type: 'ellipse', ref: 2, color: '#00E5FF' }] }, ws, 1)
    assert.deepEqual(wp.marks[0].rect, [294, 141, 40, 40])
    assert.equal(wp.pid, 42)
    // A shallow Windows read (no details) can omit every bounds field. The getState windows[] entry still
    // gives the real window frame, so screenshot-coordinate labels remain possible with zero UIA items.
    const shallow = '- [42/100] Window focused "Minecraft" patterns=["Transform", "Window"]\n  - [4/100/0] Other "Minecraft" automationId="TitleBar"'
    const fb = { x: 0, y: 0, w: 1920, h: 1020 }
    const noBounds = t.snapshot(shallow, { gen: 5, pid: 42, windowId: 100 }, { n: 0 }, 'Minecraft', fb)
    assert.ok(noBounds)
    assert.deepEqual(noBounds.window, fb)
    assert.equal(noBounds.items.size, 0)
    const noBoundsPlan = t.guidePlan({ marks: [{ type: 'note', rect: [10, 20, 30, 40], text: '快捷栏', typing: false }] }, noBounds, 5,
      { windowId: 100, width: 960, height: 510, bounds: fb })
    assert.deepEqual(noBoundsPlan.marks[0].rect, [20, 40, 60, 80])
  }
  Object.defineProperty(process, 'platform', { value: real })
})

test('The block list matches a picked Windows app by its id and name, also in PowerShell', async () => {
  const { installBlocklist } = await load('blocklist', 'win32')
  const list = installBlocklist(ctx(), () => [], () => {})
  await list.ready
  const exe = 'C:\\Program Files\\WPS\\office6\\wps.exe'
  await list.add('WPS Office', exe)
  assert.ok(list.check({ method: 'getApp', params: { selector: exe } }))
  assert.ok(list.blocked({ name: 'wps office' }))
  assert.equal(list.blocked({ name: '记事本' }), undefined)
  assert.ok(list.mentioned(`Start-Process "${exe}"`))
  assert.equal(list.mentioned('Get-ChildItem C:\\Users'), undefined)
  assert.ok(list.mentioned('Start-Process app.deepfall.panel'))
  const mac = (await load('blocklist', 'darwin')).installBlocklist(ctx(), () => [], () => {})
  await mac.ready
  await mac.add('WPS Office', 'cn.wps.Office')
  assert.equal(mac.mentioned('Start-Process cn.wps.Office'), undefined)
  assert.ok(mac.mentioned('open -b cn.wps.Office'))
  Object.defineProperty(process, 'platform', { value: real })
})

test('Settings find keeps DSH apps named displayName (Windows) or name (Mac), and the pick can be added and removed', async () => {
  const { installBlocklist, pickApps } = await load('blocklist', 'win32')
  const exe = 'C:\\Windows\\System32\\calc.exe'
  const found = pickApps([{ id: exe, displayName: '计算器', identity: null, isRunning: false }, { id: 'com.apple.calculator', name: 'Calculator' },
    { id: 'x' }, { displayName: 'no id' }, null, 'calc'])
  assert.deepEqual(found, [{ id: exe, name: '计算器' }, { id: 'com.apple.calculator', name: 'Calculator' }])
  assert.deepEqual(pickApps(undefined), [])
  assert.equal(pickApps(Array.from({ length: 80 }, (_, i) => ({ id: `a${i}`, displayName: `A${i}` }))).length, 50)
  const list = installBlocklist(ctx(), () => [], () => {})
  await list.ready
  await list.add(found[0].name, found[0].id)
  assert.ok(list.check({ method: 'getApp', params: { selector: exe } }))
  assert.ok(list.blocked({ name: '计算器' }))
  await list.remove(found[0].id)
  assert.equal(list.check({ method: 'getApp', params: { selector: exe } }), undefined)
  assert.deepEqual(list.list(), [])
  Object.defineProperty(process, 'platform', { value: real })
})

// index.ts starts a clean session when the list it opened with is no longer the list: every real change is a new
// array, a repeated add is not, so an app taken off the list is not refused from the old conversation.
test('A block list change, and only a real one, gives the list a new identity for stale()', async () => {
  for (const platform of ['win32', 'darwin']) {
    const list = (await load('blocklist', platform)).installBlocklist(ctx(), () => [], () => {})
    await list.ready
    const opened = list.list()
    assert.equal(list.list(), opened)
    await list.add('计算器', 'calc.exe')
    const added = list.list()
    assert.notEqual(added, opened)
    await list.add('计算器', 'calc.exe')
    assert.equal(list.list(), added)
    await list.remove('calc.exe')
    assert.notEqual(list.list(), added)
    assert.deepEqual(list.list(), [])
  }
  Object.defineProperty(process, 'platform', { value: real })
})

// The helper's own admission: DSH's native wire schema (the generator the helpers are built from) and,
// where it is installed (macOS only), the Mac helper's shipped copy, checked with a JSON Schema validator.
test('Every request Deepfall sends straight to the CUA helper passes the real native schema', async () => {
  const Ajv = createRequire(import.meta.url)('ajv/dist/2020.js').default
  const shipped = 'node_modules/@deepseek-ai/dsh-cua-macos/native/protocol.schema.json'
  const schemas = [JSON.parse(nativeProtocol().json), ...existsSync(shipped) ? [JSON.parse(readFileSync(shipped, 'utf8'))] : []]
  const checks = schemas.map(s => new Ajv({ strict: false, allErrors: true }).compile(s))
  const sent = []
  const admit = (method, params) => { for (const ok of checks) assert.ok(ok({ id: String(sent.length), method, params }), method + ' ' + JSON.stringify(ok.errors)) }
  const { findAppsParams } = await load('blocklist', 'win32')
  for (const q of ['计算器', '  ', undefined]) admit('findApps', findAppsParams(q))
  assert.deepEqual(findAppsParams(' 记事本 '), { query: '记事本', maxAppMatches: 50 })
  assert.equal(checks[0]({ id: '0', method: 'findApps', params: { query: '记事本' } }), false)
  const { probeFrame } = await load('frame', 'win32')
  const replies = { listApps: [{ pid: 42, name: 'Notepad' }], getApp: { appHandle: 'h1' },
    listWindows: [{ windowId: 'w1', isOnScreen: true, bounds: { width: 800, height: 600 } }], screenshot: { data: 'x' } }
  assert.equal(await probeFrame(async (method, params) => { admit(method, params); sent.push(method); return replies[method] }, () => false), true)
  assert.deepEqual(sent, ['listApps', 'getApp', 'listWindows', 'screenshot'])
  Object.defineProperty(process, 'platform', { value: real })
})

test('Voice on Windows reads only the agreed folder and never runs getconf', async () => {
  const data = mkdtempSync(join(tmpdir(), 'df-data-'))
  process.env.DEEPFALL_DATA = data
  mkdirSync(join(data, 'tmp-voice'))
  calls.length = 0
  const { hear } = await load('voice', 'win32')
  const pcm = Buffer.alloc(3200)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8); header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22); header.writeUInt32LE(16000, 24); header.writeUInt32LE(32000, 28)
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40)
  const path = join(data, 'tmp-voice', `deepfall-voice-${randomUUID()}.wav`)
  writeFileSync(path, Buffer.concat([header, pcm]))
  let got
  const speech = { resolve: x => x, transcribe: async ({ audio }) => { got = audio; return { text: ' 打开记事本 ' } } }
  assert.deepEqual(await hear(speech, path, new AbortController().signal), { text: '打开记事本' })
  assert.equal(got.length, 44 + pcm.length)
  assert.equal(existsSync(path), false)
  const outside = join(tmpdir(), `deepfall-voice-${randomUUID()}.wav`)
  writeFileSync(outside, Buffer.concat([header, pcm]))
  assert.ok('error' in await hear(speech, outside, new AbortController().signal))
  rmSync(outside, { force: true })
  assert.deepEqual(calls.filter(c => /getconf|plutil|defaults/.test(String(c[1]))), [])
  rmSync(data, { recursive: true, force: true })
  delete process.env.DEEPFALL_DATA
  Object.defineProperty(process, 'platform', { value: real })
})

test('Windows panel pipe: one JSON line per message, split writes joined, close ends the host gently', { timeout: 20000 }, async () => {
  const name = process.platform === 'win32' ? `\\\\.\\pipe\\deepfall-test-${randomUUID()}` : join(mkdtempSync(join(tmpdir(), 'df-pipe-')), 'p')
  let side
  const lines = []
  const server = createServer(s => { side = s; s.setEncoding('utf8'); s.on('data', d => lines.push(...d.split('\n').filter(Boolean))) })
  await new Promise(r => server.listen(name, r))
  process.env.DEEPFALL_PANEL_PIPE = name
  calls.length = 0
  const { installPanel } = await load('panel', 'win32')
  const got = []
  let ended = false, term = 0
  const onTerm = () => term++
  process.on('SIGTERM', onTerm)
  const panel = installPanel(ctx(), async m => { got.push(m) }, async () => { ended = true })
  await new Promise(r => { const t = setInterval(() => { if (side) { clearInterval(t); r() } }, 10) })
  side.write('{"action":"submit","te')
  side.write('xt":"打开记事本"}\n{"action":"stop"}\nnot json\n')
  panel.send({ type: 'status', phase: 'active' })
  await new Promise(r => setTimeout(r, 100))
  assert.deepEqual(got, [{ action: 'submit', text: '打开记事本' }, { action: 'stop' }])
  assert.deepEqual(lines.map(l => JSON.parse(l)), [{ type: 'status', phase: 'active' }])
  assert.equal(await panel.scan('x.png', new AbortController().signal, 800), undefined)
  side.end()
  await new Promise(r => setTimeout(r, 100))
  assert.ok(ended)
  assert.equal(term, 1)
  assert.deepEqual(calls.filter(c => /plutil|defaults|mkfifo|open/.test(String(c[1]))), [])
  process.off('SIGTERM', onTerm)
  server.close()
  delete process.env.DEEPFALL_PANEL_PIPE
  Object.defineProperty(process, 'platform', { value: real })
})

// #574: the sandbox helpers against an in-memory cua whose rows look like DSH's on each platform (Windows lists no pids).
// bare: the running app has no window open and the focus is on none, which DSH fails with this error, until the system's open runs.
async function helperRun(platform, code, { running = [], pids = platform === 'darwin', bare = false } = {}) {
  const { helpers, appId } = await load('desktop', platform)
  const { winHelpers } = await load('win', 'win32')
  const log = [], up = new Set(running)
  const row = id => ({ id, displayName: id.split('.').pop(), isRunning: up.has(id), ...pids && up.has(id) ? { pid: 100 + id.length } : {} })
  const focused = () => { if (bare) throw Error('NATIVE_ERROR: Accessibility resolve window ID failed with error -25201') }
  const win = { getAccessibilityTree: async () => (focused(), '- AXWindow "t"\n  - [3] AXButton "个人收藏"'), getScreenshot: async () => 'shot' }
  const app = id => ({ appHandle: 'h-' + id, activate: async () => { focused(); log.push('activate:' + id); return { dispatched: true } }, show: async () => { focused(); log.push('show') },
    getWindows: async () => bare ? [] : [{ windowId: 'w1', title: id, bounds: { x: 0, y: 0, width: 900, height: 700 }, isOnScreen: true, onCurrentSpace: true }],
    getWindow: async () => win, getAccessibilityTree: async () => (focused(), '- AXApplication') })
  const ids = ['com.apple.Photos', 'com.apple.calculator', 'com.apple.Notes']
  const cua = {
    getCapabilities: async () => ({ sessionLocked: false, permissions: { accessibility: true }, appLevelAccessibility: true }),
    listApps: async () => { log.push('listApps'); return ids.map(row) },
    findApps: async q => ids.filter(id => q === null || id.toLowerCase().includes(String(q).toLowerCase())).map(id => ({ ...row(id), isRunning: false })),
    getApp: async selector => {
      log.push('getApp:' + selector)
      const id = ids.find(i => i === selector || String(100 + i.length) === selector) ?? selector
      up.add(id)
      return app(id)
    },
  }
  const out = []
  const body = helpers + (platform === 'win32' ? winHelpers : '') + code
  const cp = createRequire(import.meta.url)('node:child_process'), kept = cp.execFile
  cp.execFile = (file, args, _, done) => { log.push([file, ...args].join(' ')); bare = false; done(null, '', '') }
  syncBuiltinESMExports()
  try { await new (async () => {}).constructor('tools', 'cua', 'inspect', body)({ df_app_id: ({ name }) => appId([], name) }, cua, (...v) => out.push(v.map(String).join(' '))) } finally { cp.execFile = kept; syncBuiltinESMExports() }
  Object.defineProperty(process, 'platform', { value: real })
  return { log, out: out.join('\n') }
}

test('#574 front rule: an app getApp starts comes forward once, a running one stays behind, on Mac and Windows', async () => {
  for (const platform of ['darwin', 'win32']) {
    const started = await helperRun(platform, 'await cua.getApp("com.apple.calculator")')
    assert.deepEqual(started.log.filter(l => l.startsWith('activate')), ['activate:com.apple.calculator'], platform)
    const running = await helperRun(platform, 'await cua.getApp("com.apple.calculator")', { running: ['com.apple.calculator'] })
    assert.deepEqual(running.log.filter(l => l.startsWith('activate')), [], platform)
    // A pid is a running app: no listing, no activation (the Mac read-back selects by pid after every action).
    const byPid = await helperRun(platform, 'await cua.getApp("120")', { running: ['com.apple.calculator'] })
    assert.deepEqual(byPid.log, ['getApp:120'], platform)
  }
})

test('#574 explicit open: dfOpen brings the app forward itself, once, whether it was running or not', async () => {
  for (const platform of ['darwin', 'win32']) for (const running of [[], ['com.apple.Photos']]) {
    const r = await helperRun(platform, 'var [dfApp, dfWin] = await dfOpen("com.apple.Photos"); inspect(dfApp.appHandle)', { running })
    assert.deepEqual(r.log.filter(l => l.startsWith('activate')), ['activate:com.apple.Photos'], platform + ' ' + running)
    assert.match(r.out, /h-com\.apple\.Photos$/)
  }
  // Running with no window open: asked once through the system, as a click on the Dock icon, without the 4 s wait for an answer.
  const t = Date.now(), r = await helperRun('darwin', 'var [dfApp, dfWin] = await dfOpen("com.apple.Photos"); inspect(dfApp.appHandle)', { running: ['com.apple.Photos'], bare: true })
  assert.deepEqual(r.log.filter(l => /^(?:\/|show|activate)/.test(l)), ['/usr/bin/open -b com.apple.Photos', 'activate:com.apple.Photos'])
  assert.match(r.out, /h-com\.apple\.Photos$/)
  assert.ok(Date.now() - t < 3000)
  const { openApp } = await load('desktop', 'darwin')
  assert.equal(openApp('com.apple.Photos'), 'var [dfApp, dfWin] = await dfOpen("com.apple.Photos")\n')
  Object.defineProperty(process, 'platform', { value: real })
})

test('#574 follow-up: keep a running target, fall back if it quit, never read another app for a launch', async () => {
  for (const platform of ['darwin', 'win32']) {
    const { discover } = await load('desktop', platform)
    const names = new Map([['照片', 'com.apple.Photos'], ['计算器', 'com.apple.calculator']])
    const front = { name: '照片', id: 'com.apple.Photos', pid: 116, windowId: 'w1' }
    const read = (text, running) => helperRun(platform, discover(text, names, front, [], false, 'com.apple.Notes'), { running })
    const both = ['com.apple.Photos', 'com.apple.Notes']
    assert.deepEqual((await read('再看一眼', both)).log, ['listApps', platform === 'win32' ? 'getApp:com.apple.Notes' : 'getApp:115'])
    assert.deepEqual((await read('再看一眼', [front.id])).log, ['listApps', platform === 'win32' ? 'getApp:com.apple.Photos' : 'getApp:116'])
    for (const text of ['切换到个人收藏', '打开计算器算一下', '计算器算一下'])
      assert.deepEqual((await read(text, both)).log, ['listApps'])
  }
  Object.defineProperty(process, 'platform', { value: real })
})

// The control loop driven through its own DSH hooks with a fake context: which local step each line takes.
async function session(platform, { blocked = () => undefined, effort = 'off', teach = false } = {}) {
  const { installControl } = await load('control', platform)
  const on = {}
  let code
  const fctx = { on: (n, f) => { (on[n] ??= []).push(f) }, get: n => n === 'cuaPrograms' ? {} : undefined, tools: { get: () => ({}), guard() {},
    async execute({ calls }) { code = JSON.parse(calls[0].arguments).code; return { results: [] } } },
    effect() {}, emit() {}, logger: { warn() {}, info() {} } }
  const sel = { provider: 'deepseek-official', model: 'deepseek-flash', reasoningEffort: effort }
  const followed = []
  const inbox = { nextTurn: [], nextStep: [], clear() { this.nextTurn.length = 0; this.nextStep.length = 0 } }
  const agent = { status: 'idle', inbox, model: { current: () => sel }, session: { id: 's1', readEvents: async () => [], surface: { nodes: [] } }, followed, followup(message) { followed.push(message) }, cancel() {} }
  const names = new Map([['照片', 'com.apple.Photos'], ['备忘录', 'com.apple.Notes']])
  const known = [{ id: 'com.apple.Photos', name: '照片', aliases: [] }, { id: 'com.apple.Notes', name: '备忘录', aliases: [] }]
  const bl = { blocked, record() {}, check: () => undefined, selector: () => undefined }
  const sent = [], traces = []
  const ctl = installControl(fctx, () => names, () => known, () => ({ frontmost: { name: '照片', id: 'com.apple.Photos', pid: 77 }, order: [] }),
    async () => undefined, bl, (_, view, reply, kind, mark) => sent.push({ phase: view.phase, reply, kind, mark }), { write: async () => '', restore() {} }, (_, t) => traces.push(t))
  await ctl.command(agent, 'start', teach ? 'teach' : undefined)
  const messages = []
  let n = 0, step
  const line = async text => {
    const signal = new AbortController().signal, toolStep = { declarations: [{ name: 'cua_run_code' }] }
    step = { toolStep, signal }
    for (const f of on['system-prompt/assemble']) f({}, { agent, toolStep, signal }, () => {})
    messages.push({ id: 'm' + ++n, source: { kind: 'user' }, content: [{ type: 'text', text }] })
    code = undefined
    await on['agent/pre-step'][0]({ agent, signal, messages, turn: n, step: 1, modelSelection: sel }, async () => ({ kind: 'enter', messages }))
    return { detail: ctl.status(agent).detail, code }
  }
  // One program's cua operations as DSH reports them.
  const ops = (...list) => {
    const token = {}
    for (const f of on['tools/pre-execute']) f({ agent, toolStep: step.toolStep, name: 'cua_run_code', token }, () => {})
    for (const [method, params, value] of list) for (const f of on['tools/result'])
      f({ agent, toolStep: step.toolStep, name: 'cua', parent: { token }, arguments: { method, params } }, { isError: false, value })
  }
  const end = (reply, kind = 'stop') => {
    if (reply) for (const f of on['session/event']) f(agent.session, { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: reply }] } } })
    for (const f of on['session/event']) f(agent.session, { type: 'turn/end', data: { reason: { kind } } })
    for (const f of on['agent/status']) f({ agent, status: 'idle' })
  }
  // One top-level tool call or a program's cua operation as DSH starts it (the heartbeat), and a top-level result.
  const exec = (name, args) => on['tools/execute'][0]({ agent, toolStep: step.toolStep, name, arguments: args }, () => {})
  const result = (name, res) => { for (const f of on['tools/result']) f({ agent, toolStep: step.toolStep, name }, res) }
  return { line, ops, end, ctl, agent, on, sent, traces, exec, result }
}
const opened = [['getApp', { selector: 'com.apple.Photos' }, { appHandle: 'h1', bundleId: 'com.apple.Photos', name: '照片', running: true }], ['activate', { appHandle: 'h1' }, { dispatched: true }]]

test('#574 later lines: the open shortcut and the warm read of the last app, Mac; Windows keeps the warm target', async () => {
  const mac = await session('darwin')
  const first = await mac.line('打开照片')
  assert.equal(first.detail, '本机正在处理明确指令。')
  assert.equal(first.code, 'var [dfApp, dfWin] = await dfOpen("com.apple.Photos")\n')
  mac.ops(...opened); mac.end()
  assert.equal(mac.ctl.status(mac.agent).target, 'com.apple.Photos')
  const second = await mac.line('再看一眼')
  assert.equal(second.detail, '正在读取目标窗口。')
  assert.match(second.code, /dfDiscover\("再看一眼",\[\],.*,false,"com\.apple\.Photos"\)/)
  mac.end()
  const third = await mac.line('打开备忘录')
  assert.equal(third.detail, '本机正在处理明确指令。')
  assert.match(third.code, /dfOpen\("com\.apple\.Notes"\)/)
  // The last app quits: the next short line still gets a preview.
  mac.ops(['listApps', {}, [{ id: 'com.apple.Notes', name: '备忘录', isRunning: true, pid: 9 }]]); mac.end()
  assert.equal(mac.ctl.status(mac.agent).target, undefined)
  assert.equal((await mac.line('切换到个人收藏')).detail, '正在读取目标窗口。')
  // A new conversation starts with no warm target.
  for (const f of mac.on['agent/disposed']) f({ agent: mac.agent })
  await mac.ctl.command(mac.agent, 'start')
  assert.equal(mac.ctl.status(mac.agent).target, undefined)
  const win = await session('win32')
  assert.equal((await win.line('打开照片')).detail, '正在读取目标窗口。')
  win.ops(...opened); win.end()
  assert.equal(win.ctl.status(win.agent).target, 'com.apple.Photos')
  Object.defineProperty(process, 'platform', { value: real })
})

test('Guide tool plan shows immediately on its own call and never waits for the final reply', async () => {
  const c = await session('darwin', { teach: true })
  await c.line('告诉我先点哪里')
  const tree = 'AX scope=window offsets=UTF-16 bounds=global-points\n- [1] AXWindow "照片" bounds=[100,80,800,600]\n  - [2] AXButton "Quick Selection" bounds=[310,200,52,42]'
  c.ops(['getApp', { selector: '42' }, { appHandle: 'h1', bundleId: 'com.apple.Photos', name: '照片', running: true }])
  c.ops(['getState', { appHandle: 'h1', windowId: '9001' }, { tree, windowId: '9001', windows: [{ windowId: '9001', appName: '照片' }] }])
  const delivered = []
  assert.match(c.ctl.guide(c.agent, { marks: [
    { type: 'box', ref: 1, color: '#00E5FF' },
    { type: 'arrow', ref: 1, color: '#00E5FF' },
    { type: 'bubble', ref: 1, text: '1. 选择快速选择工具（W）', color: '#FFD60A', tone: 'dark' },
  ] }, plan => delivered.push(plan)), /立即显示/)
  // Already on screen before any final text or turn end, so a later tool call or user Stop cannot lose it.
  assert.equal(delivered.length, 1)
  assert.deepEqual(delivered[0].marks.map(m => m.type), ['box', 'arrow', 'bubble'])
  assert.equal(delivered[0].pid, 42)
  assert.equal(delivered[0].windowId, 9001)
  c.end('按屏幕上的提示做这一步。')
  const shown = c.sent.at(-1)
  assert.equal(shown.reply, '按屏幕上的提示做这一步。')
  assert.equal(shown.mark, undefined) // no duplicate replay at the final reply
  // The next line starts with no plan: a plain sentence must not bring the previous overlay back.
  await c.line('然后呢')
  c.end('完成后再告诉我。')
  assert.equal(c.sent.at(-1).mark, undefined)
  Object.defineProperty(process, 'platform', { value: real })
})

test('Ordinary Windows sessions guide on canvas pixels immediately with sticky notes and typing', async () => {
  const c = await session('win32')
  await c.line('教我怎么选这个工具，先别帮我点')
  const tree = 'AX scope=window offsets=UTF-16 bounds=global-points\n- [1] AXWindow "照片" bounds=[100,80,800,600]\n  - [2] AXButton "Quick Selection" bounds=[310,200,52,42]'
  c.ops(['getApp', { selector: '42' }, { appHandle: 'h1', bundleId: 'com.apple.Photos', name: '照片', running: true }])
  c.ops(['getState', { appHandle: 'h1', windowId: '9001', details: true, showDiff: false }, { tree, windowId: '9001', windows: [{ windowId: '9001', appName: '照片' }] }])
  // The model sees a 400x300 image for an 800x600 native window; [30,20,26,21] maps to [60,40,52,42].
  c.ops(['screenshot', { appHandle: 'h1', windowId: '9001' }, { pixelWidth: 400, pixelHeight: 300, windowId: '9001', bounds: { x: 100, y: 80, width: 800, height: 600 } }])
  const delivered = []
  const reply = c.ctl.guide(c.agent, { marks: [
    { type: 'box', rect: [30, 20, 26, 21], color: '#00E5FF' },
    { type: 'note', rect: [30, 20, 26, 21], text: '1. 点这里选快速选择工具', color: '#FFE66D', fontSize: 20 },
  ] }, plan => delivered.push(plan))
  assert.match(reply, /立即显示/)
  assert.equal(delivered.length, 1)
  assert.deepEqual(delivered[0].marks.map(m => m.type), ['box', 'note'])
  assert.deepEqual(delivered[0].marks[0].rect, [160, 120, 52, 42])
  assert.deepEqual(delivered[0].marks[1].rect, [160, 120, 52, 42])
  assert.equal(delivered[0].marks[1].typing, true)
  assert.equal(delivered[0].marks[1].fontSize, 20)
  c.end('看屏幕上的黄色便签，照它做这一步。')
  const shown = c.sent.at(-1)
  assert.equal(shown.reply, '看屏幕上的黄色便签，照它做这一步。')
  assert.equal(shown.mark, undefined)
  // A getState on the same window does not invalidate a usable screenshot mapping (screenshot first is fine).
  await c.line('重新标注一下')
  c.ops(['getState', { appHandle: 'h1', windowId: '9001', details: true }, { tree, windowId: '9001', windows: [{ windowId: '9001', appName: '照片' }] }])
  const still = []
  c.ctl.guide(c.agent, { marks: [{ type: 'box', rect: [30, 20, 26, 21] }] }, plan => still.push(plan))
  assert.equal(still.length, 1)
  assert.deepEqual(still[0].marks[0].rect, [160, 120, 52, 42])
  // A screenshot from a different window replaces the mapping and cannot be mixed with this window.
  c.ops(['screenshot', { appHandle: 'h1', windowId: '9001' }, { pixelWidth: 400, pixelHeight: 300, windowId: '2', bounds: { x: 100, y: 80, width: 800, height: 600 } }])
  assert.throws(() => c.ctl.guide(c.agent, { marks: [{ type: 'box', rect: [30, 20, 26, 21] }] }, () => {}), /同一窗口的最新截图/)
  Object.defineProperty(process, 'platform', { value: real })
})

test('A fresh instruction clears stale queued voice fragments instead of sticking on the pending warning', async () => {
  const { clearQueuedInput } = await load('control', 'win32')
  const c = await session('win32')
  const old = id => ({ id, source: { kind: 'user' }, content: [{ type: 'text', text: id }] })
  c.agent.inbox.nextTurn.push(old('voice-1'), old('voice-2'))
  c.agent.inbox.nextStep.push(old('voice-steer'))
  assert.equal(c.agent.inbox.nextTurn.length + c.agent.inbox.nextStep.length, 3)
  await c.ctl.command(c.agent, 'submit', '最后这句完整的话')
  assert.equal(c.agent.inbox.nextTurn.length, 0)
  assert.equal(c.agent.inbox.nextStep.length, 0)
  assert.equal(c.agent.followed.length, 1)
  assert.equal(c.agent.followed[0].content[0].text, '最后这句完整的话')
  // Direct helper handles both DSH's Inbox.clear and a remove-only inbox.
  const removed = []
  const fake = { inbox: { nextTurn: [{ id: 'a' }], nextStep: [{ id: 'b' }], remove: id => { removed.push(id); return true } } }
  assert.equal(clearQueuedInput(fake), 2)
  assert.deepEqual(removed, ['a', 'b'])
  Object.defineProperty(process, 'platform', { value: real })
})

test('#577 the pet cheers once a task that used the desktop ends well, not for a failure or a plain chat', async () => {
  for (const platform of ['darwin', 'win32']) {
    const c = await session(platform)
    await c.line('打开计算器算 23 乘以 47')
    c.ops(...opened); c.end('23 乘以 47 等于 1081，已经在计算器里算好了。')
    assert.equal(c.sent.at(-1).kind, 'cheer', platform)
    await c.line('今天星期几')
    c.end('今天星期日。')
    assert.equal(c.sent.at(-1).kind, undefined, platform)
    await c.line('打开计算器算 5 加 6')
    c.ops(...opened); c.end('', 'error')
    assert.equal(c.sent.at(-1).kind, 'error', platform)
  }
  Object.defineProperty(process, 'platform', { value: real })
})

test('#574 owner setting: 300 ms of keyboard quiet before activate, for the Mac and the Windows helper alike', () => {
  const patch = readFileSync('cua.patch.yml', 'utf8').replace(/\r\n/g, '\n')
  for (const id of ['cua-macos', 'cua-windows']) {
    const block = patch.slice(patch.indexOf(`id: ${id}`)).split(/\n {8}- id:/)[0]
    assert.match(block, /\n {12}inputGap:\n {14}activate:\n {16}quietForMs: 300(?:\n|$)/, id)
    assert.doesNotMatch(block.split('useSystemInput:')[0], /maxWaitMs|show:/, id)
  }
})

const startArg = /,false,(?:null|"[^"]*"),true\) : undefined/
test('#586 the opening read can inspect a running app but never starts a stopped one', async () => {
  const { discover } = await load('desktop', 'darwin')
  const names = new Map([['照片', 'com.apple.Photos'], ['计算器', 'com.apple.calculator']])
  const front = { name: '访达', id: 'com.apple.finder', pid: 1 }
  const warm = await helperRun('darwin', discover('计算器算 3 加 5', names, front, []), { running: ['com.apple.calculator'] })
  assert.deepEqual(warm.log.filter(l => /^(getApp|activate)/.test(l)), ['getApp:120'])
  assert.match(warm.out, /dfApp = 应用「calculator」的对象，dfWin = 窗口 w1 的对象/)
  assert.match(warm.out, /要操作这个窗口时/)
  assert.doesNotMatch(warm.out, /已打开「/)
  // Leave stopped apps to the model, even with a single match.
  for (const code of [discover('计算器算 3 加 5', names, front, []), discover('计算器和照片', names, front, [])]) {
    const left = await helperRun('darwin', code)
    assert.ok(!left.log.some(l => /^(getApp|activate)/.test(l)), left.log.join(' '))
  }
  // Windows resolves the stopped name from the shell catalog, without touching the foreground document.
  const winFront = { name: 'Photos', id: 'com.apple.Photos', pid: 1, windowId: 'w1' }
  const winRun = await helperRun('win32', (await load('desktop', 'win32')).discover('calculator 算 3 加 5', new Map(), winFront), { running: [winFront.id] })
  assert.ok(!winRun.log.some(l => /^(getApp|activate)/.test(l)), winRun.log.join(' '))
  // The host: a short line naming one app takes a read-only opening step.
  const mac = await session('darwin')
  const first = await mac.line('备忘录记一下买牛奶')
  assert.equal(first.detail, '正在读取目标窗口。')
  assert.match(first.code, /dfDiscover\("备忘录记一下买牛奶",\[\["备忘录","com\.apple\.Notes"\]\],/)
  assert.doesNotMatch(first.code, startArg)
  mac.ops(['getApp', { selector: 'com.apple.Notes' }, { appHandle: 'h2', bundleId: 'com.apple.Notes', name: '备忘录', running: true }], ['activate', { appHandle: 'h2' }, { dispatched: true }])
  mac.end()
  assert.equal(mac.ctl.status(mac.agent).target, 'com.apple.Notes')
  const winHost = await session('win32', { effort: 'low' })
  assert.equal((await winHost.line('备忘录记一下买牛奶')).detail, '正在读取目标窗口。')
  Object.defineProperty(process, 'platform', { value: real })
})

test('#586 never started: a question, a denial, a choice, a blocked app, thinking on or teaching', async () => {
  const mac = await session('darwin')
  for (const text of ['备忘录里有几条？', '备忘录先别动', '备忘录或者提醒事项', '在备忘录里不要输入']) {
    // Still the read-only opening read of a running Notes; only the start is withheld.
    const r = await mac.line(text)
    assert.equal(r.detail, '正在读取目标窗口。', text)
    assert.doesNotMatch(r.code, startArg, text)
    mac.end()
  }
  // Two names still take the same read-only path.
  assert.equal((await mac.line('照片和备忘录')).detail, '正在读取目标窗口。')
  mac.end()
  const blocked = await session('darwin', { blocked: app => app.id === 'com.apple.Notes' ? { name: '备忘录', id: 'com.apple.Notes' } : undefined })
  const b = await blocked.line('备忘录记一下买牛奶')
  assert.match(b.code, /dfDiscover\(/)
  assert.doesNotMatch(b.code, startArg)
  const thinking = await session('darwin', { effort: 'high' })
  assert.equal((await thinking.line('备忘录记一下买牛奶')).detail, '正在读取目标窗口。')
  const teach = await session('darwin', { teach: true })
  const t = await teach.line('备忘录记一下买牛奶')
  assert.match(t.code, /,true\) : undefined/)
  assert.doesNotMatch(t.code, startArg)
  Object.defineProperty(process, 'platform', { value: real })
})

test('#586 heartbeats carry the step kind (7 values) and the worked window\'s rectangle, on Mac and Windows', async () => {
  for (const platform of ['darwin', 'win32']) {
    const { acts, programBeat } = await load('control', platform)
    const kinds = new Set([...Object.values(acts), ...['dfDialog(a)', 'dfMenu(a)', 'x = 1'].map(c => programBeat(c)[1]), 'error'])
    assert.deepEqual([...kinds].sort(), ['carry', 'code', 'draw', 'error', 'point', 'type', 'web'])
    assert.equal(programBeat('await dfOpen("x")')[1], undefined)
    const c = await session(platform)
    await c.line('今天星期几')
    c.exec('bash', { command: 'date' })
    assert.deepEqual([c.traces.at(-1).actionKind, c.traces.at(-1).targetBounds], ['code', undefined], platform)
    c.ops(['listWindows', { appHandle: 'h1' }, [{ windowId: 'w1', title: 't', bounds: { x: 10, y: 20, width: 800, height: 600 }, isOnScreen: true, onCurrentSpace: true }]])
    const want = { click: 'point', scroll: 'point', typeText: 'type', pressKey: 'type', paste: 'type', screenshot: 'draw', getState: 'draw' }
    for (const [method, kind] of Object.entries(want)) {
      c.exec('cua', { method, params: { appHandle: 'h1', windowId: 'w1' } })
      assert.deepEqual([c.traces.at(-1).actionKind, c.traces.at(-1).targetBounds], [kind, { x: 10, y: 20, w: 800, h: 600 }], platform + ' ' + method)
    }
    // A read reports the window moved: the next heartbeat follows it.
    c.ops(['getState', { appHandle: 'h1', windowId: 'w1' }, { tree: '', windowId: 'w1', windows: [{ windowId: 'w1', title: 't', bounds: { x: 0, y: 30, width: 640, height: 480 }, isOnScreen: true, onCurrentSpace: true }] }])
    for (const [name, kind] of [['web_search', 'web'], ['web_fetch', 'web'], ['read', 'carry'], ['read_image', 'draw']]) {
      c.exec(name, {})
      assert.deepEqual([c.traces.at(-1).actionKind, c.traces.at(-1).targetBounds], [kind, { x: 0, y: 30, w: 640, h: 480 }], platform + ' ' + name)
    }
    c.exec('cua_run_code', { code: 'await dfDialog(dfApp, "/tmp/a.txt")' })
    assert.equal(c.traces.at(-1).actionKind, 'carry')
    c.exec('cua_run_code', { code: 'await dfOpen("Notes")' })
    assert.equal(c.traces.at(-1).actionKind, undefined)
    c.result('bash', { isError: true, error: { message: 'boom' }, content: [] })
    assert.equal(c.traces.at(-1).actionKind, 'error')
    c.end()
    // The next line starts with no window: no rectangle until one is addressed again.
    await c.line('再看一下')
    c.exec('bash', { command: 'date' })
    assert.equal(c.traces.at(-1).targetBounds, undefined)
  }
  Object.defineProperty(process, 'platform', { value: real })
})

test('#586 a long task keeps up to 63 unread screenshots and drops all but four at 64', async () => {
  const { offloadCount } = await load('control', 'darwin')
  assert.deepEqual([offloadCount(4, false), offloadCount(24, false), offloadCount(63, false), offloadCount(64, false), offloadCount(90, false)], [0, 0, 0, 60, 86])
  assert.equal(offloadCount(7, true), 7)
  Object.defineProperty(process, 'platform', { value: real })
})

test('#586 pointer flights take 150 ms, the 300 ms keyboard quiet stays', () => {
  const patch = readFileSync('cua.patch.yml', 'utf8').replace(/\r\n/g, '\n')
  const block = patch.slice(patch.indexOf('id: cua-animations'))
  assert.match(block, /\n {10}config:\n(?: {12}#.*\n)? {12}timeoutMs: 150(?:\n|$)/)
  assert.equal(patch.match(/timeoutMs: \d+/g).join(), 'timeoutMs: 150')
  assert.equal(patch.match(/quietForMs: 300\b/g).length, 2)
})

test.after(() => rmSync(out, { recursive: true, force: true }))
