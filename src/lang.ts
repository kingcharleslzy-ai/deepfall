// The language the user reads. The panel tells it when it connects and again when it is switched; Chinese until then, and
// nothing is kept here. The Chinese line in the code is the key: tr('等 {n} 秒', { n }) shows it as it is in Chinese and as
// its English in the table below otherwise; a line missing there stays Chinese. What only the model reads is not in it.
export type Lang = 'zh' | 'en'
let now: Lang = 'zh'
export const lang = () => now
export const setLang = (to?: string) => { now = to === 'en' ? 'en' : 'zh' }
// The one the open session's rules were written for. Another chosen since starts a clean session at the next line, never mid-task.
let rules: Lang = 'zh'
export const tongue = () => rules
export const settle = () => { rules = now }

export const tr = (line: string, values: Record<string, string | number> = {}) =>
  (now === 'en' ? english[line] ?? line : line).replace(/\{([^{}]+)\}/g, (slot, name: string) => Object.hasOwn(values, name) ? String(values[name]) : slot)
// Sentences one after another, with a space between English ones.
export const join = (...parts: string[]) => parts.join(now === 'en' ? ' ' : '')

// The same Chinese has the same English in the two panels' own tables.
const english: Record<string, string> = {
  '随时开始': 'Ready when you are',
  '就绪': 'Ready',
  '连接 {model}…': 'Connecting to {model}…',
}
