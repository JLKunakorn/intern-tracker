/*
 * Gemini, called straight from the browser with the user's own API key.
 * The key is kept in this browser only and sent only to Google's Gemini API.
 */

const API = 'https://generativelanguage.googleapis.com/v1beta'
const KEY = 'intern-tracker:gemini-key'
const FALLBACK_MODEL = 'gemini-2.5-flash'

export const loadKey = () => localStorage.getItem(KEY) ?? ''
export const saveKey = (k: string) => localStorage.setItem(KEY, k.trim())
export const deleteKey = () => localStorage.removeItem(KEY)

export interface Source {
  title: string
  uri: string
}
export interface AiResult {
  text: string
  sources: Source[]
}

const ERRORS: Record<number, string> = {
  400: 'คำขอไม่ถูกต้อง หรือ API key ผิด ลองเช็ก key ใหม่',
  403: 'API key นี้ไม่มีสิทธิ์ใช้ Gemini API',
  429: 'ใช้เกินโควตาแล้ว รอสักพักแล้วลองใหม่',
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = loadKey()
  if (!key) throw new Error('ยังไม่ได้ใส่ Gemini API key')
  const res = await fetch(API + path, { ...init, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key } })
  if (!res.ok) throw new Error(ERRORS[res.status] ?? `Gemini ตอบกลับ ${res.status}`)
  return res.json() as Promise<T>
}

/** Newest stable "flash" model the key can use; flash is fast and has a free tier. */
export function pickModel(names: string[]): string {
  const version = (n: string) => Number(n.match(/gemini-(\d+(?:\.\d+)?)-flash/)?.[1] ?? 0)
  const ok = names
    .map((n) => n.replace(/^models\//, ''))
    .filter((n) => version(n) > 0 && !/lite|image|tts|audio|live|preview|exp/.test(n))
    .sort((a, b) => version(b) - version(a) || a.length - b.length)
  return ok[0] ?? FALLBACK_MODEL
}

let model: string | null = null
async function getModel(): Promise<string> {
  if (model) return model
  try {
    const r = await call<{ models?: { name: string; supportedGenerationMethods?: string[] }[] }>('/models?pageSize=200')
    model = pickModel((r.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name))
  } catch (e) {
    if ((e as Error).message.includes('key')) throw e
    model = FALLBACK_MODEL
  }
  return model
}

/** Checks a key works before saving it. Returns the model it will use. */
export async function testKey(): Promise<string> {
  model = null
  const m = await getModel()
  await ask('ตอบคำว่า ok', { search: false })
  return m
}

interface Chunk {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] }
    groundingMetadata?: { webSearchQueries?: string[]; groundingChunks?: { web?: { uri?: string; title?: string } }[] }
    urlContextMetadata?: { urlMetadata?: { retrievedUrl?: string; urlRetrievalStatus?: string }[] }
  }[]
  promptFeedback?: { blockReason?: string }
  usageMetadata?: { totalTokenCount?: number }
}

/** What the model is doing right now, for the activity log. */
export type AiEvent =
  | { kind: 'model'; text: string }
  | { kind: 'search'; text: string }
  | { kind: 'read'; text: string; ok: boolean }
  | { kind: 'thought'; text: string } // a piece of the model's thinking summary, append to the previous one
  | { kind: 'writing' }
  | { kind: 'done'; seconds: number; tokens?: number }

export const currentModel = () => model

export async function ask(
  prompt: string,
  opts: { system?: string; search?: boolean; onEvent?: (e: AiEvent) => void } = {},
): Promise<AiResult> {
  const emit = opts.onEvent ?? (() => {})
  const started = Date.now()
  const m = await getModel()
  emit({ kind: 'model', text: m })
  const body = (thinking: boolean) =>
    JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      ...(opts.system && { systemInstruction: { parts: [{ text: opts.system }] } }),
      // Google Search finds pages, URL context lets the model read them.
      ...(opts.search !== false && { tools: [{ google_search: {} }, { url_context: {} }] }),
      ...(thinking && { generationConfig: { thinkingConfig: { includeThoughts: true } } }),
    })

  const key = loadKey()
  const post = (thinking: boolean) =>
    fetch(`${API}/models/${m}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: body(thinking),
    })
  let res = await post(true)
  if (res.status === 400) res = await post(false) // shortcut: model without thinking support, retry once without thought summaries
  if (!res.ok || !res.body) throw new Error(ERRORS[res.status] ?? `Gemini ตอบกลับ ${res.status}`)

  let text = ''
  let tokens: number | undefined
  const sources = new Map<string, Source>()
  const searched = new Set<string>()
  const read = new Set<string>()
  let writing = false

  const handle = (c: Chunk) => {
    if (c.promptFeedback?.blockReason) throw new Error('Gemini ไม่ตอบคำถามนี้ (ถูกบล็อก)')
    const cand = c.candidates?.[0]
    for (const q of cand?.groundingMetadata?.webSearchQueries ?? []) {
      if (searched.has(q)) continue
      searched.add(q)
      emit({ kind: 'search', text: q })
    }
    for (const u of cand?.urlContextMetadata?.urlMetadata ?? []) {
      const url = u.retrievedUrl ?? ''
      if (!url || read.has(url)) continue
      read.add(url)
      emit({ kind: 'read', text: url, ok: !/ERROR|UNSAFE|PAYWALL/.test(u.urlRetrievalStatus ?? '') })
    }
    for (const g of cand?.groundingMetadata?.groundingChunks ?? []) {
      if (g.web?.uri && /^https:\/\//.test(g.web.uri)) sources.set(g.web.uri, { title: g.web.title ?? '', uri: g.web.uri })
    }
    for (const part of cand?.content?.parts ?? []) {
      if (!part.text) continue
      if (part.thought) emit({ kind: 'thought', text: part.text })
      else {
        if (!writing) {
          writing = true
          emit({ kind: 'writing' })
        }
        text += part.text
      }
    }
    tokens = c.usageMetadata?.totalTokenCount ?? tokens
  }

  // Server-sent events: blocks separated by a blank line, each "data: {json}".
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (value) buf += value.replace(/\r/g, '')
    let cut
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, cut)
      buf = buf.slice(cut + 2)
      for (const line of block.split('\n')) if (line.startsWith('data:')) handle(JSON.parse(line.slice(5)) as Chunk)
    }
    if (done) {
      if (buf.startsWith('data:')) handle(JSON.parse(buf.slice(5)) as Chunk) // last event without a trailing blank line
      break
    }
  }
  emit({ kind: 'done', seconds: Math.round((Date.now() - started) / 1000), tokens })
  return { text, sources: [...sources.values()] }
}

/** Pulls the first JSON array out of a model reply (it may wrap it in ```json fences or prose). */
export function extractJsonArray(text: string): unknown[] {
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end <= start) throw new Error('Gemini ไม่ได้ตอบเป็นรายการ ลองใหม่อีกครั้ง')
  const data: unknown = JSON.parse(text.slice(start, end + 1))
  if (!Array.isArray(data)) throw new Error('Gemini ตอบผิดรูปแบบ')
  return data
}
