import type { Known } from './blocklist.ts'
import { openApp, program } from './desktop.ts'
import { tr } from './lang.ts'

// Like Freefall instant, match the entire request or leave it to the planner.
// Quoted text and the lines below a header are data, never command syntax.
export type Instant = {
  name: string
  args: Record<string, unknown>
  summary?: string
  // The caller fills the opening read (dfDiscover) for this one request.
  observeOnly?: boolean
}

function desktop(command: string, quoted: string[], appId: (name: string) => string | undefined): Instant | undefined {
  const open = command.match(/^(?:打开|切换到)\s*(.+)$/u) ?? command.match(/^(?:open|switch to)\s+(?:the\s+)?(.+?)(?:\s+app)?$/iu)
  const target = open?.[1]
  const app = target === '\0' ? quoted.shift() : target
  if (!app || !/^[\p{L}\d][\p{L}\d &+.-]{0,59}$/u.test(app) || quoted.length) return
  if (target !== '\0' && /[并再或和的把将后]|打开|切换|点击|关闭|输入|文件|网页|窗口|\b(?:and|then|or|after)\b|\./iu.test(app)) return
  // Only a name that is one known app: "打开备忘录写一条买牛奶" is a task for the planner, not an app name.
  const id = appId(app)
  if (!id) return
  return { name: program, args: { code: openApp(id), description: tr('打开并核对应用窗口') }, summary: tr('已打开或切换到{应用}。', { 应用: app }) }
}

// The one installed or running app a name stands for: an exact name or id, else the one
// name ending in it ("Chrome" → "Google Chrome"), as openApp picks.
export function knownId(apps: readonly Known[], name: string): string | undefined {
  const q = name.toLowerCase()
  const ids = (hit: (n: string) => boolean) => [...new Set(apps.filter(k => [k.id, k.name, ...k.aliases].some(n => hit(n.toLowerCase()))).map(k => k.id))]
  const exact = ids(n => n === q), found = exact.length ? exact : ids(n => n.endsWith(' ' + q))
  return found.length === 1 ? found[0] : undefined
}

// A question or condition, and a denial or a choice: never a reason for a local step. Quoted text is data, not syntax.
const quotes = /「([^「」]+)」|“([^“”]+)”|"([^"]+)"/gu
const asking = /[?？吗]|能否|能不能|可否|可以|是否|怎么|如何|如果|假如|deepfall/iu
const declining = /[不别勿禁或]|还是|无需|避免|只看|假设|举例/u
// The same in English, in whole words and only in a line that begins in it: a Chinese line with some English inside is judged as before.
const weighing = /^(?=\P{L}*[a-z])(?:\P{L}*(?:can|could|would|will|should|shall|may|might|is|are|was|were|does|did|do (?:i|you|we)|has|have (?:i|you|we)|am|what|when|where|who|which|why)\b|.*?(?:\b(?:how|if|whether|unless|in case|suppose|supposing|assuming|not|never|or|without|avoid|dont|no need|instead of|rather than|only (?:look|read|check)|just (?:look|read|check)|alone|closed|for (?:example|instance))\b|n['’]t\b))/isu
// The same checks over a whole line, for the opening read that may start the one app a line names (#586).
export const tentative = (text: string) => { const t = text.replace(quotes, '\0'); return asking.test(t) || declining.test(t) || weighing.test(t) }

// appId resolves the app an open request names; unresolved, the request goes to the planner untouched.
export function instant(text: string, localizedId: (name: string) => string | undefined, appId = localizedId): Instant | undefined {
  if (/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) return
  const [header, ...body] = text.replace(/\r?\n$/u, '').split(/\r\n?|\n/u)
  const quoted: string[] = []
  const command = header.trim().replace(/^(?:请|帮我|please\s)\s*/iu, '').replace(/。$|(?<=^[a-z].*)[.!]$/iu, '')
    .replace(quotes, (_, a, b, c) => { quoted.push(a ?? b ?? c); return '\0' })
  if (body.length) return
  const shortcut = desktop(command, quoted, appId)
  if (shortcut) return shortcut
  // Only an explicit target and an imperative in the first clause justify
  // observing a window. Quoted material still cannot supply either one.
  const target = command.match(/^(?:在|把|将)\s*([\p{L}\d][\p{L}\d.&+-]{0,39}?(?: [a-zA-Z\d&+.-]{1,24}){0,3})\s*(?:里|中|的|\s)\s*([^，,。；;]+)/u)
  if (!target || asking.test(command)) return
  const [, app, action] = target
  if (/[或与]|以及|当前|这个|那个|应用程序|窗口/u.test(app) || declining.test(action)) return
  if (!/切换|切到|点按|点击|选中|选择|输入|写入|显示|调到|调至|拖到|改成|改为|设置为|打开|查找|搜索/u.test(action)) return
  const id = localizedId(app)
  if (/deepfall/iu.test(id ?? '')) return
  return { name: program, observeOnly: true, args: {} }
}
