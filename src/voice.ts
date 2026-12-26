import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { lstat, readFile, realpath, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-experimental-speech-to-text'
import type { SpeechFailureCode, SpeechProviderId } from '@deepseek-ai/dsh-experimental-speech-to-text/types'
import { SpeechTranscriptionError } from '@deepseek-ai/dsh-experimental-speech-to-text/src/failure.ts'
import { validateWave } from '@deepseek-ai/dsh-experimental-speech-to-text/wave'
import type { CredentialRef } from '@deepseek-ai/dsh-credentials'
import { brandString } from '@deepseek-ai/dsh-brand'
import { tr } from './lang.ts'
import { complaint, faultOf, type Fault, type Vendor, vendors } from './model.ts'
import { voiceDir, win } from './win.ts'

// Only the panel's own recordings: deepfall-voice-<uuid>.wav in the user's temp folder.
const recording = /^deepfall-voice-[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\.wav$/i
// DSH's SpeechFailureCode, worded for the panel; host diagnostics and paths stay out.
const busy = '这会儿没听清，过一下再说一遍，或者直接打字。'
const failures: Record<string, string> = {
  'sign-in-required': '语音识别需要先登录 DeepSeek 或配置 API 密钥。',
  'api-key-invalid': 'DeepSeek API 密钥无效，请检查后再试。',
  'quota-exceeded': 'DeepSeek 账户余额不足，语音识别暂不可用。',
  'invalid-audio': '录音太长或格式不对（最长 120 秒），请再说一次。',
  'rate-limited': busy,
  'timeout': '语音识别超时，请检查网络后再试。',
  'service-unavailable': busy,
  'service-error': busy,
}
// The panel writes to the user's temp folder; the host's TMPDIR may be unset.
let folders: Promise<string[]> | undefined
const userTemp = () => { try { return execFileSync('/usr/bin/getconf', ['DARWIN_USER_TEMP_DIR'], { encoding: 'utf8' }).trim() } catch { return tmpdir() } }
// Windows: the one folder the panel and the host agree on, no getconf.
const temporary = () => folders ??= Promise.all((win ? [voiceDir()] : [tmpdir(), userTemp()]).map(path => realpath(path).catch(() => path)))

// GPT's and Gemini's own recognizers beside DSH's DeepSeek one, after its pattern: one request to the vendor's official
// address with its own key, never kept there, no other vendor on a failure. Registering sends nothing, and an error's
// message is already the panel's sentence.
export function installVoices(ctx: Context) {
  ctx.inject(['speechToText'], scope => {
    for (const vendor of vendors) if (vendor.voice.path) scope.effect(() => scope.speechToText.register({
      info: { id: recognizer(vendor)!, name: vendor.brand, location: 'cloud', languages: ['auto'] },
      transcribe: ({ audio }, signal) => ask(ctx, vendor, audio, signal),
    }), `deepfall: ${vendor.brand} speech`)
  })
}
const recognizer = ({ id, voice }: Vendor) => voice.path ? brandString<SpeechProviderId>(`deepfall-${id}`) : undefined
const codes: Record<Exclude<Fault, 'size'>, SpeechFailureCode> = { key: 'api-key-invalid', region: 'service-unavailable', quota: 'quota-exceeded', rate: 'rate-limited', denied: 'api-key-invalid', away: 'service-unavailable', quiet: 'timeout',
  ended: 'quota-exceeded', stopped: 'quota-exceeded', today: 'quota-exceeded', paused: 'service-unavailable' }
async function ask(ctx: Context, vendor: Vendor, audio: Uint8Array, signal: AbortSignal) {
  const { voice: { model, path }, routes: [route] } = vendor, started = performance.now()
  const fail = (code: SpeechFailureCode, text = tr(failures[code]!)) => new SpeechTranscriptionError(code, text)
  let audioSeconds: number
  try { audioSeconds = validateWave(audio, 120) } catch { throw fail('invalid-audio') }
  const key = (await ctx.get('credentials')?.resolve(brandString<CredentialRef>(route!.key!)))?.value
  if (!key) throw fail('api-key-invalid', complaint(vendor, { fault: 'key' }))
  // OpenAI takes the file in a form, as bytes: undici's FormData rejects unhandled when an upload is cancelled. Google
  // takes it in JSON, and would keep the recording for its later turns unless told not to.
  const form = path!.startsWith('/audio/'), edge = `deepfall-${randomUUID()}`
  const body = form ? Buffer.concat([Buffer.from(`--${edge}\r\nContent-Disposition: form-data; name="model"\r\n\r\n${model}\r\n--${edge}\r\n`
    + 'Content-Disposition: form-data; name="file"; filename="recording.wav"\r\nContent-Type: audio/wav\r\n\r\n'), audio, Buffer.from(`\r\n--${edge}--\r\n`)])
    : JSON.stringify({ model, store: false, input: [{ type: 'audio', data: Buffer.from(audio).toString('base64'), mime_type: 'audio/wav' }] })
  const late = AbortSignal.timeout(30_000)
  let status = 0, reply = ''
  try {
    const response = await fetch(route!.url + path, { method: 'POST', redirect: 'error', body, signal: AbortSignal.any([signal, late]),
      headers: form ? { authorization: `Bearer ${key}`, 'content-type': `multipart/form-data; boundary=${edge}` } : { 'x-goog-api-key': key, 'content-type': 'application/json' } })
    status = response.status
    reply = await response.text()
  } catch {
    signal.throwIfAborted()
    throw late.aborted ? fail('timeout') : fail('service-unavailable', status ? undefined : complaint(vendor, { fault: 'away' }))
  }
  if (status !== 200) {
    const { fault, wait } = faultOf({ message: reply, code: status === 429 ? 'RATE_LIMIT' : '', status })
    throw fault && fault !== 'size' ? fail(codes[fault], complaint(vendor, { fault, wait })) : fail(status === 400 || fault ? 'invalid-audio' : 'service-error')
  }
  type Reply = { text?: string, steps?: { type: string, content?: { type: string, text?: string }[] }[] }
  let said: Reply
  try { said = JSON.parse(reply) } catch { throw fail('service-error') }
  const text = said.text ?? said.steps?.flatMap(s => s.type === 'model_output' ? s.content ?? [] : []).map(c => c.text ?? '').join('')
  if (text === undefined) throw fail('service-error')
  return { text, audioSeconds, inferenceSeconds: (performance.now() - started) / 1000 }
}

// Read the panel's recording, delete it whatever happens, and transcribe it with the recognizer of `by`, the vendor
// that hears for the one in use, or a sentence saying why none does. Text is final speech; an error is a sentence for the panel.
export async function hear(speech: Context['speechToText'] | undefined, path: string, signal: AbortSignal, by: Vendor | string = vendors[0]!)
  : Promise<{ text: string } | { error: string }> {
  if (!recording.test(basename(path)) || !(await temporary()).includes(await realpath(dirname(path)).catch(() => ''))) {
    return { error: tr('录音文件无效，请再说一次。') }
  }
  let audio: Uint8Array
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > 8 << 20) return { error: tr('录音太长或格式不对（最长 120 秒），请再说一次。') }
    audio = await readFile(path)
  } catch { return { error: tr('录音文件无效，请再说一次。') } }
  finally { await unlink(path).catch(() => {}) }
  if (!speech) return { error: tr('语音识别没有启用。') }
  if (typeof by === 'string') return { error: by }
  const providerId = recognizer(by)
  try {
    const { text } = await speech.transcribe(speech.resolve({ audio, providerId }), signal)
    // Empty transcripts are normal during continuous listening. Acknowledge
    // the recording so the panel can advance its queue without submitting.
    return { text: text.trim() }
  } catch (error) {
    const { code, message } = (error as Error)?.name === 'SpeechTranscriptionError' ? error as SpeechTranscriptionError : { code: '', message: '' }
    return { error: providerId && message || tr(failures[code] ?? '语音识别没有完成，请再说一次。') }
  }
}
