import { identityRequest, isCurrentIdentity, lessonRoot, requireLessonIdentity } from './identity'

export type TextPart = { type: 'text'; text: string }
export type ImagePart = { type: 'image_url'; image_url: { url: string; detail?: string } }
export type ContentPart = string | Array<TextPart | ImagePart>

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: ContentPart
}

export function extractJSON(raw: string | null | undefined): unknown | null {
  if (!raw) return null
  let s = String(raw).trim()
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) s = fence[1].trim()
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start >= 0 && end > start) s = s.slice(start, end + 1)
  try {
    return JSON.parse(s) as unknown
  } catch {
    return null
  }
}

export async function callAI(
  messages: ChatMessage[],
  kind: 'text' | 'vision',
  _temperature = 0.7,
  interactive = true
): Promise<string> {
  const identity = identityRequest()
  await requireLessonIdentity(interactive)
  if (!isCurrentIdentity(identity.revision)) throw new Error('身份已变化，请重新操作。')
  const res = await fetch(new URL('api/chat', lessonRoot), {
    method: 'POST',
    credentials: 'same-origin',
    signal: identity.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, kind }),
  })
  const data = await res.json().catch(() => ({})) as { content?: string; error?: string }
  if (!isCurrentIdentity(identity.revision)) throw new Error('身份已变化，请重新操作。')
  if (!res.ok) throw new Error(data.error || `服务请求失败（HTTP ${res.status}）`)
  if (!data.content) throw new Error('模型返回内容为空')
  return data.content
}
