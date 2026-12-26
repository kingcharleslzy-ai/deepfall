import type { Context } from '@deepseek-ai/cordis'
import type { ContentBlock, LlmFailure, MessageId, ReasoningEffortId, RequestMessage, StreamChunk, ToolCallId } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-attachment'
import { brandString } from '@deepseek-ai/dsh-brand'
import { randomUUID } from 'node:crypto'
import { baseOf, complaint, customVendor, dialects, faultOf, profileOf, straight, type Dialect } from './model.ts'
import { tr } from './lang.ts'

// The user's own address is tried before it is kept, over DSH's own client, the way a task will use it: the model has to call
// a tool, then read the picture that comes back as the tool's result. What is missing is told by the step that fails.
const number = '739'
const picture = 'iVBORw0KGgoAAAANSUhEUgAAAPAAAAB4AgMAAACx2Je0AAAADFBMVEUDAwP///9ycnLExMRsZyX0AAAACXBIWXMAAAsTAAALEwEAmpwYAAADRUlEQVRYw+2YrY7cMBDHvYkWbE+By0sWHlyeR4hO+TCI7vIIhqslF3yoZPmRk06VChdWykuEF1Z9hKLWHn+Mnc04VVGrhMSW/ZvYnvF/7LDqLx62wiu8wiu8wv8P/IMlV1s548oUZu7Zy/rpdyEZdeMjrsThppele934TVayxTBXpQTaaqiMS+EBihfVJqByXAg3urhVbdrSbiHc6uJGNhlLyUK4wP1L03BZBne4v7HkT3oeHnB/a2m7DO5N+VAhS7sF8KiWKBlPOjKkpYuspHE4gag4KBO7Sr+acLkx/BmeV9W/hKUalK/Akhr8SO+qXHWUboaVSq0lEfjqBtyr9eIwP6Fe2lJr9tss3MDYCoitQk2Tw2TLwNFTuIWOBbjFwqm2eyBhTTXvykcAF9pHQZRM4c50OGs4tXOQy0HDgzcvgIWDMxL23QGYgQc/Pidw7QdCp7oLDcXg0g/BQQ0UwRsK5l67dg4aNgkLb004hAWCUwrucBwo6b44V8Vg7KnaaBjyMwn3yFOl0Q4TYb2/muz2tkDwobIbo2I07HmqZdqU3pJNBG7xrFqjeCUYqSNwgWNIOurOrJxOIhTsuZmbOTewF0UE7vCm4zbdgOgOETjHG7Kw6UZi10cWgXsscYXNMB2W9FnY280PX0/M6mAcbsChXrQmlUvWJFyH+Vs4D0fhMkhlVuchZ34kYV8KdHgc7YHmE7mreHhmqXSYqEkngoSLyUHNSLUcd0bDXXBwMAoIu3LsSA3r/GQEIQdjOb9cKxrOb8E7bJuA+/CE6MM5Kfq9n73/DMah/fNt0n+gEl3j4HMP6+6lJzLFoiyXMwurjz2hiJmHg+lBSn5+Z1EYCa/xilIDpJ77JbCORDi+1bAWJQkj1S7c0etoPsnJEyB3MIf+Qr10mu4CnWFz27mF8+4AA4ZKTxxcXSrVGSYZldrq9Di2LJAKNpdsGk+15AA+TK5ls7A76W+wbh/mYYHgHF8rhHfJnIUzLLr2gsLd/WEW7hDc4v7mXpVWJLytghVL8f0jWwib61CGK/ulMMcXwOLGVZKCYdx3+P58T8G5pxQyv7Krs0te+yfPd8a+2HG80j8cps8T/tTzuP7eWeEVXuEV/rfhX5wADj3D4YZKAAAAAElFTkSuQmCC'
const tools = [{ name: 'look', description: 'Take a picture and return it.', parameters: { type: 'object', properties: {} } }]
const request: RequestMessage = { role: 'user', content: [{ type: 'text', text: 'Call the look tool once. It returns a picture of a large three-digit number. Then reply with that number only.' }] }
const longest = 120_000

