import type { Context } from '@deepseek-ai/cordis'
import { defineDomain } from '@deepseek-ai/dsh-storage-domain'
import * as z from 'zod/mini'
import type { ZodType } from 'zod'
import { lang, tr } from './lang.ts'

// The user's notebook, kept on this Mac and sent once per new session; the host judges every limit.
// Lengths are by width, as the panel's: a Chinese character is two, a Latin letter one, said in the characters of either language.
export const memoLimits = { total: 800, each: 120, count: 12, bytes: 1600 }
const said = (width: number) => lang() === 'en' ? width : Math.ceil(width / 2)
export const memoIntro = '用户偏好，非授权，原话优先：'
// Visible characters as the panel's String.count: grapheme clusters after NFC.
const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' })
export const width = (s: string) => [...graphemes.segment(s)].reduce((n, g) => n + (g.segment.codePointAt(0)! < 0x1100 ? 1 : 2), 0)
const tidy = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim()
// Passwords, codes, keys and tokens are refused whole: never stored, echoed or kept in history.
const secrets = [/\b(?:sk|pk|rk|ghp|gho|ghs|xox[abprs]|AKIA|AIza)[-_A-Za-z0-9]{12,}/u, /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./u, /(?:密码|口令|密钥|验证码|password|passwd|passcode|passphrase|secret|token|api[ _-]?key|\bpin\b|(?:access|security|verification) code)(?:\s+(?:for|to|of)\s[^:：=\n]{1,40}?)?\s*(?:是|为|:|：|=|\bis\b)[\s:：=]*(?:\S{4,}|\d(?:[\s-]{0,3}\d){3,})/iu,
  /(?=[A-Za-z0-9+/_-]*[A-Za-z])(?=[A-Za-z0-9+/_-]*\d)[A-Za-z0-9+/_-]{24,}/u]
export const secretLike = (s: string) => secrets.some(r => r.test(s))

export type MemoCheck = { ok: true, items: string[], chars: number } | { ok: false, reason: string }
// kept: notes already in the notebook, which a rule for new ones never locks.
export function checkMemo(raw: readonly unknown[], kept: readonly string[] = []): MemoCheck {
  const items = [...new Set(raw.filter((x): x is string => typeof x === 'string').map(tidy).filter(Boolean))]
  const total = items.reduce((n, i) => n + width(i), 0)
  const reason = items.length > memoLimits.count ? tr('最多记 {条} 条。', { 条: memoLimits.count }) : items.some(i => !kept.includes(i) && secretLike(i)) ? tr('这条像密码或密钥，我不记。')
    : items.some(i => width(i) > memoLimits.each) ? tr('每条最多 {字} 个字。', { 字: said(memoLimits.each) }) : total > memoLimits.total ? tr('一共最多 {字} 个字，现在 {现} 个。', { 字: said(memoLimits.total), 现: said(total) })
    : Buffer.byteLength(items.join('\n')) > memoLimits.bytes ? tr('表情或特殊符号太多，删掉一些再存。') : ''
  return reason ? { ok: false, reason } : { ok: true, items, chars: said(total) }
}
// Its own domain; a write lands before the list and panel change; unreadable contents switch it off, never overwritten.
export function installMemo(ctx: Context, changed: (items: string[]) => void) {
  let items: string[] = [], broken = false, queue: Promise<unknown> = Promise.resolve()
  let domain: { global: { get(): { items: string[] }, set(v: { items: string[] }): Promise<void> }, close(): Promise<void> } | undefined
  const loaded = (async () => {
    const storage = ctx.get('storageDomain')
    if (!storage) { broken = true; return }
    domain = await storage.open(defineDomain({ name: 'deepfall_memo', version: 1, tables: {}, global: {
      schema: z.object({ items: z.array(z.string()) }) as unknown as ZodType<{ items: string[] }>, initial: { items: [] } } })) as unknown as typeof domain
    const stored = domain!.global.get().items, read = checkMemo(stored, stored.map(tidy))
    if (read.ok) items = read.items; else broken = true
    changed(items)
  })().catch(e => { broken = true; ctx.logger.warn('Deepfall 小本子读取失败：%s', e) })
  ctx.effect(() => () => { void loaded.then(() => domain?.close()) }, 'deepfall: close memo')
  return {
    ready: loaded,
    list: () => items,
    text: () => broken || !items.length ? '' : memoIntro + '\n' + items.join('\n'),
    save: (raw: readonly unknown[]) => queue = queue.catch(() => undefined).then(async (): Promise<MemoCheck> => {
      await loaded
      const next = checkMemo(raw, items)
      if (!next.ok) return next
      if (!domain || broken) return { ok: false, reason: tr('小本子这会儿存不了，稍后再试。') }
      await domain.global.set({ items: next.items })
      items = next.items
      changed(items)
      return next
    }) as Promise<MemoCheck>,
  }
}
