import { isUtf8 } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import type {} from '@deepseek-ai/dsh-session-title'
import type {} from '@deepseek-ai/dsh-fs'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import { brandString } from '@deepseek-ai/dsh-brand'
import { buildSessionHeader, checkSessionLog, type SessionId } from '@deepseek-ai/dsh-session'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { cwd, open } from './control.ts'
import { program } from './desktop.ts'
import { GUIDE_TOOL, teachIdentity } from './teach.ts'
import { tr } from './lang.ts'
import { win } from './win.ts'

// dsh-system-prompt PERSONA_PREFIX_SECTION; importing the value would bundle the package.
const persona = 'deployment:persona-prefix'
const identity = '你是 Deepfall，在用户的 ' + (win ? 'Windows 电脑' : 'Mac ') + '上替用户操作桌面应用的助手。按用户在悬浮窗里的原话，直接在眼前的应用里完成任务，并用一两句纯文本回复已核实的结果。'
// Sections this panel keeps: identity, computer use (DSH and Deepfall), the
// program SDK and the guidance of tools it allows. Others are emptied, which
// withdraws them; restricted tools already drop their own guidance.
const kept = new Set(['harness:identity', persona, 'computer-use:dsh-cua', 'flash-control:desktop', 'tools:ptc-only', 'tools:sdk',
  ...[program, ...open].map(name => `tool:${name}`)])
// Runtime context kept: the working directory and the sandbox and approval
// policies. Host URLs, source paths and other plugins' command lines go.
const contexts = new Set(['working-directory:current', 'sandbox:policy', 'approval:policy'])
// No preset: the official parts this panel needs, taken by name from the host
// loader (the copies DSH already runs, never bundled). No rules files,
// persona, skill folders, agents, schedules or plugin tools; file tools only read and edit.
// Commands run in the foreground only: no job tools, and bash offers no run_in_background
// even where the host has a job service.
const parts: [string, object?][] = [['tool-bash', { enableRunInBackground: false }], ['tool-fs', { write: false, edit: true, applyPatch: false }],
  ['tool-web', { fetch: true, searchTimeoutMs: 60000 }], ['tool-skill'], ['tool-document']]
