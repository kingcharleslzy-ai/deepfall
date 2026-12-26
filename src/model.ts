import type { Context } from '@deepseek-ai/cordis'
import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/cordis-plugin-loader'
import type { LlmFailure } from '@deepseek-ai/dsh-llm'
import type { PiAiProviderRegistration } from '@deepseek-ai/dsh-llm-pi-ai'
import type {} from '@deepseek-ai/dsh-deepseek-account'
import type { CredentialRef } from '@deepseek-ai/dsh-credentials'
import { brandString } from '@deepseek-ai/dsh-brand'
import { defineDomain } from '@deepseek-ai/dsh-storage-domain'
import { BlockList, isIP } from 'node:net'
import * as z from 'zod/mini'
import type { ZodType } from 'zod'
import { tr } from './lang.ts'
import { win } from './win.ts'

export const thinkingLevels = ['off', 'low', 'medium', 'high'] as const
export type Thinking = typeof thinkingLevels[number]
export const isThinking = (v: unknown): v is Thinking => thinkingLevels.includes(v as Thinking)

// One way to reach a vendor. DeepSeek's two are DSH's own rows (plugin); the others are registered on DSH's pi-ai
// adapter when first used (profile). url is the vendor's official address, the only one a request may go to.
type Route = { provider: string, url: string, key?: string, plugin?: string }
export type Vendor = {
  id: string, name: string, short: string, brand: string, company: string, model: string, routes: Route[]
  // The settings' levels this model has, each with DSH's own name for it.
  levels: Partial<Record<Thinking, string>>
  // Screenshots: once `hold` are unread, the oldest go until `keep` are left (offload in control.ts). A request never carries
  // more than `max` images or `bytes` of base64, which DSH shares out per image, so a 4K screen is scaled to fit.
  images: { hold: number, keep: number, max?: number, bytes?: number }
  // DSH's web_search only takes a DeepSeek credential.
  search: boolean
  // Whose service turns a recording into text; with a path it is this vendor's own, asked in voice.ts.
  voice: { by: string, model?: string, path?: string }
  // Where the user tops up.
  pay: string
  // What pi-ai must keep with a tool call this package wrote itself (a teaching session's first look), so the next request may carry it.
  replay?: { response: object, blocks: object[] }
  // What DSH cannot know of a route its own catalogue does not have.
  profile?: Parameters<PiAiProviderRegistration['replace']>[0]
}

