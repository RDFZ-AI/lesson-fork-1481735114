import { identitySignal, lessonURL, refreshLessonIdentity, requestLessonLogin } from './identity'

export type TextPart = { type: 'text'; text: string }
export type ImagePart = { type: 'image_url'; image_url: { url: string; detail?: string } }
export type ContentPart = string | Array<TextPart | ImagePart>

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: ContentPart
}

/** 从模型输出中抠出 JSON（容忍代码块和前后多余文字）。 */
export function extractJSON(raw: string | null | undefined): unknown | null {
  if (!raw) return null
  let s = String(raw).trim()
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) s = fence[1].trim()
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start >= 0 && end > start) s = s.slice(start, end + 1)
  try { return JSON.parse(s) as unknown } catch { return null }
}

/** interactive=false 用于自动专题匹配，绝不主动打开登录框。 */
export async function callAI(
  messages: ChatMessage[],
  kind: 'text' | 'vision',
  _temperature = 0.7,
  interactive = true
): Promise<string> {
  const signal = identitySignal()
  try {
    const session = await refreshLessonIdentity()
    if (signal.aborted) return new Promise<string>(() => {})
    if (!session.student && !session.teacher) {
      if (interactive) requestLessonLogin()
      throw new Error('请确认平台身份后重新执行本次操作。')
    }
    const res = await fetch(lessonURL('api/chat'), {
      method: 'POST',
      credentials: 'same-origin',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, kind }),
    })
    const data = await res.json().catch(() => ({})) as { content?: string; error?: string }
    if (signal.aborted) return new Promise<string>(() => {})
    if (res.status === 401 && interactive) requestLessonLogin()
    if (!res.ok) throw new Error(data.error || `服务请求失败（HTTP ${res.status}）`)
    if (!data.content) throw new Error('模型返回内容为空')
    return data.content
  } catch (error) {
    // 已切换身份的调用不再交给旧页面回调，避免写入报告、对话或本机历史。
    if (signal.aborted) return new Promise<string>(() => {})
    throw error
  }
}