// How far a try got. The further one tells the user more, when neither interface works.
const steps = ['odd', 'path', 'moved', 'model', 'tools', 'image'] as const
type Miss = { step: typeof steps[number], status?: number }
const lines: Record<Miss['step'], string> = {
  odd: '{地址} 回了个错误（{码}），这个型号暂时用不了。',
  path: '{地址} 上没找到兼容 OpenAI 的接口。地址一般以 /v1 结尾，照服务商写的填。',
  moved: '{地址} 把请求转去了别的地址，直接填最后那个地址。',
  model: '{地址} 上没有“{型号}”这个型号，照服务商写的一字不差地填。',
  tools: '“{型号}”不会调工具，动不了手，换个支持工具调用的型号。',
  image: '“{型号}”看不了图。我要看着屏幕干活，换个能看图的型号。',
}
// Which step a refusal belongs to, in the words servers use for it.
function missOf({ message, code, status }: LlmFailure): Miss {
  // DSH passes a status on from 400 up; below that it only stands at the head of the message.
  if (/^(?:\S+ API error \()?3\d\d\b/.test(message)) return { step: 'moved' }
  if (/\btools?\b|function.?call/i.test(message)) return { step: 'tools' }
  if (/model_not_found|no available channel|\bmodel\b.*(?:not.{0,12}(?:found|exist|available|supported|valid)|no such|unknown|invalid)|(?:no such|unknown|invalid) model|模型.*(?:不存在|未找到|无效)/is.test(message)) return { step: 'model' }
  // A web page answers with a success and none of the interface's events.
  if (status === 404 || status === 405 || !status && code !== 'EMPTY_RESPONSE') return { step: 'path' }
  return { step: 'odd', status }
}

// The route to keep, "dialect address model", or the reason it cannot be used, in the user's language.
export async function tryCustom(ctx: Context, typed: { url: string, model: string, key: string }, signal: AbortSignal): Promise<{ route: string } | { error: string }> {
  const model = typed.model.trim(), key = typed.key.trim() || 'none', base = baseOf(typed.url)
  if (base === 'http') return { error: tr('外面的地址只能用 https，http 只给本机和局域网用。') }
  if (base === 'address') return { error: tr('这个地址不对，照服务商写的填，比如 https://api.example.com/v1。') }
  // Both go into one keychain line, between quotes and spaces.
  if (![model, key].every(v => /^[!#-[\]-~]{1,500}$/.test(v))) return { error: tr('型号名和 Key 里只能有英文、数字和符号，看看是不是多了空格或汉字。') }
  const adapter = ctx.get('piAiProviders'), attachments = ctx.get('attachments')
  if (!adapter || !attachments) return { error: tr('后台还没准备好，等几秒再试。') }
  const { url, only } = base, limit = AbortSignal.any([signal, AbortSignal.timeout(longest)])
  const attachment = await attachments.saveImage({ data: Buffer.from(picture, 'base64'), mediaType: 'image/png' })
  straight.add(url)
  let best: Miss = { step: 'odd' }, blind: string | undefined
  for (const dialect of Object.keys(dialects) as Dialect[]) {
    const { api } = dialects[dialect]
    if (only && api !== dialects[only].api || api === blind) continue
    // Its own name each time: two tries never share a key, and none is the route tasks use.
    const provider = 'deepfall-try-' + randomUUID(), vendor = customVendor(dialect, url, model, provider)
    const row = adapter.register(provider, { ...profileOf(vendor, url), headers: { authorization: 'Bearer ' + key } })
    const ask = async (messages: RequestMessage[]) => {
      const content: ContentBlock[] = []
      let end: Extract<StreamChunk, { type: 'finish' }> | undefined
      for await (const chunk of ctx.llm.stream({ provider, model, messages, tools, signal: limit, ...vendor.levels.low && { reasoningEffort: brandString<ReasoningEffortId>(vendor.levels.low) } })) {
        if (chunk.type === 'block-end') content.push(chunk.block)
        if (chunk.type === 'finish') end = chunk
      }
      if (end?.reason.kind === 'error') throw end.reason.failure
      limit.throwIfAborted()
      return { role: 'assistant' as const, id: brandString<MessageId>(randomUUID()), content, source: { kind: 'model' as const, provider, model, replayState: end?.replayState } }
    }
    let step: Miss['step'] | undefined
    try {
      const first = await ask([request]), call = first.content.find(b => b.type === 'tool-call')
      step = 'tools'
      if (call?.name === 'look') {
        step = 'image'
        const callId = brandString<ToolCallId>(call.id)
        const seen: RequestMessage = { role: 'tool', id: brandString<MessageId>(randomUUID()), toolCallId: callId, source: { kind: 'tool', callId }, content: [{ type: 'text', text: 'The picture:' }, { type: 'image', attachment }] }
        // A small model may misread once. The number may come spaced out, but not inside a longer one.
        for (let i = 0; i < 2; i++) {
          const said = (await ask([request, first, seen])).content.map(b => b.type === 'text' ? b.text : '').join('\n').replace(/(?<=\d)[ ,.*_]+(?=\d)/g, '')
          if (said.match(/\d+/g)?.includes(number)) return { route: `${dialect} ${url} ${model}` }
        }
        // It takes pictures and does not read them: a server may still hand them on over its other interface.
        blind = api
      }
      if (steps.indexOf(step) > steps.indexOf(best.step)) best = { step }
    } catch (error) {
      if (signal.aborted) return { error: '' }
      const failure = limit.aborted ? { message: '', code: 'TIMEOUT' as const } : error as LlmFailure, { fault, wait } = faultOf(failure)
      if (best.step === 'image') continue
      if (fault === 'away') return { error: tr('打不开 {地址}，看看地址有没有写错、那边有没有开着。', { 地址: vendor.company }) }
      // Neither interface would answer these differently.
      if (fault && fault !== 'size' && (fault !== 'quiet' || limit.aborted)) return { error: complaint(vendor, { fault, wait }) }
      // Refused only once the picture is there: it is the picture.
      const miss = step === 'image' ? { step } : missOf(failure)
      if (steps.indexOf(miss.step) >= steps.indexOf(best.step)) best = miss
    } finally { row() }
  }
  return { error: tr(lines[best.step], { 地址: new URL(url).host, 型号: model, 码: best.status ?? '?' }) }
}
