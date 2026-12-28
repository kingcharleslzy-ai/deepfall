import type { JsonValue } from '@deepseek-ai/dsh-util-values'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-session-log-deepseek'
import type {} from '@deepseek-ai/dsh-cua'
import { CUA_FIRST_USE_ACK, isCuaFirstUseQuestion } from '@deepseek-ai/dsh-cua/src/first-use.ts'
import type {} from '@deepseek-ai/dsh-user-questions'
import type {} from '@deepseek-ai/dsh-user-approval'
import type {} from '@deepseek-ai/dsh-shell-env'
import type {} from '@deepseek-ai/dsh-config-editor'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { setTimeout as wait } from 'node:timers/promises'
import { AsyncLocalStorage } from 'node:async_hooks'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { askTrial, checkRoutes, complaint, connected, custom, guardAddress, installSettings, level, prepare, thinkingLevels, trial, unconnected, unread, using, vendorOf, vendors, type Fault, type Left, type Thinking, type Vendor } from './model.ts'
import { installPanel, ownBuild } from './panel.ts'
import { openPanelSession } from './session.ts'
import { installControl, Unsent } from './control.ts'
import { installMemo } from './memo.ts'
import { findAppsParams, installBlocklist, pickApps, refusal } from './blocklist.ts'
import { nativeControl, probeFrame } from './frame.ts'
import { expLog, installExpLog } from './exp-log.ts'
import { hear, installVoices } from './voice.ts'
import { tryCustom } from './custom.ts'
import { GUIDE_KINDS, GUIDE_LIMIT, GUIDE_TOOL, teachRules, type Mark } from './teach.ts'
import { lang, setLang, settle, tongue, tr } from './lang.ts'
import { appId, dropHelpers, guidance, helpers } from './desktop.ts'
import { win, winHelpers } from './win.ts'
import { debugLog, debugJson } from './debug-log.ts'

export { followLanguage } from './lang.ts'
export const name = 'flash-control'
export const inject = ['agents', 'tools', 'systemPrompt', 'llm']

// Freefall 736c837, src/freefall/audio/utterance.py. Only the explicit control input is eligible.
const stopPhrase = /^(?:(停|停止|停下|别动|取消)(?:\s+\1){0,2}|(?:please[\s,.!]+)?(stop(?:\s+(?:it|that|now))?|cancel(?:\s+(?:it|that))?|abort|halt|never\s?mind)(?:[\s,.!]+(?:please|\2)){0,3})$/iu
const stopping = (text?: string) => stopPhrase.test((text ?? '').normalize('NFKC').trim().replace(/[。！!.?？]+$/u, ''))
type Action = 'submit' | 'start' | 'stop' | 'pause' | 'redirect' | 'resume' | 'disable'
type Input = { action: Action; text?: string; at?: number; only?: boolean }

// The optional office extension Settings installs (bin/deepfall office, Runtime.cs): its own Python with python-docx,
// openpyxl, python-pptx and lxml. Without it nothing is registered and the rules keep the interface route.
const officeHome = process.env.DEEPFALL_OFFICE_VENV || (win ? join(process.env.LOCALAPPDATA || '.', 'Deepfall', 'office-venv') : join(homedir(), '.local/share/deepfall/office-venv'))
const officePython = process.env.DEEPFALL_OFFICE_PYTHON || join(officeHome, win ? 'python.exe' : 'bin/python')
// dfoffice.py ships in src; at run time this file is lib/index.js.
const officeLib = fileURLToPath(new URL('../src', import.meta.url))
const pluginVersion: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const skinsDir = fileURLToPath(new URL('../skins/', import.meta.url))
// Under an English panel only what the rules say about the user's own language changes, on both systems and when teaching.
const spoken = [
  ['每步的 description 显示给用户，一律用中文写，如“查看资料目录”。', '每步的 description 和你的回复都显示给用户，一律用用户说话的语言写，拿不准用英文，如“Check the folder”。'],
  ['只回复“已完成”', '只回复“Done”'], ['“文稿”', '“Documents”'], ['“文档”', '“Documents”'],
  ['后面像朋友顺口说的大白话', '后面用用户说话的语言（拿不准用英文），像朋友顺口说的大白话'],
] as const

// Reminders and calendar events through the signed panel app, which holds the EventKit grant.
const scheduleTool = (write: (item: object, signal: AbortSignal) => Promise<string | undefined>): ToolDefinition => ({
  name: 'apple_schedule',
  description: '直接写入一条「提醒事项」（kind=reminder）或「日历」日程（kind=event），首次各弹一次系统授权框。时间用带偏移的 ISO 8601，如 2026-12-19T09:00:00+08:00；只写日期即全天。闹钟不是提醒事项，在「时钟」里设。',
  parameters: { type: 'object', additionalProperties: false, required: ['kind', 'title'], properties: {
    kind: { type: 'string', enum: ['reminder', 'event'] }, title: { type: 'string' },
    dueISO: { type: 'string', description: '提醒事项到期时间，兼作闹铃' },
    startISO: { type: 'string', description: '日程开始时间' }, endISO: { type: 'string', description: '日程结束时间，缺省 1 小时' },
    notes: { type: 'string' }, location: { type: 'string' }, list: { type: 'string', description: '用户点名的列表或日历，缺省用默认' } } },
  output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
  async execute(args, exec) {
    const { kind, title, dueISO, startISO, endISO, notes, location, list } = args as Record<string, unknown>
    const item = { kind, title, dueISO, startISO, endISO, notes, location, list }
    const send = async () => {
      const text = await write(item, exec.signal)
      return { text, value: text === undefined ? undefined : JSON.parse(text) as { ok?: boolean, granted?: boolean, denied?: boolean, reason?: string } }
    }
    let { text, value } = await send()
    // A first grant only reports back: write only while this call still waits, never after a stop or timeout.
    if (value?.granted) {
      exec.signal.throwIfAborted()
      ;({ text, value } = await send())
    }
    if (!value) throw Error('系统授权框未处理或小窗未回应，未确认写入。')
    if (!value.ok) throw Error((value.reason ?? '未写入。') + (value.denied ? '不要重试，如实告诉用户或改在应用界面里完成。' : ''))
    return text!
  },
})

// The desktop picture through the panel app: the command-line sandbox may not write its copy or reach the desktop.
const wallpaperTool = (set: (path: string, signal: AbortSignal) => Promise<string | undefined>): ToolDefinition => ({
  name: 'apple_wallpaper',
  description: '把本机图片（绝对路径，通常是刚下到会话工作目录的）设为当前屏幕的桌面壁纸，返回读回结果。',
  parameters: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' } } },
  output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
  async execute(args, exec) {
    exec.signal.throwIfAborted()
    const text = await set(String((args as { path?: unknown }).path ?? ''), exec.signal)
    if (text === undefined) throw Error('小窗未回应，未确认壁纸已更换。')
    const value = JSON.parse(text) as { ok?: boolean, reason?: string }
    if (!value.ok) throw Error(value.reason ?? '壁纸未更换。')
    return text
  },
})

