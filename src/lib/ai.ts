import { identityEpoch, lessonURL, requireIdentity, trackIdentityRequest } from '@/lib/identity'

export type TextPart = { type: 'text'; text: string }
export type ImagePart = { type: 'image_url'; image_url: { url: string; detail?: string } }
export type ContentPart = string | Array<TextPart | ImagePart>

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: ContentPart
}

export class IdentityChangedError extends Error {
  constructor() {
    super('身份已变化，本次请求已取消')
    this.name = 'IdentityChangedError'
  }
}

/** 从模型输出中抠出 JSON（容忍代码块和前后多余文字） */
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
  const allowed = await requireIdentity(interactive)
  if (!allowed) throw new Error('请确认平台身份后重新执行本次操作')
  const epoch = identityEpoch()
  const controller = new AbortController()
  const release = trackIdentityRequest(controller)
  try {
    const res = await fetch(lessonURL('api/chat'), {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, kind }),
      signal: controller.signal,
    })
    const data = await res.json() as { content?: string; error?: string }
    if (epoch !== identityEpoch()) throw new IdentityChangedError()
    if (!res.ok) throw new Error(data.error || `请求失败（HTTP ${res.status}）`)
    if (!data.content) throw new Error('接口返回内容为空。')
    return data.content
  } catch (error) {
    if (epoch !== identityEpoch()) throw new IdentityChangedError()
    throw error
  } finally {
    release()
  }
}