// Every difference between the vendors, here only. In the order a vendor is taken when none was picked, or the picked one
// has no key. The keys but DeepSeek's carry Deepfall's own names: DSH reads its credentials file before the environment, and
// another program's OPENAI_API_KEY must never send screenshots to a vendor nobody picked here.
const own: readonly Vendor[] = [
  { id: 'deepseek', name: 'DeepSeek Flash', short: 'Flash', brand: 'DeepSeek', company: 'DeepSeek', model: 'deepseek-flash', search: true,
    voice: { by: 'deepseek' }, pay: 'DeepSeek 平台（platform.deepseek.com）',
    levels: { off: 'off', low: 'low', medium: 'high', high: 'max' }, images: { hold: 64, keep: 4 },
    routes: [{ provider: 'deepseek-official', url: 'https://api.deepseek.com/anthropic', key: 'DEEPSEEK_API_KEY', plugin: '@deepseek-ai/dsh-llm-deepseek-api-key' },
      { provider: 'deepseek-account', url: 'https://api.deepseek.com/anthropic', plugin: '@deepseek-ai/dsh-llm-deepseek-account' }] },
  // 1,500 images and 512 MB a request. Each one is uploaded again every step, so far fewer are held: 10 MB on a 4K screen.
  { id: 'openai', name: 'GPT 6.2 Sol', short: 'GPT', brand: 'GPT', company: 'OpenAI', model: 'gpt-6.2-sol', search: false,
    voice: { by: 'openai', model: 'gpt-transcribe', path: '/audio/transcriptions' }, pay: 'OpenAI 平台（platform.openai.com）',
    levels: { low: 'low', medium: 'medium', high: 'high' }, images: { hold: 20, keep: 4, max: 26, bytes: 16 << 20 },
    routes: [{ provider: 'openai', url: 'https://api.openai.com/v1', key: 'DEEPFALL_OPENAI_API_KEY' }] },
  // 3,600 images and, for data sent inline, 100 MB a request.
  { id: 'gemini', name: 'Gemini Helium', short: 'Gemini', brand: 'Gemini', company: 'Google', model: 'gemini-helium', search: false,
    voice: { by: 'gemini', model: 'gemini-transcribe-1', path: '/interactions' }, pay: 'Google AI Studio（aistudio.google.com/billing）',
    // Google refuses a call without its signature; this is its documented mark for one the model did not write.
    replay: { response: { kind: 'pi-ai', version: 2, api: 'google-generative-ai', provider: 'google', model: 'gemini-helium', stopReason: 'toolUse' },
      blocks: [{ type: 'tool-call', thoughtSignature: 'skip_thought_signature_validator' }] },
    levels: { low: 'low', medium: 'medium', high: 'high' }, images: { hold: 20, keep: 4, max: 26, bytes: 16 << 20 },
    routes: [{ provider: 'google', url: 'https://generativelanguage.googleapis.com/v1beta', key: 'DEEPFALL_GEMINI_API_KEY' }] },
  // The membership line takes 2 MB a request with everything in it: a third stays free for the text and the tools.
  // Two addresses with a key each, never interchangeable: the one that has a key is used.
  { id: 'kimi', name: 'Kimi K3.2 Flash', short: 'Kimi', brand: 'Kimi', company: 'Kimi', model: 'k3.2-flash', search: false,
    voice: { by: 'deepseek' }, pay: 'Kimi 会员页',
    levels: { low: 'low', high: 'high' }, images: { hold: 6, keep: 2, max: 6, bytes: 1_400_000 },
    routes: [{ provider: 'kimi-coding', url: 'https://api.kimi.com/coding/v1', key: 'DEEPFALL_KIMI_API_KEY' },
      { provider: 'kimi-coding', url: 'https://api.kimi.ai/coding/v1', key: 'DEEPFALL_KIMI_INTL_API_KEY' }] },
]
// The trial: GPT through Deepfall's relay, with the pass an invite code was traded for in the key's place. Only an official
// package carries the relay's address, https alone. The relay takes 16 MB a request with everything in it.
const relay = URL.canParse(process.env.DEEPFALL_TRIAL_URL ?? '') ? new URL(process.env.DEEPFALL_TRIAL_URL!) : undefined
export const trial: Vendor | undefined = relay?.protocol === 'https:' ? own.filter(v => v.id === 'openai').map(gpt => ({ ...gpt, id: 'trial',
  voice: { ...gpt.voice, by: 'trial' }, images: { ...gpt.images, bytes: 14 << 20 }, routes: [{ provider: 'openai', url: relay.origin + '/v1', key: 'DEEPFALL_TRIAL_API_KEY' }] }))[0] : undefined