// The only extra tool a teaching session gets. The model picks a small set of screen marks from the newest real
// control numbers and a high-contrast colour it saw in the screenshot; the host resolves ids and native layers draw.
type GuideDraw = { text: string, preview?: Record<string, unknown> }
const guideTool = (draw: (agent: Agent, args: unknown, signal: AbortSignal) => Promise<GuideDraw> | GuideDraw): ToolDefinition => ({
  name: GUIDE_TOOL,
  description: '独立的顶层工具，与 cua_run_code 并列；直接调用，绝不要写进 cua_run_code 代码，也不要查找 globalThis.guide_screen 或 typeof。在用户屏幕上画出醒目、可跟做的引导层。用户要求“教我、指导我、圈出来给我看、告诉我点哪里/怎么操作”，或问屏幕上某物是什么、要你指出/圈出/标注时主动使用；普通替用户做任务的操作步骤不要用。先看目标窗口最新 screenshot；要按编号标控件时再用 details:true 的 getState 读取窗口。ref 只能填该次编号摘要里真实存在的控件。若编号只有标题栏、最小化、还原、关闭等窗口按钮，而内容是游戏、画布、图片或自绘界面，不要拿这些编号当内容目标；改用 rect: [x, y, 宽, 高]，坐标取最新 screenshot 的像素位置，系统自动换算。rect 可用于所有标记；气泡/便签也可用 x、y 指向某个目标点，再由系统把卡片摆到旁边空位。按实际底色选高对比颜色（深底亮黄/青/白/橙，浅底蓝/紫/青蓝/橙，红色只作强提醒）。形状：box 框、ellipse 圈、underline 下划线、highlight 半透明高亮、spot 焦点圆环、arrow 指向目标；bubble 写一两行短指示（≤120 字，最好 30 字内），note 是彩色便利贴（≤260 字，可带目标让卡片自动避开它）；气泡/便签默认逐字显示，长内容可设 typing:false。fontSize：气泡 12–20 默认 16，便签 12–28 默认 18。密集标注可一项一张短 note 加一支 arrow，两者用同一个 rect；一次调用传完整套，最多 64 个，立即显示并替换上一套，别分几批互相覆盖。duration 秒数默认 30，无上限；0 表示不限时。工具会立即显示并回传包含叠加层的屏幕预览；看清便签是否贴对、是否遮住目标，偏了就再调一次替换。最后用简洁自然的话告诉用户照屏幕提示操作，不再写[编号]。',
  parameters: {
    type: 'object', additionalProperties: false, required: ['marks'], properties: {
      duration: { type: 'integer', minimum: 0, description: '引导显示多少秒；默认 30。按内容量自己选，没有上限；0 表示不限时，一直留到切换其他应用、目标窗口缩放/关闭或手动收起（点击和按键不会让它消失）。' },
      marks: {
        type: 'array', minItems: 1, maxItems: GUIDE_LIMIT, description: '这一屏完整的引导标记；可用多种形状、箭头、气泡和多张便利贴。',
        items: {
          type: 'object', additionalProperties: false, required: ['type'], properties: {
            type: { type: 'string', enum: GUIDE_KINDS, description: 'box 圆角框；ellipse 椭圆圈；underline 下划线；highlight 半透明高亮；spot 焦点圆环；arrow 方向箭头；bubble 对话气泡；note 彩色便利贴。' },
            ref: { type: 'integer', minimum: 1, description: '最近一次 getState 编号摘要里的真实控件编号；与 rect/x/y 选一种。树里只有标题栏/窗口按钮而内容是画布、游戏或图片时，不要用这些编号，改用 rect。' },
            rect: { type: 'array', items: { type: 'number' }, minItems: 4, maxItems: 4, description: '最新 screenshot 像素坐标里的目标框 [x, y, 宽, 高]。所有标记可用；无 UIA 控件的游戏、画布、图片用这种方式。气泡/便签填目标框后会自动摆到它旁边，不遮住目标。' },
            x: { type: 'number', description: '仅 bubble、note，可替代 rect 的目标点：最新 screenshot 像素坐标的 x。卡片会摆在目标点旁的空位，不会固定盖在该点。' },
            y: { type: 'number', description: '仅 bubble、note：与 x 配套的目标点 y 坐标，取最新 screenshot 像素坐标。' },
            text: { type: 'string', maxLength: 260, description: '仅 bubble、note：可直接照做的文字。bubble 最多两行、建议 30 字内，细节放最终回复；note 可稍长（最多 260 字）。别写密码、验证码或密钥。' },
            color: { type: 'string', pattern: '^#[0-9A-Fa-f]{6}$', description: 'box/arrow/bubble 填高对比强调色；note 填便签底色，如浅黄 #FFE66D、粉 #FFB3D9、浅蓝 #BAE6FD，深色界面可配深色便签。' },
            tone: { type: 'string', enum: ['light', 'dark'], description: '仅 bubble：浅色气泡或深色气泡；默认 light。' },
            side: { type: 'string', enum: ['auto', 'top', 'right', 'bottom', 'left'], description: '气泡、便签或箭头相对目标倾向放在哪边；默认 auto，由屏幕空位自动选择。' },
            fontSize: { type: 'integer', minimum: 12, maximum: 28, description: '仅 bubble、note：文字大小。气泡 12–20、默认 16（通常 16 就够）；便签 12–28、默认 18。以屏幕正文大小清楚易读为准，别设得过大。' },
            typing: { type: 'boolean', description: '仅 bubble、note：默认 true，显示时模拟逐字打字；长内容或需要立刻读完时设 false。' },
          },
        },
      },
    },
  },
  output: {
    schema: { type: 'object', properties: { text: { type: 'string' }, preview: { type: 'object', additionalProperties: true } }, required: ['text'], additionalProperties: false },
    render: (_args, value) => {
      const got = value as unknown as GuideDraw, blocks: any[] = [{ type: 'text', text: String(got.text ?? value) }]
      if (got.preview) blocks.push({ type: 'image', attachment: got.preview })
      return blocks
    },
  },
  async execute(args, exec) {
    exec.signal.throwIfAborted()
    if (!exec.agent) throw Error('当前没有正在进行的只教不做会话。')
    return draw(exec.agent, args, exec.signal)
  },
})

