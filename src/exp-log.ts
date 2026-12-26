// Statistics recorder for benchmark runs. Active only when DEEPFALL_EXP_LOG
// names a JSONL file; otherwise every export is a no-op and nothing is
// registered. Records only numbers, tool and method names from DSH's own
// session events and tool hooks: never prompts, replies, program text,
// accessibility trees, window titles or file paths.
import { appendFileSync, readFileSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-user-approval'

const file = process.env.DEEPFALL_EXP_LOG
export const expOn = !!file
export function expLog(kind: string, data: Record<string, unknown> = {}) {
  if (!file) return
  try { appendFileSync(file, JSON.stringify({ k: kind, now: Date.now(), ...data }) + '\n') } catch { /* best effort */ }
}

type Run = { type: string, time0?: number, dt?: number[], time?: number }
function streamTimes(stream: unknown): number[] {
  const times: number[] = []
  if (!Array.isArray(stream)) return times
  for (const r of stream as Run[]) {
    if (r.type === 'chunk' && typeof r.time === 'number') times.push(r.time)
    else if (typeof r.time0 === 'number') {
      let t = r.time0; times.push(t)
      for (const d of r.dt ?? []) { t += d; times.push(t) }
    }
  }
  return times.sort((a, b) => a - b)
}
const numbers = (usage: unknown) => usage && typeof usage === 'object'
  ? Object.fromEntries(Object.entries(usage).filter(([, v]) => typeof v === 'number')) : undefined

export function installExpLog(ctx: Context, submit: (text: string) => void) {
  if (!file) return
  // Optional benchmark driver: SIGUSR2 submits the prompt file through the
  // panel's own submit path, without typing into the native box.
  const prompt = process.env.DEEPFALL_EXP_PROMPT_FILE
  if (prompt) process.on('SIGUSR2', () => {
    try {
      const text = readFileSync(prompt, 'utf8').trim()
      expLog('submit', { chars: text.length })
      if (text) submit(text)
    } catch { expLog('submit-error') }
  })
  // Gemini's reply names the model that really answered, which neither pi-ai nor DSH keeps: read off a copy of the stream, both names only.
  const send = globalThis.fetch
  globalThis.fetch = async (...args) => {
    const response = await send(...args), url = args[0] instanceof Request ? args[0].url : String(args[0])
    const asked = /^https:\/\/generativelanguage\.googleapis\.com\/.*\/models\/([\w.-]+):streamGenerateContent/.exec(url)?.[1]
    if (asked && response.ok) void (async copy => {
      const text = new TextDecoder()
      let seen = '', answered: string | undefined
      for await (const part of copy.body!) if (answered = /"modelVersion":\s*"([\w./-]+)"/.exec(seen += text.decode(part, { stream: true }))?.[1]) break
      expLog('answered', { asked, answered, other: answered !== asked })
    })(response.clone()).catch(() => {})
    return response
  }
  ctx.effect(() => () => { globalThis.fetch = send }, 'deepfall: stop reading model names')
  const ours = (id: unknown) => typeof id === 'string' && id.startsWith('deepfall-')
  ctx.on('session/event', (session, event) => {
    const id = (session as { id?: unknown }).id
    if (!ours(id)) return
    const e = event as { type: string, time: number, data?: Record<string, any> }
    const d = e.data ?? {}
    const base = { type: e.type, t: e.time, turn: d.turn, step: d.step, session: String(id).slice(9, 17) }
    if (e.type === 'assistant/attempt' || e.type === 'assistant/message') {
      const times = streamTimes(d.stream)
      let maxGap = 0
      for (let i = 1; i < times.length; i++) maxGap = Math.max(maxGap, times[i] - times[i - 1])
      const content = Array.isArray(d.message?.content) ? d.message.content : []
      const calls = content.filter((b: any) => b.type === 'tool-call').map((b: any) => {
        let code = ''
        try { code = String(JSON.parse(b.arguments ?? '{}').code ?? '') } catch { /* not JSON */ }
        return { name: b.name, codeChars: code.length }
      })
      expLog('ev', { ...base, firstChunk: times[0], lastChunk: times.at(-1), chunks: times.length, maxGap,
        usage: numbers(d.usage), calls, textChars: content.filter((b: any) => b.type === 'text')
          .reduce((n: number, b: any) => n + String(b.text ?? '').length, 0) })
      return
    }
    if (e.type === 'turn/end') { expLog('ev', { ...base, reason: d.reason?.kind }); return }
    expLog('ev', base)
  })
  // Registered after the panel's own answerer, so prepend wraps it: every
  // decision for this session, tool name and outcome only.
  ctx.on('approval/request', async (req, next) => {
    const decision = await next()
    if (ours(req.agent?.session.id)) expLog('approval', { tool: req.toolName, decision })
    return decision
  }, { prepend: true })
  const started = new Map<unknown, number>()
  ctx.on('tools/pre-execute', (exec, next) => {
    if (ours(exec.agent?.session.id)) started.set(exec.token, Date.now())
    return next()
  }, { prepend: true })
  ctx.on('tools/result', (exec, result) => {
    if (!ours(exec.agent?.session.id)) return
    const t0 = started.get(exec.token)
    started.delete(exec.token)
    const ms = t0 && Date.now() - t0
    const code = result.isError ? (result as any).error?.info?.code ?? 'ERROR' : undefined
    // Root: the program's own error; refresh and scan failures are logged apart.
    if (!exec.parent) {
      // bash: the requested sandbox mode (an enum) and whether DSH reported a sandbox denial.
      const mode = (exec.arguments as { sandbox_permissions?: unknown } | undefined)?.sandbox_permissions
      const bash = exec.name === 'bash' ? { escalate: mode === undefined ? undefined : mode === 'workspace-write' || mode === 'danger-full-access' ? mode : 'other',
        denied: result.content.some(c => c.type === 'text' && c.text.includes('[sandbox: file access denied')) } : {}
      // The failure's enum word from DSH's own prefix (timeout, exception, abort…), never its text.
      const failKind = result.isError ? /^code run failed \(([a-z-]+)\)/.exec(String((result as any).error?.message))?.[1] : undefined
      expLog('tool', { name: exec.name, ms, programError: result.isError, errorCode: code, failKind, ...bash })
      return
    }
    if (exec.name !== 'cua') return
    const op = exec.arguments as { method?: string, params?: Record<string, unknown> }
    const value = !result.isError ? (result as { value?: any }).value : undefined
    const num = (v: unknown) => typeof v === 'number' ? Math.round(v) : undefined
    expLog('cua', {
      method: op?.method, ms, x: num(op?.params?.x), y: num(op?.params?.y),
      relative: typeof op?.params?.relative === 'boolean' ? op.params.relative : undefined,
      width: num(value?.pixelWidth), height: num(value?.pixelHeight),
      showDiff: op?.params?.showDiff === true, details: op?.params?.details === true,
      code,
      dispatched: value && typeof value === 'object' && 'dispatched' in value ? value.dispatched : undefined,
      treeChars: typeof value?.tree === 'string' ? value.tree.length : undefined,
    })
  })
}
