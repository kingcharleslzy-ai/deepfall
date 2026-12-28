// Opt-in Markdown trace for debugging a live session. Set DEEPFALL_DEBUG_LOG=full (or 1/true/on)
// before starting Deepfall to write the full interaction flow: user inputs, assistant replies, tool
// calls and results, guide decisions and final overlay plans. Off by default, best effort on failures.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { dataDir, win } from './win.ts'

const mode = (process.env.DEEPFALL_DEBUG_LOG ?? '').trim().toLowerCase()
export const debugOn = mode === '1' || mode === 'true' || mode === 'on' || mode === 'full'
let file: string | undefined
const started = new Date()
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
function stamp(d: Date, ms = false) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${ms ? '.' + pad(d.getMilliseconds(), 3) : ''}`
}
function dir() {
  return win ? join(dataDir(), 'logs', 'debug') : join(homedir(), 'Library', 'Application Support', 'Deepfall', 'logs', 'debug')
}
function safe(text: string) {
  // Keep the trace readable and avoid copying an API key if an error or URL happens to contain one.
  return text.replace(/\bsk-[A-Za-z0-9_-]{20,}\b/g, 'sk-[REDACTED]')
}
function fenced(text: string) {
  const body = safe(text.trimEnd())
  const ticks = body.includes('`````') ? '``````' : body.includes('````') ? '`````' : '````'
  return `${ticks}text\n${body}\n${ticks}`
}
function open() {
  if (file) return file
  const folder = dir()
  mkdirSync(folder, { recursive: true })
  const name = `deepfall-${started.getFullYear()}${pad(started.getMonth() + 1)}${pad(started.getDate())}-${pad(started.getHours())}${pad(started.getMinutes())}${pad(started.getSeconds())}.md`
  file = join(folder, name)
  writeFileSync(file, [
    '# Deepfall 调试日志',
    '',
    `- 开始时间：${stamp(started)}`,
    `- 平台：${process.platform}`,
    `- 日志模式：${mode || 'off'}（完整交互流程）`,
    '- 内容：用户输入、助手回复、工具调用与结果、快照/引导步骤及最终标注。',
    '',
  ].join('\n'), 'utf8')
  return file
}
export function debugLog(title: string, body = '') {
  if (!debugOn) return
  try {
    appendFileSync(open(), `\n### ${stamp(new Date(), true)} · ${title}\n\n${fenced(body)}\n`, 'utf8')
  } catch { /* logging must never break a task */ }
}
export function debugFile() { return debugOn ? open() : undefined }
export function debugJson(value: unknown, pretty = true) {
  try {
    if (typeof value === 'string') return value
    return JSON.stringify(value, (key, v) => {
      if (key === 'data' && typeof v === 'string' && v.length > 512) return `[base64 ${v.length} chars omitted]`
      return v
    }, pretty ? 2 : 0) ?? String(value)
  } catch { return String(value) }
}