export function apply(ctx: Context) {
  let session: Awaited<ReturnType<typeof openPanelSession>> | undefined
  let opening: Promise<Agent> | undefined
  let epoch = 0
  let listening: AbortController | undefined
  // When the last task settled; a new instruction after ten idle minutes starts a clean session.
  let lastDoneAt = 0
  let memoDirty = false
  // The block list the open session started with: a list changed since (each save is a new array) starts a clean
  // session at the next line too, so an app just taken off it is not refused from the old conversation.
  let listAt: unknown
  // The open session's mode (只教我 or doing it), and the panel's count of the submit a frame answers.
  let teach = false, asked: number | undefined
  const memo = installMemo(ctx, items => panel.send({ type:'memo', items }))
  const settings = installSettings(ctx)
  guardAddress(ctx)
  installVoices(ctx)
  // The open session's vendor: settled before the session is built, since its tools and rules follow it.
  let vendor: Vendor | undefined
  const blocklist = installBlocklist(ctx, () => panel.apps(), apps => panel.send({ type:'blocklist', apps }))
  const held = new Set<string>()
  // A down can outlive its native request. Keep watching until a successful up or DSH cleanup.
  const presses = new AsyncLocalStorage<{ button: string, submitted?: boolean }>()
  let borrowing = 0, typing = 0
  const displayBorrow = () => panel.send({ type:'borrow', on:!!(borrowing || held.size), typing:typing > 0 })
  const sendMark = (mark: Mark) => {
    debugLog('引导计划发送到面板', debugJson({ n: asked, windowId: mark.windowId, duration: mark.duration, marks: mark.marks.map(m => ({ type: m.type, rect: 'rect' in m ? m.rect : undefined, fontSize: 'fontSize' in m ? m.fontSize : undefined, typing: 'typing' in m ? m.typing : undefined, text: 'text' in m ? m.text : undefined })) }))
    panel.send({ type:'mark', ...mark, n:asked })
  }
  const controller = installControl(ctx, () => panel.names(), () => panel.apps(), () => panel.context(), (path, signal, ms) => panel.scan(path, signal, ms), blocklist, (agent, view, reply, kind, mark) => {
    if (session?.agent !== agent) return
    if (view.phase !== 'active' && held.size) { held.clear(); displayBorrow() }
    if (view.phase === 'ready') lastDoneAt = Date.now()
    if (view.phase === 'ready' || view.phase === 'paused' && !view.yieldId) void refresh()
    if (reply === undefined || view.phase !== 'active') {
      panel.send({ type:'status', phase:view.phase, yieldId:view.yieldId, yields:view.yields, target:view.target, next:view.next, detail:notices.get(agent) ?? (reply ? tr('就绪') : view.detail) })
    }
    if (view.phase === 'blocked' || view.phase === 'paused' && view.alert) panel.send({type:'error',text:view.detail})
    // The model's bare receipt for a plain operation: the bar says so, no bubble.
    if (kind === 'done') panel.send({ type:'done' })
    else if (reply) panel.send({ type:kind === 'cheer' ? 'reply' : kind ?? 'reply', text:reply, ...kind === 'cheer' && { cheer:true } })
    if (mark) sendMark(mark)
  }, { write: (as, path) => panel.clip(as, path), restore: () => panel.clipRestore() },
  (agent, trace) => { if (session?.agent === agent) panel.send({ type:'trace', ...trace }) }, () => memo.text())
  const overlayTool = guideTool(async (agent, args, signal) => {
    const text = controller.guide(agent, args, sendMark)
    let preview: Record<string, unknown> | undefined
    try {
      // The panel paints the new plan first, then copies the actual composite screen (target + overlay).
      // Store that picture as a normal DSH attachment so it rides the tool result back to the model.
      const png = await panel.guideShot(signal)
      const store = ctx.get('attachments') as { saveImage?: (image: { data: Buffer, mediaType: string }) => Promise<Record<string, unknown>> } | undefined
      if (png && store?.saveImage) preview = await store.saveImage({ data: Buffer.from(png, 'base64'), mediaType: 'image/png' })
    } catch (error) { debugLog('引导预览失败', error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)) }
    if (!preview) return { text }
    return { text: `${text} 已附上包含叠加层的真实屏幕预览，可直接检查便签位置、遮挡和文字是否清楚；如有偏差，重新调用 guide_screen 会立即替换上一套。`, preview }
  })
  const notices = new WeakMap<Agent, string>()
  const missing = new WeakMap<Agent, 'accessibility' | 'screenRecording'>()
  const starting = new WeakSet<Agent>()
  const enabled = (a: Agent) => controller.status(a).phase !== 'off'
  const selecting = new AsyncLocalStorage<{ agent: Agent, selector: string, launch?: AbortController }>()
  ctx.on('cua/operation-submit', ({ method, sessionId, useSystemInput, finished }) => {
    // DSH has selected and authorized this exact path or AppsFolder ID. The event appId is a grant digest.
    // Cancel only its pending launch: applications started by the helper belong to its kill-on-close Job.
    if (win && method === 'launchApp') selecting.getStore()?.launch?.abort()
    const press = presses.getStore()
    if (sessionId !== session?.agent.id || !(useSystemInput || (press && held.has(press.button)))) return
    const key = method === 'pressKey' || method === 'sendKeyEvent'
    if (press) press.submitted = true
    borrowing++
    if (key) typing++
    displayBorrow()
    if (!press) void finished.then(() => {
      borrowing--
      if (key) typing--
      displayBorrow()
    })
  })
  ctx.on('tools/result', (exec, result) => {
    if (exec.agent === session?.agent && exec.name === 'cua_run_code' && result.isError && held.size) { held.clear(); displayBorrow() }
  })
  ctx.on('tools/execute', async (exec, next) => {
    const op = exec.arguments as { method?: string, params?: { selector?: unknown, key?: string, mouseButton?: string, direction?: string } } | null
    if (exec.name === 'cua' && op?.params?.direction) {
      const press = { button: op.method + ':' + (op.params.mouseButton ?? op.params.key?.toLowerCase()), submitted:false }
      try {
        const result = await presses.run(press, next)
        if (press.submitted && !result.isError && !exec.signal.aborted) {
          if (op.params.direction === 'down') held.add(press.button)
          else held.delete(press.button)
        }
        return result
      } finally {
        if (press.submitted) { borrowing--; if (op.method === 'sendKeyEvent') typing--; displayBorrow() }
      }
    }
    if (!exec.agent || !exec.parent || exec.name !== 'cua' || op?.method !== 'getApp' || !enabled(exec.agent)) return next()
    const { agent, signal } = exec
    let selector = String(op.params?.selector ?? '')
    if (!win || controller.preview()) return selecting.run({ agent, selector }, next)
    const call = (method: string, params: Record<string, string>) => exec.definition!.execute({ method, params }, exec as ToolRunContext)
    let deadline = 0
    for (let first = true; ; first = false) {
      signal.throwIfAborted()
      const launch = new AbortController()
      exec.signal = AbortSignal.any([signal, launch.signal])
      try {
        const result = await selecting.run({ agent, selector, launch }, async () => first ? next()
          : { isError: false as const, value: await call('getApp', { selector }) as JsonValue, content: [] })
        if (!launch.signal.aborted) {
          if (!first || !result.isError || result.error.info?.code !== 'APP_NOT_FOUND' || isAbsolute(selector)) return result
          const matches = pickApps(await call('findApps', { query: selector }))
          if (matches.length !== 1 || matches[0].name.toLowerCase() !== selector.toLowerCase()) return result
          const hit = blocklist.blocked(matches[0])
          if (hit) throw Error(refusal(hit.name))
          selector = matches[0].id
          continue
        }
      } catch (error) { if (!launch.signal.aborted) throw error }
      finally { exec.signal = signal }
      signal.throwIfAborted()
      if (!deadline) {
        panel.send({ type: 'launch', text: isAbsolute(selector) ? selector : 'shell:AppsFolder\\' + selector })
        deadline = Date.now() + 15000
      }
      if (Date.now() >= deadline) throw Error('正在启动，先看看现在开着哪些窗口，过几秒再选，不要重复启动。')
      await wait(350, undefined, { signal })
    }
  })
  ctx.on('user-questions/request', async ({ agent, questions, signal }, next) => {
    const q = questions[0]
    if (!agent || agent !== session?.agent || signal?.aborted || controller.status(agent).phase !== 'active'
        || questions.length !== 1 || !q) return next()
    // Single mode: one consent for everything. macOS privileges stay with the
    // system; inside this private session no plugin-level question is shown.
    const selection = selecting.getStore()
    if (selection?.agent === agent && isCuaFirstUseQuestion(q)) return { answers: [{ id:q.id, selected:[CUA_FIRST_USE_ACK] }] }
    if (q.intent?.kind !== 'approval') return next()
    if (q.id === 'cua-system-input') return { answers: [{ id:q.id, selected:[q.intent.reject] }] }
    if (q.id === 'cua-app-access') {
      if (selection?.agent !== agent || !q.intent.subject?.name) return next()
      const known = blocklist.selector(selection.selector)
      const hit = blocklist.blocked({ name: q.intent.subject.name }) ?? (known && blocklist.blocked(known))
      if (hit) {
        // Fail this selection without recording a DSH refusal, so removing the
        // app from the list restores access in the same conversation.
        const text = refusal(hit.name)
        if (win && controller.preview()) throw Error(text)
        controller.refuse(agent, text)
        panel.send({ type:'error', text })
        throw Error(text)
      }
    }
    return { answers: [{ id:q.id, selected:[q.intent.approve] }] }
  }, { prepend: true })

  // Single mode covers command-line escalation too. In this private session
  // nobody sees DSH's approval card, so decide at once: the block list refuses,
  // everything else is allowed for this one call. Other sessions keep theirs.
  ctx.on('approval/request', async (req, next) => {
    const agent = req.agent
    if (!agent || agent !== session?.agent || req.signal?.aborted || controller.status(agent).phase !== 'active') return next()
    const hit = blocklist.mentioned(req.reason ?? '')
    if (hit) {
      const text = refusal(hit.name)
      controller.refuse(agent, text)
      panel.send({ type:'error', text })
      return 'rejected'
    }
    return 'allowed-once'
  }, { prepend: true })

  ctx.inject(['sessionLogDeepSeek'], scope => {
    scope.sessionLogDeepSeek.registerExclusion(({ sessionId }) => {
      const agent = scope.agents.get(sessionId)
      return !!agent && enabled(agent)
    })
  })

  function updatePermissions(agent: Agent, state: {accessibility: boolean; screenRecording: boolean}) {
    if (!state.accessibility) missing.set(agent, 'accessibility')
    else if (!state.screenRecording) missing.set(agent, 'screenRecording')
    else missing.delete(agent)
  }

  async function setup(permission: unknown, signal: AbortSignal) {
    const cua = ctx.get('cuaAccess')
    if (!cua) return { enabled: false as const }
    const state = await cua.systemStatus()
    signal.throwIfAborted()
    // Windows asks for no accessibility or screen recording grant; capture may still be unavailable.
    if (state.platform !== 'darwin') return { enabled: true as const, accessibility: true, screenRecording: state.captureAvailable }
    if (permission === 'next') permission = state.accessibility ? 'screenRecording' : 'accessibility'
    const result = (permission === 'accessibility' || permission === 'screenRecording') && !state[permission]
      ? await cua.requestPermission(permission, lang() === 'en' ? 'en' : 'zh-CN') : state
    if (result.platform !== 'darwin') throw Error(tr('当前版本只支持 Mac。'))
    return { enabled: true as const, accessibility: result.accessibility, screenRecording: result.screenRecording }
  }

  const office = existsSync(officePython)
  if (!win) {
    process.env.LC_CTYPE ??= 'UTF-8'
    if (office) process.env.PATH = [dirname(officePython), process.env.PATH].filter(Boolean).join(':')
  }
  const noPython = !win && !office && process.env.DEVELOPER_DIR === '/Library/Developer/CommandLineTools' &&
    !existsSync(join(process.env.DEVELOPER_DIR, 'usr/bin/python3')) && !process.env.PATH?.split(':').some(d => d !== '/usr/bin' && existsSync(join(d, 'python3')))
  const rules = guidance(office, noPython)
  const told = (text: string) => tongue() === 'en' ? spoken.reduce((all, [zh, en]) => all.replace(zh, en), text) : text
  ctx.systemPrompt.section({
    name: 'flash-control:desktop', order: ctx.systemPrompt.getSectionOrder('TOOL_COMPUTER_USE') + 1,
    text: ({ agent }) => agent && enabled(agent) ? told(teach && session?.agent === agent ? teachRules : rules) : '',
  })
  // Every shell the model runs inherits the host's environment: importing dfoffice leaves no __pycache__ in the plugin.
  if (office) process.env.PYTHONDONTWRITEBYTECODE = '1'
  if (office) ctx.inject(['shellEnv'], scope => void scope.shellEnv.register({
    name: 'deepfall-office', variables: { DSH_OFFICE_PYTHON: { description: 'Python with python-docx, openpyxl, python-pptx and lxml for editing office files' },
      DSH_OFFICE_LIB: { description: 'Folder with dfoffice.py helpers' } },
    resolve: () => ({ DSH_OFFICE_PYTHON: officePython, DSH_OFFICE_LIB: officeLib }),
  }))

  ctx.on('agent/pre-step', async ({ agent, modelSelection }, next) => {
    if (!enabled(agent)) return next()
    // Never another vendor than the session's, even one of the table: the screenshots are only for the one the user picked.
    try { checkRoutes(ctx, modelSelection); if (vendorOf(modelSelection) !== vendor) throw Error() }
    catch {
      const text = tr('模型设置被改了，我先停下。改回设置里选的模型和标题、摘要设置再叫我。')
      notices.set(agent, text)
      if (session?.agent === agent) panel.send({ type:'error', text })
      void controller.command(agent, 'pause').catch(() => notices.set(agent, tr('还没确认停稳，你看下当前窗口。')))
      return { kind: 'reject' }
    }
    return next()
  }, { global: true })

  async function command(agent: Agent, request: Input, signal: AbortSignal) {
    let { action, text } = request
    if ((action === 'redirect' || action === 'submit') && stopping(text)) action = 'stop'
    if (action === 'start') {
      if (enabled(agent) || starting.has(agent)) throw Error(tr('这边已经开着了，不用再开一次。'))
      if (ctx.agents.turnBoundaryOf(agent.session).lastTurn !== 0) throw Error(tr('换一个新的空白会话再开吧。'))
      const cua = ctx.get('cuaAccess')
      if (!cua || !ctx.get('cuaPrograms')) throw Error(tr('还没打开「自动电脑操作」，在 DSH 内置插件里开一下我才能动手。'))
      starting.add(agent)
      try {
        if (!vendor) throw Error(await nobody())
        // Teaching thinks as little as the model can: off, or its lowest level.
        const picked = request.text === 'teach' ? 'off' : (await settings.get()).thinking
        const [choice, permissions] = await Promise.all([prepare(ctx, agent, signal, vendor, picked), cua.systemStatus()])
        signal.throwIfAborted()
        if (!starting.has(agent) || agent.status !== 'idle' || ctx.agents.turnBoundaryOf(agent.session).lastTurn !== 0)
          throw Error(tr('会话刚刚变了，换个空白会话重新开一下。'))
        if (permissions.platform === 'darwin') updatePermissions(agent, permissions)
        else if (permissions.sessionLocked) throw Error(tr('电脑锁屏了，解锁后再叫我。'))
        notices.delete(agent)
        const original = agent.model.current()
        agent.model.select(choice)
        const auto = picked === 'auto' && vendor.id === 'deepseek'
        try { await controller.command(agent, 'start', auto ? 'auto' : request.text === 'teach' ? 'teach' : undefined) }
        catch (error) { if (original) agent.model.select(original); throw error }
      } finally { starting.delete(agent) }
    } else {
      starting.delete(agent)
      if (action === 'resume' || action === 'redirect' || action === 'submit') {
        const current = agent.model.current()
        if (!current) throw Error(tr('请先选好模型。'))
        checkRoutes(ctx, current)
      }
      await controller.command(agent, action, text, request.at, request.only)
      if (action === 'disable') notices.delete(agent)
    }
    const status = await controller.settled(agent)
    const note = notices.get(agent)
    if (status.phase === 'off') return status
    const permission = missing.get(agent)
    return {...status, detail: [status.detail, note].filter(Boolean).join(' '),
      permission: permission === 'accessibility' ? tr('辅助功能') : permission ? tr('屏幕录制') : ''}
  }

  const call = (agent: Agent, action: Action, text?: string, at?: number, signal = new AbortController().signal) =>
    command(agent, { action, text, at }, signal)

  async function start(mode = false) {
    await memo.ready
    await blocklist.ready
    memoDirty = false
    listAt = blocklist.list()
    teach = mode
    settle()
    vendor = await inUse()
    // guide_screen is available in every session so an ordinary request such as “教我点哪里” can be answered
    // proactively; a teaching session's setup registers only this read-only overlay tool.
    const own = win ? [overlayTool] : [scheduleTool(panel.schedule), wallpaperTool(panel.wallpaper), overlayTool]
    debugLog('会话创建', `模式：${mode ? '只教不做' : '普通'}；提供给新会话的 Deepfall 工具：${own.map(t => t.name).join('、') || '无'}`)
    const handle = await openPanelSession(ctx, own, mode, vendor?.search)
    session = handle
    try {
      await call(handle.agent, 'start', mode ? 'teach' : undefined)
      lastDoneAt = 0
      const m = handle.agent.model.current()
      expLog('session', { provider: m?.provider, model: m?.model, effort: m?.reasoningEffort })
      return handle.agent
    } catch (e) {
      session = undefined
      await handle.close()
      throw e
    }
  }
  async function activeAgent(mode = false) {
    if (opening) return opening
    if (session) return session.agent
    opening = start(mode)
    try { return await opening } finally { opening = undefined }
  }
  async function end(revision = ++epoch) {
    if (opening) await opening.catch(() => undefined)
    if (revision !== epoch) return
    const handle = session
    if (!handle) return
    const state = await call(handle.agent, 'disable')
    if (session !== handle || (revision !== epoch && state.phase !== 'off')) return
    if (state.phase !== 'off') throw Error(state.detail)
    session = undefined
    // A line this session never began goes back to the input box.
    for (const { source, content } of [...handle.agent.inbox.nextStep, ...handle.agent.inbox.nextTurn]) {
      const line = content.at(-1)
      if (source.kind === 'user' && line?.type === 'text') panel.send({ type:'unsent', text:line.text })
    }
    await handle.close()
  }
  // Another model or thinking level: the open session is really closed first, then the choice is kept, then told. One that will
  // not settle keeps everything as it was. Whatever arrives meanwhile waits here, for the new session.
  let changing: Promise<boolean> | undefined, changes = 0
  // A restart is on its way: nothing new begins, neither with what is about to go nor with what comes after it.
  let restarting = false
  async function change(next: Parameters<typeof settings.set>[0], kept: string) {
    // The one at work picked again, as when another was only looked at: kept, and its conversation goes on.
    if (next.vendor && (await inUse())?.id === next.vendor) {
      await settings.set(next)
      await pushState()
      return true
    }
    changes++
    await end().catch(() => undefined)
    const closed = !session
    if (closed) await settings.set(next)
    else panel.send({ type:'error', text:tr(kept) })
    // Not taken: the panel lets go of the pick as well, or it would ask for it again at the next start.
    await pushState(closed ? undefined : next.vendor)
    void refresh()
    return closed
  }
  const onPanel = async ({ action, text, id, only, mode, n }: { action: string, text?: string, id?: string, only?: boolean, mode?: string, n?: number }) => {
    let changed = true
    while (changing) changed = await changing
    // Full opt-in Markdown trace: user inputs (never raw audio paths) and control actions.
    if (['submit', 'redirect', 'stop', 'pause', 'disable', 'idle'].includes(action)) debugLog(`用户操作 · ${action}`, text ?? '')
    // The input box opened: open and warm the private session while the user
    // types, with no model request; a submit then awaits the same opening.
    if (action === 'shown') {
      if (stale()) { lastDoneAt = 0; await end().catch(() => undefined) }
      if (!session && !opening && !changing) void activeAgent(mode === 'teach').then(() => expLog('prewarm', { ok: true }), () => expLog('prewarm', { ok: false }))
      return
    }
    if (action === 'activity' || action === 'idle') {
      const agent = session?.agent
      if (!agent) return
      try {
        if (action === 'activity') controller.yieldInput(agent)
        else {
          const model = agent.model.current()
          if (!model) return
          checkRoutes(ctx, model)
          controller.idle(agent, id)
        }
      // Answer even an ignored signal, so the panel never waits on the host for good.
      } finally { if (session?.agent === agent) panel.send({ type:'status', ...controller.status(agent) }) }
      return
    }
    if (action === 'lang') {
      const was = lang(), agent = session?.agent, view = agent && controller.status(agent)
      setLang(text)
      // At rest the bar's own line is said again; a task goes on as it began.
      if (was !== lang() && (!view || view.phase === 'ready')) panel.send({ type:'status', ...view ?? { phase:'off' }, detail:tr(view ? '就绪' : '随时开始') })
      return pushState()
    }
    if (action === 'ready') {
      const agent = session?.agent
      panel.send({type:'status', ...(agent ? controller.status(agent) : {phase:'off', detail:tr('随时开始')})})
      panel.send({type:'blocklist', apps:blocklist.list()})
      panel.send({type:'memo', items:memo.list()})
      animations()
      speech()
      void pushState()
      return
    }
    // A finished recording: transcribe it, show what was heard and send it as
    // typed text, so idle starts a task and busy or paused redirects it.
    if (action === 'voice' || action === 'voiceCancel') {
      listening?.abort()
      if (action === 'voiceCancel') return
      const run = listening = new AbortController()
      const heard = await hear(ctx.get('speechToText'), text ?? '', run.signal, !changed ? tr('没换成，这句也没发出去。等手上这件停稳，再说一遍。') : restarting ? tr('正在重启，等几秒再说一次。') : await over(changesMode(mode)) ?? await listener() ?? await inUse().then(v => v ? tr('{模型} 不带语音识别，先打字吧。', { 模型: v.brand }) : nobody()))
      if (run.signal.aborted) return
      listening = undefined
      // Only the still-listening panel can accept and submit a final result.
      debugLog('语音转写结果', 'error' in heard ? `失败：${heard.error}` : heard.text)
      panel.send('error' in heard ? { type:'voice', id, error:true, text:heard.error } : { type:'voice', id, text:heard.text })
      return
    }
    if (/^(animations|mouse)-(on|off)$/.test(action)) {
      // DSH's own volatile ui-cua setting, written through its config editor
      // into this profile's patch: applied at once, kept across restarts, and
      // never copied into Deepfall's storage. Off is the static pointer.
      const editor = ctx.get('configEditor'), entry = ctx.get('cuaInputPreference')?.entry
      if (!editor || !entry) throw Error(tr('当前宿主不支持切换光标动画。'))
      await editor.edit(entry, current => ({ ...current, [action.startsWith('mouse-') ? 'blockSystemInput' : 'blockAnimations']: action.endsWith('-off') }))
      return
    }
    if (action === 'block' || action === 'unblock') {
      let app: { name?: string, id?: string } = {}
      try { app = JSON.parse(text ?? '{}') } catch {}
      if (action === 'unblock') await blocklist.remove(app.id ?? app.name ?? '')
      else await blocklist.add(app.name ?? '', app.id)
      return
    }
    if (action === 'disable') {
      const revision = ++epoch
      await end(revision)
      if (revision === epoch) panel.send({type:'reply',text:'', stopped:true})
      return
    }
    if (action === 'memo') {
      const raw: unknown = (() => { try { return JSON.parse(text ?? '') } catch {} })()
      const saved = Array.isArray(raw) ? await memo.save(raw).catch(() => ({ ok: false as const, reason: tr('没存上，再试一次。') })) : { ok: false as const, reason: tr('没看懂要存的内容。') }
      if (saved.ok) memoDirty = true
      panel.send(saved.ok ? { type:'memoSaved', id, items:saved.items, chars:saved.chars } : { type:'memoError', id, text:saved.reason })
      return
    }
    // Windows: the block list picks from DSH's own app catalog, named exactly as its access check names them.
    if (action === 'find') {
      const control = nativeControl(ctx.get('cuaAccess'))
      const rows: unknown = control ? await control('findApps', findAppsParams(text)).catch((e: unknown) => {
        ctx.logger.warn('Deepfall 禁止名单查找应用失败：%s', e instanceof Error ? e.message : String(e))
        return []
      }) : []
      panel.send({ type:'found', id, items: pickApps(rows) })
      return
    }
    // The settings window: which account the host runs with and whether the
    // computer-use component is ready. Booleans and the provider name only.
    if (action === 'settings') { void refresh(); return pushState() }
    // A new thinking level applies from a fresh session, never mid-conversation.
    // Another vendor, the same way; one without a key yet is kept and takes over once it has one.
    if (action === 'thinking' || action === 'model') {
      // The user's own address is kept as the pick also before it is there: one that then cannot be read leaves nobody in use, not the one before.
      if (action === 'thinking' ? !thinkingLevels.includes(text as Thinking) : text !== 'custom' && !vendors.some(v => v.id === text)) return
      // What is being heard was said to the vendor before.
      if (action === 'model') listening?.abort()
      const taken = action === 'thinking' ? change({ thinking: text as Thinking }, '手上这件还没停稳，思考等级没换。看下窗口，再点一次停止，停稳了再换。')
        : change({ vendor: text }, '手上这件还没停稳，模型没换。看下窗口，再点一次停止，停稳了再换。')
      changing = taken.catch(() => false).finally(() => { changing = undefined })
      await taken
      return
    }
    // The user's own address, tried before the panel keeps it. A newer try ends the one before; only the row goes back, never the key.
    if (action === 'try') {
      trying?.abort()
      const run = trying = new AbortController(), typed = (name: string) => String((JSON.parse(text ?? '{}') as Record<string, unknown>)[name] ?? '')
      // Whatever goes wrong is not told in its own words, which may quote the message and so the key.
      const said = await (async () => tryCustom(ctx, { url: typed('url'), model: typed('model'), key: typed('key') }, run.signal))()
        .catch(() => ({ error: tr('没试成，再试一次。') }))
      if (!run.signal.aborted) panel.send({ type:'tried', id, ...said })
      return
    }
    // An account change: close the private session first; the panel then rewrites the login item, which restarts the host.
    // Leaving the trial or the user's own address is one too: the panel has dropped its pass or key, a pass is given up here, and
    // then nobody is picked.
    if (action === 'restart' || action === 'leave') {
      listening?.abort()
      restarting = true
      changes++
      await end().catch(() => undefined)
      if (action === 'leave') {
        const gone = text === 'custom' ? text : 'trial'
        if (gone === 'trial') await askTrial(ctx, 'DELETE')
        if ((await settings.get()).vendor === gone) await settings.set({ vendor: undefined })
      }
      panel.send({ type:'restart' })
      // Still here by then: the restart did not go through.
      setTimeout(() => { restarting = false }, 30_000)
      return
    }
    // Screen recording just turned on: one frame through DSH Computer Use, answered with a yes or no only.
    // One probe at a time, on the permission page or once on an idle Mac startup.
    if (action === 'frame') {
      framing ??= (async () => {
        await blocklist.ready
        const control = nativeControl(ctx.get('cuaAccess'))
        const beforeCapture = () => {
          if (text !== 'startup') return true
          if (opening || session && controller.status(session.agent).phase !== 'ready') return false
          panel.send({ type:'frame-start' })
          return true
        }
        const ok = !!control && await probeFrame(control, app => !!blocklist.blocked(app), beforeCapture).catch(() => false)
        panel.send({ type:'frame', ok })
      })().finally(() => { framing = undefined })
      return
    }
    if (action === 'permissions-once' && !win) return pushPermissions(true)
    // The onboarding permission card: poll DSH's no-prompt status each second
    // while it is open, so a grant turns green without a restart. Off stops it.
    if (action === 'permissions-watch') {
      clearInterval(watching)
      watching = undefined
      if (text === 'on') {
        void pushPermissions()
        watching = setInterval(() => void pushPermissions(), 1000)
      }
      return
    }
    // A card's button names its grant; the menu's check takes the next missing one.
    if (action === 'permissions') {
      const state = await setup(text === 'accessibility' || text === 'screenRecording' ? text : 'next', new AbortController().signal)
      if (state.enabled && session) updatePermissions(session.agent, state)
      const lacking = !state.enabled ? '电脑操作组件' : !state.accessibility ? tr('辅助功能') : !state.screenRecording ? tr('屏幕录制') : ''
      const configured = await inUse()
      // The onboarding card is open and checks each second by itself: a plain word in its terms, no orange error.
      const guided = watching !== undefined
      const access = !state.enabled ? tr('电脑操作组件还没准备好，稍等一下再试。') : lacking
        ? guided ? tr('照引导页上说的在系统设置里打开，打开后引导页会自动变绿。') : tr('还差「{权限}」：去系统设置的隐私与安全性里给 DSH Computer Use 打开，再点一次检查。', { 权限: lacking })
        : tr('辅助功能和屏幕录制都开好了，想用语音再给麦克风开个权限。')
      const account = configured ? '' : '\n' + await nobody()
      panel.send({ type:(lacking || !configured) && !guided ? 'error' : 'reply', text:access + account })
      return
    }
    if (!['submit','pause','stop','resume'].includes(action)) return
    // Received now: the base of the instruction's "today", however long the session takes to open.
    const at = Date.now()
    // The stop button also drops a transcription the panel has already given up.
    if (action === 'stop') listening?.abort()
    const stop = action === 'stop' || action === 'pause' || (action === 'submit' && stopping(text))
    if (action === 'submit' && !text?.trim()) return
    if (action === 'submit' && !stop && (!changed || restarting)) return panel.send({ type:'unsent', text })
    const revision = ++epoch
    // Nothing to stop: the panel's sent line is answered with the idle state.
    const stopped = () => panel.send({type:'status', phase:'off', detail:tr('随时开始'), stopped:true})
    // Overtaken before it reached a session: by a newer line or a stop it is dropped, by a change of model it goes back.
    const seen = changes, late = () => { if (seen !== changes && action === 'submit' && !stop) panel.send({ type:'unsent', text }) }
    if (stop && !opening && !session) return stopped()
    // Ten idle minutes after the last task: drop the old screenshots and start clean
    // (already done when the input box opened, which also warms the new session).
    // The mode is locked as the line is taken: the other mode starts a new session, only from a settled one, never as a redirect.
    if (action === 'submit' && !stop) {
      if (opening) await opening.catch(() => undefined)
      if (revision !== epoch) return late()
      const other = changesMode(mode), view = session && controller.status(session.agent)
      if (other && !(view?.phase === 'ready' || view?.phase === 'paused' && !view.yieldId)) return panel.send({ type:'error', text:tr('上一件还没停稳，这句没发出去。等它停下再发。') })
      const none = await over(other)
      if (revision !== epoch) return late()
      if (none) { panel.send({ type:'error', text:none }); return panel.send({ type:'unsent', text }) }
      if (stale() || other) {
        lastDoneAt = 0
        await end(revision)
        if (revision !== epoch) return late()
      }
      asked = n
    }
    if (action === 'submit' || stop) panel.send({type:'reply',text:''})
    // An error right after this line means the model was never reached; see send in panel.ts.
    if (!opening && !session) {
      const model = (await inUse())?.name ?? tr('模型')
      if (revision !== epoch) return late()
      panel.send({type:'status',phase:'active',detail:tr('连接 {模型}…', { 模型: model }),next:true,connecting:true})
    }
    const agent = await activeAgent(mode === 'teach')
    if (revision !== epoch) return late()
    if (agent !== session?.agent) return stop && !session ? stopped() : undefined
    if (action === 'submit' && !stop && teach !== (mode === 'teach')) throw Error(tr('会话模式已变，这句没发出去。'))
    const state = await command(agent, { action: action as Action, text, at, only: only === true && action === 'submit' && !stop }, new AbortController().signal)
      .catch(e => { if (e instanceof Unsent) return; throw e })
    if (revision !== epoch) return
    if (agent !== session?.agent) return stop && !session ? stopped() : undefined
    if (!state) return panel.send({ type:'unsent', text })
    if (action !== 'submit' || stop) panel.send({type:'status', ...state, stopped:stop})
  }
  let watching: ReturnType<typeof setInterval> | undefined
  let trying: AbortController | undefined
  let framing: Promise<void> | undefined
  const stale = () => !opening && !!session && (memoDirty || tongue() !== lang() || blocklist.list() !== listAt || !!lastDoneAt && Date.now() - lastDoneAt > 10 * 60_000)
    && controller.status(session.agent).phase === 'ready'
  // Whose recognizer hears the user: the vendor in use, or DeepSeek's where the table says so; none without that one's key.
  const inUse = async () => (await using(ctx, (await settings.get()).vendor).catch(() => undefined))?.vendor
  // Why nobody is: the trial was picked and its pass is not there, what was picked, or the user's own address, could not be read, or no company is connected.
  const nobody = async () => {
    const { vendor: picked } = await settings.get()
    return trial && picked === 'trial' ? complaint(trial, { fault: 'key' }) : tr(picked === '' || picked === 'custom' ? unread : unconnected)
  }
  // What the relay last said of the trial in use: its numbers, or the refusal that ends it.
  let left: Left | Fault | undefined, rounds = 0, newest = 0
  const refresh = async () => {
    if (!trial || await inUse() !== trial) return
    const round = ++rounds, said = await askTrial(ctx)
    // Asked twice, the newer answer stays, whichever comes in last.
    if (said && round > newest) { newest = round; left = said; await pushState() }
  }
  // The other of 只教我 and doing it takes a session of its own.
  const changesMode = (mode?: string) => !!session && teach !== (mode === 'teach')
  // Nothing new begins once the day's time is used up, until the relay's own midnight. What is under way is finished.
  const over = async (anew: boolean) => {
    if (!anew && session && ['active', 'stopping', 'paused'].includes(controller.status(session.agent).phase)) return
    if (typeof left === 'object' && left.minutes <= 0 && Date.now() < left.resets * 1000 && await inUse() === trial) return complaint(trial!, { fault: 'today' })
  }
  const listener = async () => {
    const by = (await inUse())?.voice.by, vendor = vendors.find(v => v.id === by)
    if (!vendor || !ctx.get('speechToText') || !await connected(ctx, vendor).catch(() => undefined)) return
    // DSH's own recognizer sends to where the model rows point, so their addresses are checked as for a session.
    try { for (const { provider, plugin } of vendor.routes) if (plugin) checkRoutes(ctx, { provider, model: vendor.model }) } catch { return }
    return vendor
  }
  const trialState = (now: Left | Fault) => {
    const fault = typeof now === 'string' ? now : now.left <= 0 ? 'quota' : undefined
    return { ...typeof now === 'object' && now, ...fault && { note:complaint(trial!, { fault }) } }
  }
  const pushState = async (refused?: string) => {
    const { thinking, vendor: picked } = await settings.get(), now = await inUse()
    // The trial's row: what is left of it, or that its pass is to be asked for again, once DSH's credentials can tell.
    const row = now === trial ? left : !now && picked === 'trial' && ctx.get('credentials') ? 'key' : undefined
    const ready = await Promise.all(vendors.map(v => connected(ctx, v).catch(() => undefined)))
    // The version this host really loaded, so the panel can tell a stale plugin from its own build, and the
    // package's own skins folder: the built-in pet ships once, here, never inside the app.
    panel.send({ type:'state', provider:ready[0]?.provider, keychain:!!process.env.DEEPSEEK_API_KEY, cua:!!ctx.get('cuaAccess'), thinking:now?.levels[thinking] ? thinking : level(now, thinking), pluginVersion, pluginBuild:ownBuild, skinsDir,
      vendor:now?.id ?? (picked === '' || picked === 'custom' ? '' : null), models:vendors.map((v, i) => ({ id:v.id, name:v.name, ready:!!ready[i] })), levels:thinkingLevels.filter(l => now?.levels[l]), voice:(await listener())?.id ?? null, ...trial && { trial:row ? trialState(row) : null }, ...refused && { refused },
      custom:custom ? { url:custom.routes[0]!.url, model:custom.model } : null })
  }
  const pushPermissions = async (startup = false) => {
    const state = await ctx.get('cuaAccess')?.systemStatus().catch(() => undefined)
    if (state?.platform === 'darwin') panel.send({ type:'permissions', startup, helper:state.helper.path, accessibility:state.accessibility, screenRecording:state.screenRecording })
  }
  ctx.effect(() => () => clearInterval(watching), 'deepfall: stop permission polling')
  const panel = installPanel(ctx, onPanel, end)
  // DSH runs the initializer once per new program environment, including after a stop or a crash.
  ctx.inject(['cuaPrograms'], scope => {
    scope.effect(() => scope.cuaPrograms.registerExtension({
      initializer: helpers + (win ? winHelpers : dropHelpers),
      tool: {
        name: 'df_app_id', description: 'Resolve an installed app name.',
        parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } },
        output: { schema: { type: 'string' }, render: () => [] },
        async execute(args) { return appId(panel.apps(), (args as { name: string }).name) },
      },
    }))
    // Bind the same overlay tool inside cua_run_code too. Models occasionally write guide_screen({...})
    // in the program (bare or as tools.guide_screen) instead of making the preferred top-level call.
    // Registering it here makes that compatible path real rather than a ReferenceError; the helper
    // alias above exposes it as the bare global name the model naturally writes.
    scope.effect(() => scope.cuaPrograms.registerExtension({ initializer: '', tool: overlayTool }))
  })
  const animations = () => {
    const mouse = ctx.get('cuaInputPreference')
    if (mouse) panel.send({ type:'mouse', on:!mouse.blocked.get() })
    const preference = ctx.get('cuaAnimationPreference')
    if (preference) panel.send({ type:'animations', on:!preference.blocked.get() })
  }
  // DSH's speech rows are optional: the panel reports an unavailable recognizer when missing.
  const speech = () => panel.send({ type:'speech', on:!!ctx.get('speechToText') })
  ctx.inject(['speechToText'], () => { speech(); void pushState() })
  // A panel that asked before DSH's credentials were up gets the real answer.
  ctx.inject(['credentials'], () => { void refresh(); void pushState() })
  ctx.inject(['cuaAnimationPreference', 'cuaInputPreference'], scope => {
    animations()
    scope.effect(() => scope.cuaInputPreference.onChange(animations))
    scope.effect(() => scope.cuaAnimationPreference.onChange(animations))
  })
  installExpLog(ctx, text => void onPanel({ action: 'submit', text }).catch(() => expLog('submit-error')))
  ctx.effect(() => end, 'deepfall: dispose private session')

}