// An address of the user's own that speaks one of OpenAI's two interfaces (custom.ts tries it first). It has its own route and
// key names, so no other vendor's key can reach it, nor its key them. The keychain holds dialect, address, model and key as
// one item: another address always comes with another key. Plain http is for this computer and its own network.
export const dialects = {
  chat: { api: 'openai-completions', levels: {} },
  think: { api: 'openai-responses', levels: { low: 'low', medium: 'medium', high: 'high' } },
  responses: { api: 'openai-responses', levels: {} },
} as const
export type Dialect = keyof typeof dialects
const near = new BlockList()
for (const [net, bits] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]] as const) near.addSubnet(net, bits)
for (const [net, bits] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]] as const) near.addSubnet(net, bits, 'ipv6')
// The base address of what was typed, with the interface it names, if any; 'http' or 'address' for one that is not taken.
export function baseOf(typed: string): { url: string, only?: 'chat' | 'responses' } | 'http' | 'address' {
  const text = typed.trim(), bare = !/^[a-z][a-z\d+.-]*:\/\//i.test(text)
  let url = URL.parse(bare ? 'https://' + text : text)
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) return 'address'
  const host = url.hostname.replace(/^\[|\]$|\.$/g, ''), family = isIP(host)
  const local = family ? near.check(host, family === 6 ? 'ipv6' : 'ipv4') : /^(?:.+\.)?localhost$|\.local$/.test(host)
  // Read again, not switched over: a port of 443 is dropped as https' own.
  if (bare && local) url = new URL('http://' + text)
  if (url.protocol === 'http:' && !local) return 'http'
  const [, path, end] = /^(.*?)\/*(?:\/(chat\/completions|responses))?\/*$/.exec(url.pathname)!
  return { url: url.origin + (path || '/v1'), ...end && { only: end === 'responses' ? 'responses' : 'chat' } }
}
export const customVendor = (dialect: Dialect, url: string, model: string, provider = 'deepfall-custom'): Vendor => {
  const { api, levels } = dialects[dialect], name = model.split('/').at(-1) || model, host = new URL(url).host
  return { id: 'custom', name, short: name.length > 24 ? name.slice(0, 23) + '…' : name, brand: name, company: host, model, search: false,
    voice: { by: 'deepseek' }, pay: 'API 服务商后台', levels, images: { hold: 8, keep: 3, max: 8, bytes: 8 << 20 },
    // A smaller window than most have: a long conversation is shortened in time rather than refused.
    profile: { api, compat: api === 'openai-completions' ? { supportsStore: false } : {}, models: [{ id: model, input: ['text', 'image'], contextWindow: 128_000, ...'low' in levels && { reasoningEfforts: levels } }] },
    routes: [{ provider, url, key: 'DEEPFALL_CUSTOM_API_KEY' }] }
}
const [dialect = '', at = '', named = ''] = (process.env.DEEPFALL_CUSTOM_ROUTE ?? '').split(' '), base = at && baseOf(at)
export const custom = named && Object.hasOwn(dialects, dialect) && typeof base === 'object' && base.url === at ? customVendor(dialect as Dialect, at, named) : undefined
export const vendors: readonly Vendor[] = [...own, ...trial ? [trial] : [], ...custom ? [custom] : []]
// An idle connection ends after a minute (DeepSeek's 12 s are in cordis.patch.yml), and a rate limit's own wait is kept up to a minute.
const longest = 60_000
const patience = { streamIdleTimeoutMs: 60_000, retryPolicy: { mode: 'normal' as const, backoff: { maxDelayMs: longest } } }

// The table's gate: a provider and model that are not one of its rows never get a request, a tool or a step. The trial and
// the user's own GPT differ only by address, so it is the one registered right now that tells them apart.
export const vendorOf = (m?: { provider: string, model: string }) =>
  m && vendors.find(v => v.model === m.model && v.routes.some(r => r.provider === m.provider && (registered.get(r.provider)?.url ?? r.url) === r.url))
// The level a model really runs at: the picked one, or the nearest it has, the lower of two.
export function level(vendor: Vendor, picked: Thinking) {
  const far = (l: Thinking) => Math.abs(thinkingLevels.indexOf(l) - thinkingLevels.indexOf(picked))
  const has = thinkingLevels.filter(l => vendor.levels[l])
  return has.length ? has.reduce((a, b) => far(b) < far(a) ? b : a) : picked
}

// What a vendor's refusal means, from its own words: DSH's codes take Google's per-minute limit for an empty account and
// Kimi's used-up membership for a rate limit, and only read a wait from headers, where Google writes it in the body.
export type Fault = 'key' | 'region' | 'quota' | 'rate' | 'size' | 'denied' | 'away' | 'quiet' | 'ended' | 'stopped' | 'today' | 'paused'
// The relay's own codes. Its trial_request, a request it cannot read, has nothing to tell the user.
const refusals: Record<string, Fault> = { trial_pass: 'key', trial_spent: 'quota', trial_busy: 'rate', trial_too_long: 'size', trial_upstream: 'quiet',
  trial_ended: 'ended', trial_stopped: 'stopped', trial_today: 'today', trial_paused: 'paused' }
export function faultOf({ message, code, status, providerRetryAfterMs }: LlmFailure): { fault?: Fault, wait?: number } {
  const says = (words: RegExp) => words.test(message)
  const written = /"retryDelay":\s*"([\d.]+)s"|\b(?:retry|try again) (?:in|after) ([\d.]+) ?s(?:econds?)?\b/i.exec(message)
  const wait = written ? Math.ceil(Number(written[1] ?? written[2]) * 1000) : providerRetryAfterMs
  const refusal = refusals[/"code":\s*"(trial_\w+)"/.exec(message)?.[1] ?? '']
  if (refusal) return { fault: refusal, wait }
  if (says(/unsupported_country_region_territory|\blocation is not supported\b/i)) return { fault: 'region' }
  if (status === 402 || says(/insufficient[\s_]quota|\busage limit\b|\bbalance is insufficient\b|\bcredits are depleted\b|\blimit: 0\b/i)) return { fault: 'quota' }
  // OpenAI says so with a rate limit's code when one request alone is over the minute's allowance: waiting never helps.
  if (status === 413 || says(/\brequest too large\b/i)) return { fault: 'size' }
  if (written || code === 'RATE_LIMIT') return { fault: 'rate', wait }
  if (code === 'QUOTA') return { fault: 'quota' }
  if (status === 401 || says(/API_KEY_INVALID/)) return { fault: 'key' }
  if (status === 403) return { fault: 'denied' }
  // No answer at all, in the words of each vendor's client; any other broken connection had begun to answer. DeepSeek keeps
  // a waiting line busy, so 12 s without a byte is no connection: a request cut short before it hides Node's own 10 s.
  if (/^(?:Connection error|fetch failed|Request timed out\.: Connect Timeout)|^DeepSeek Messages (?:transport failed|stream idle timeout)$/.test(message)) return { fault: 'away' }
  return code === 'TRANSPORT' || code === 'TIMEOUT' ? { fault: 'quiet' } : {}
}
const lasting = (ms: number) => ms <= 90_000 ? tr('{数} 秒', { 数: Math.ceil(ms / 1000) }) : ms <= 90 * 60_000 ? tr('{数} 分钟', { 数: Math.ceil(ms / 60_000) }) : tr('{数} 小时', { 数: Math.ceil(ms / 3_600_000) })
// The trial has no account, balance or key of the user's own to look at.
const onTrial: Record<Fault, string> = {
  key: '试用要重新验证一下，在设置里再填一次邀请码。',
  region: '你所在的地区用不了试用，可以填自己的 Key。',
  quota: '这个邀请码的额度用完了。想接着用，在设置里填自己的 Key。',
  rate: '试用这会儿有点挤，等几秒再试。',
  size: '这件事聊得太长了，开个新对话接着来。',
  denied: '连不上试用服务器，看看网络再试。',
  away: '连不上试用服务器，看看网络再试。',
  quiet: 'OpenAI 那边这会儿不太稳，过会儿再试。',
  ended: '试用到期了。想接着用，在设置里填自己的 Key。',
  stopped: '这个邀请码被停用了，问问给你码的人。',
  today: '今天的试用时间用完了，明天接着来。等不及就在设置里换成自己的 Key。',
  paused: '试用暂时停了，晚点再来，或者先用自己的 Key。',
}
export const complaint = ({ id, company, pay }: Vendor, { fault, wait }: { fault: Fault, wait?: number }) => tr(id === 'trial' ? onTrial[fault] : {
  key: '{公司} 不认这把 Key，看看是不是没复制全，或者已经删掉了。',
  region: '{公司} 说你现在的网络所在地区用不了，换个网络再试。',
  quota: '{公司} 那边的余额或额度不够了，去 {平台}看看。',
  rate: wait && wait > longest ? '{公司} 限速了，要等 {时间}才能接着用。' : '{公司} 嫌请求太密了，过一两分钟再来。',
  size: '这一步带的内容太大，{公司} 没收。换个小点的窗口，或者开个新对话再试。',
  denied: '被 {公司} 拒绝了，去它的平台看看这把 Key 的权限。',
  away: '连不上 {公司}，检查一下网络再试。',
  quiet: '{公司} 半天没回应，过会儿再试。',
}[fault as 'key'], { 公司: company, 平台: tr(pay), 时间: lasting(wait ?? 0) })

// Only inspect routing fields. DSH owns credentials and makes all model calls.
function field(config: unknown, name: string) {
  if (!config || typeof config !== 'object') return undefined
  const value = Reflect.get(config, name)
  return typeof value?.get === 'function' ? value.get() : value
}

// Routes registered on the pi-ai adapter, each with the address it has now.
const registered = new Map<string, { url: string, row: PiAiProviderRegistration }>()
const origin = (url: string) => new URL(url).origin

export function checkRoutes(ctx: Context, selection: Readonly<ModelSelection>) {
  const { provider, model } = selection
  const route = vendorOf(selection)?.routes.find(r => r.provider === provider)
  if (!route) throw Error(tr('本次任务只用设置里选的官方模型。'))
  const entries = ctx.get('loader')?.entries()
  if (!entries) throw Error(tr('无法核实 DSH 模型配置。'))
  let found = registered.has(provider)
  for (const row of entries) {
    if (row.disabled) continue
    const name = row.options.name
    const config = row.fiber?.effectiveConfig ?? row.options.config
    if (name === route.plugin) {
      // cordis.patch.yml names it; without one DSH would follow an inherited DEEPSEEK_BASE_URL.
      const url = field(config, 'baseURL')
      if (!url || origin(url) !== origin(route.url)) throw Error(tr('请选择 DeepSeek 官方服务地址。'))
      found = true
    }
    // The panel mounts its own summarizer, which follows the session's model.
    if (!/^@deepseek-ai\/dsh-session-title-.*-llm$/.test(name)) continue
    const target = field(config, 'model'), source = field(config, 'provider')
    if ((target || source) && (target !== model || source !== provider)) {
      throw Error(tr('标题或摘要另设了其他模型，请改为跟随当前会话。'))
    }
  }
  if (!found) throw Error(tr('当前环境没有启用这家的官方模型服务。'))
}

// The last check, on the call DSH is about to send: a route registered here goes to its own official address or nowhere. The
// user's own address is no more than the one typed: a redirect from it is an answer like any other, never followed with the
// screenshots in hand. Neither DSH nor its client has a setting for that.
export const straight = new Set<string>(custom ? [custom.routes[0]!.url] : [])
export function guardAddress(ctx: Context) {
  ctx.effect(() => () => registered.clear(), 'deepfall: forget model routes')
  const send = globalThis.fetch
  globalThis.fetch = (to, init) => {
    const url = to instanceof Request ? to.url : String(to)
    return send(to, [...straight].some(base => url.startsWith(base + '/')) ? { ...init, redirect: 'manual' } : init)
  }
  ctx.effect(() => () => { globalThis.fetch = send }, 'deepfall: follow redirects again')
  ctx.on('llm-pi-ai/request-headers', (request, _headers, next) => {
    const url = registered.get(request.provider)?.url
    if (url && (origin(request.baseURL) !== origin(url) || !vendorOf(request))) throw Error(tr('模型地址不是官方的，没有发出请求。'))
    return next()
  })
}

// The isolated profile defaults to the API route even for account-only users.
// Check presence through DSH, never read a token or switch on a request error.
const has = async (ctx: Context, { key }: Route) => key ? !!(await ctx.get('credentials')?.describe(brandString<CredentialRef>(key)))?.configured
  : (await ctx.get('deepseekAccount')?.getState())?.status === 'credential-stored'
export async function connected(ctx: Context, vendor: Vendor) {
  for (const route of vendor.routes) if (await has(ctx, route)) return route
}
// The vendor in use: the picked one while it has a key, else the first in the table that has one. The trial and the user's
// own address stand apart: nobody is put on them who did not pick them, and whoever did is never moved off them onto another
// key. Nor is anybody whose pick could not be read ('').
const apart = (picked?: string) => picked === 'trial' || picked === 'custom' || picked === ''
export async function using(ctx: Context, picked?: string) {
  for (const vendor of [...vendors.filter(v => v.id === picked), ...apart(picked) ? [] : own]) {
    const route = await connected(ctx, vendor)
    if (route) return { vendor, route }
  }
}
// The trial's numbers from its relay, or the refusal that ends it; undefined without a pass or an answer. DELETE gives the pass up.
export type Left = { left: number, limit: number, ends: string, minutes: number, minutes_limit: number, resets: number }
export async function askTrial(ctx: Context, method = 'GET'): Promise<Left | Fault | undefined> {
  const { url, key } = trial?.routes[0] ?? {}, pass = key && (await ctx.get('credentials')?.resolve(brandString<CredentialRef>(key)))?.value
  if (!pass) return
  try {
    const response = await fetch(`${url}/trial`, { method, redirect: 'error', headers: { authorization: `Bearer ${pass}` }, signal: AbortSignal.timeout(5000) })
    const message = await response.text()
    if (response.ok) return JSON.parse(message) as Left
    const { fault } = faultOf({ message, code: '', status: response.status })
    if (['key', 'quota', 'ended', 'stopped', 'paused'].includes(fault!)) return fault
  } catch {}
}
export const unread = '没读出你上次选的是哪家模型，先在设置里点一下要用的那家。'
export const unconnected = '还没连上模型：在 Deepfall 设置里选一家填好 Key，或先登录 DeepSeek 官方账号。'

// The settings' vendor and thinking level, kept like the block list in one DSH storage
// domain of this profile. Low by default on the Mac: in the 0.22.0 retest the
// hard tasks passed 24 of 24 runs, against 12 of 24 with off, and short everyday
// ones took about as long. Windows has no such setting and stays off. DSH writes
// the file only once one is picked, and only what was picked, so whoever never
// picked a level follows this default.
type Settings = { thinking?: Thinking, vendor?: string }
const standard: Thinking = win ? 'off' : 'low'
export function installSettings(ctx: Context) {
  let value: Settings = {}
  let domain: { global: { get(): Settings, set(v: Settings): Promise<void> }, close(): Promise<void> } | undefined
  const open = async () => {
    const storage = ctx.get('storageDomain')
    if (!storage) throw Error('no storage')
    const opened = await storage.open(defineDomain({ name: 'deepfall_settings', version: 1, tables: {}, global: {
      schema: z.object({ thinking: z.optional(z.enum(thinkingLevels)), vendor: z.optional(z.string()) }) as unknown as ZodType<Settings>, initial: {} } }))
    domain = opened as unknown as typeof domain
    value = domain!.global.get()
  }
  // Not read is not the same as nothing picked: whoever picked is asked once more, not moved to another company.
  const loaded = open().catch(e => { value = { vendor: '' }; ctx.logger.warn('Deepfall 设置读取失败：%s', e) })
  ctx.effect(() => () => { void loaded.then(() => domain?.close()) }, 'deepfall: close settings')
  return {
    get: async () => { await loaded; return { thinking: standard, ...value } },
    set: async (next: Settings) => {
      await loaded
      // One more try, so what is picked now is there at the next start too.
      if (!domain) await open().catch(() => undefined)
      value = { ...value, ...next }
      await domain?.global.set(value)
    },
  }
}

// A vendor's profile on DSH's adapter, without its key.
export const profileOf = ({ images: { max, bytes }, profile }: Vendor, url: string) =>
  ({ ...patience, baseURL: url, maxRequestImages: max, maxRequestImageBytes: bytes, requestImageBudgetCount: max, ...profile })

export async function prepare(ctx: Context, agent: Agent, signal: AbortSignal, vendor: Vendor, thinking: Thinking) {
  const current = agent.model.current()?.provider
  // DSH's own default may already name this vendor's other route.
  const route = vendor.routes.slice(1).find(r => r.provider === current && r.plugin) ?? await connected(ctx, vendor)
  if (!route) throw Error(tr(unconnected))
  const { provider, url, key } = route, { model } = vendor
  // Another address on the same route, the trial's or the user's own: both go at once, the key with its address.
  const known = registered.get(provider)
  if (!route.plugin && known?.url !== url) {
    const adapter = ctx.get('piAiProviders')
    if (!adapter) throw Error(tr('当前环境没有启用这家的官方模型服务。'))
    const profile = { ...profileOf(vendor, url), apiKeyEnv: key }
    known?.row.replace(profile)
    registered.set(provider, { url, row: known?.row ?? adapter.register(provider, profile) })
  }
  const target: ModelSelection = { provider, model }
  checkRoutes(ctx, target)
  const listed = await ctx.llm.listModels(provider)
  if (!listed.some(m => m.id === model)) throw Error(tr('没找到 {模型}，请检查 {品牌} 的 Key 和网络。', { 模型: vendor.name, 品牌: vendor.brand }))
  const info = await ctx.llm.resolveModelInfo(provider, model, signal)
  if (!info.inputModalities?.includes('image')) throw Error(tr('当前 {模型} 配置未提供图像输入。', { 模型: vendor.name }))
  const effort = info.reasoning?.efforts.find(e => e.id === vendor.levels[level(vendor, thinking)])
  if (effort) target.reasoningEffort = effort.id
  await ctx.llm.resolveCallConfig(target, signal)
  signal.throwIfAborted()
  return target
}
