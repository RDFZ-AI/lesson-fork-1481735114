import { lessonURL } from './identity'

export type TextPart = { type: 'text'; text: string }
export type ImagePart = { type: 'image_url'; image_url: { url: string; detail?: string } }
export type ContentPart = string | Array<TextPart | ImagePart>

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: ContentPart
}

/** 从模型输出中抠出 JSON（容忍 ```json 代码块和前后多余文字） */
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

/** 请求同源后台，模型和密钥由部署者配置。 */
export async function callAI(
  messages: ChatMessage[],
  kind: 'text' | 'vision',
  temperature = 0.7
): Promise<string> {
  const res = await fetch(lessonURL('api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, kind, temperature }),
  })
  const data = await res.json().catch(() => ({})) as { content?: string; error?: string }
  if (!res.ok) throw new Error(data.error || `服务请求失败（HTTP ${res.status}）`)
  if (!data.content) throw new Error('模型返回内容为空')
  return data.content
}