// Windows: PowerShell in the bash slot; no skill or document tools without the office engine.
if (win) parts.splice(0, parts.length, ['tool-pwsh', { enableRunInBackground: false }], parts[1]!, parts[2]!)
// Keep the full method catalog and the advice following the table, including its references to levels 2 and 3.
function cuaText(text: string) {
  text = text.replace(/^Computer Use actions have four levels of disruption:\n\n1\. .*\n(?:[234]\. \*\*Level .*\n){3}/m,
    levels => (levels.includes('disabled') ? '1. System input is disabled.' : '1. System input.') +
      ' 2. Activation takes focus. 3. Restoring a window changes layout without taking focus and may leave it covered. 4. Background actions do not interrupt the user.\n')
    .replace(/ invoke usually does not require activating the app\..*$/m, ' Restore minimized windows with window.show() and check. Only if needed, explain and app.activate().')
    .replace(/^System keyboard or mouse input is the most disruptive option .*$/m,
      'Only after confirmed background failure, activate and retry. If still ineffective, pass useSystemInput:true per action without asking. Foreground only, point unobscured. No subagents.')
    .replace(/^Explicit downs from sendKeyEvent .*$/m, 'sendKeyEvent/toggleMouse downs persist across turns. Release on the same target and route. Reminders list holds. Failure, cancellation or disconnect releases in reverse order. pressKey/typeText/click/drag self-release.')
    .replace(/^Before dispatch, .* checks for a quiet interval\..*$/m, 'Input gaps:')
    .replace(/^USER_ACTIVE means .*$/m, 'USER_ACTIVE: no input sent. Stop and yield.')
    .replace(/ System input requires an unobscured foreground target\. For moveBy, .*?true\./, ' System moveBy needs the pointer over the window and leaves it there.')
    .replace(/ Pass useSystemInput: true on each down .*?mouse movements\./, ' System holds allow physical dragging; up follows down.')
    .replace(/ With useSystemInput: true, the app must be in front .*?cancellation\./, ' System clicks move the pointer and hold modifiers.')
    .replace(/ Omitting useSystemInput or passing false .*?cancellation\./, ' System drag holds modifiers until mouse release.')
    .replace(/ System input requires the selected foreground application .*?reverse order\./, '')
    .replace(' System down requires the selected foreground app; use the same useSystemInput value for explicit key up.', '')
  return win ? text : text.replace(/^(- drag\(.*options\?: \{ )(.*)drag between two points of one window\./m,
    "$1into?: Window, $2drag between two points of this window; with into: otherWindow, to is a pixel of that window's screenshot.")
    .replace(' Use the Computer Use permission page to grant the helper application Accessibility and Screen Recording permissions in System Settings.', '')
}
const compaction: [string, object?][] = [['compaction-basic'],
  ['compaction-tool-result-pruner', { thresholdChars: 8192, headChars: 4096, tailChars: 1024 }]]

// search: false leaves out DSH's web_search, which only a DeepSeek credential can use, and what the host
// says about it; pages are fetched all the same.
export async function openPanelSession(ctx: Context, own: ToolDefinition[] = [], teach = false, search = true): Promise<{ agent: Agent, close: () => Promise<void> }> {
  const loader = ctx.get('loader')
  const defaults = ctx.get('agentDefaultModel')
  const service = ctx.get('sessionData')
  if (!loader || !defaults || !service) throw Error(tr('DSH 标准会话服务尚未就绪，请稍后再试。'))
  const load = async (scope: Context, list: [string, object?][]) => {
    for (const [name, config] of list) scope.plugin(loader.unwrapExports(await loader.import(`@deepseek-ai/dsh-${name}`)), config)
  }

  // Give the panel's log no persistent writer.
  const id = brandString<SessionId>(`deepfall-${randomUUID()}`)
  mkdirSync(cwd, { recursive: true })
  const header = buildSessionHeader(id, { cwd, origin: 'side' })
  const data = new ArraySessionData(checkSessionLog(id, header, undefined, undefined, 'snapshot'), service)
  const handle = await ctx.agents.createFromData(data, {
    // The existing start command pins Flash before the first turn. No model-switch notices.
    agentOptions: defaults.currentSelection(),
    async setup(agentCtx) {
      // A teaching session mounts no shell, file, web, skill or document tool: only the read-only program and
      // its own overlay tool. Normal sessions get their usual own tools.
      await load(agentCtx, teach ? [] : parts.map(([name, config]) => name === 'tool-web' ? [name, { ...config, search }] : [name, config]))
      await load(agentCtx.isolate('compaction').isolate('toolResultPruner'), compaction)
      // Inside the watched edit, after approval, on the exact target DSH resolved.
      if (!teach) agentCtx.on('fs/edit-intent', async (target, actor, next) => {
        const call = actor as ToolRunContext | undefined
        if (call?.agent?.session.id !== id || call.host || call.name !== 'edit') return next()
        const bytes = await agentCtx.get('fs')!.readBytes(target, call.signal, 10 * 1024 * 1024).catch(e => {
          if (e.code === 'FS_TOO_LARGE') throw Error('文件太大，改用命令改。')
          throw e.cause?.code === 'EPERM' ? e.cause : e
        })
        if (bytes.includes(0) || !isUtf8(bytes)) return next()
        const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8')
        if (text.startsWith('\uFEFF')) throw Error('这个文件开头带 BOM，edit 会把它去掉。改用命令改，并保住 BOM 和换行。')
        if (text.includes('\r\n') && (!text.slice(0, 4096).includes('\n') || /(?<!\r)\n/.test(text))) throw Error('edit 会把这个文件的换行改掉。改用命令改，并保住原来的换行。')
        return next()
      })
      // Host-level tools (MCP servers, other plugins), also ones that connect
      // later, stay out; this session's own tools and cua_run_code remain.
      agentCtx.tools.restrict({ allow: [] })
      const registered = teach ? own.filter(tool => tool.name === GUIDE_TOOL) : own
      for (const tool of registered) agentCtx.tools.register(tool)
      const keep = new Set([...kept, ...registered.map(tool => `tool:${tool.name}`), ...(teach ? [`tool:${GUIDE_TOOL}`] : [])])
      const sectionKept = (name: string) => keep.has(name) && (!teach || !name.startsWith('tool:') || name === `tool:${program}` || name === `tool:${GUIDE_TOOL}`)
      agentCtx.systemPrompt.section({ name: persona, order: agentCtx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_PREFIX'), text: teach ? teachIdentity : identity })
      agentCtx.on('system-prompt/assemble', async (_assembly, _context, next) => {
        const assembly = await next()
        return { ...assembly, sections: assembly.sections.map(s => sectionKept(s.name) && (search || s.name !== 'tool:web_search') || s.retire ? s.name === 'computer-use:dsh-cua' ? { ...s, text: cuaText(s.text) } : s : { ...s, text: '' }),
          contexts: assembly.contexts.filter(c => contexts.has(c.name)) }
      })
    },
  })
  // A fixed title before the first message: no title model request.
  try { ctx.get('sessionTitle')?.rename(handle.agent.session, 'Deepfall') } catch {}
  return { agent: handle.agent, close: () => handle.dispose() }
}
