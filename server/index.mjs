import { startLessonApplication } from './rdfz-runtime/server.cjs'

const json = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

function convertMessages(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > 200) throw new SyntaxError('messages')
  return messages.map(message => {
    if (!message || !['system', 'user', 'assistant'].includes(message.role)) throw new SyntaxError('role')
    let content = message.content
    if (Array.isArray(content)) {
      content = content.map(part => {
        if (part?.type === 'text' && typeof part.text === 'string') return { type: 'text', text: part.text }
        if (part?.type === 'image_url') {
          const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(part.image_url?.url || '')
          if (match) return { type: 'image', image: { data: match[2], mimeType: match[1] } }
        }
        throw new SyntaxError('content')
      })
    } else if (typeof content !== 'string') throw new SyntaxError('content')
    return { role: message.role, content }
  })
}

startLessonApplication(async ({ request, context, pathSegments, runtimeServices }) => {
  const path = pathSegments.join('/')
  if (path === 'api/health' && request.method === 'GET') return json(200, { ok: true })
  if (path === 'api/session' && request.method === 'GET') {
    return json(200, { student: context.student ?? null, teacher: context.teacher ?? null })
  }
  if (path !== 'api/chat' || request.method !== 'POST') return json(404, { error: 'Not found' })
  if ((!context.student && !context.teacher) || !context.dataScope) return json(401, { error: '请先确认平台身份，再重试本次操作。' })
  const declaredLength = Number(request.headers.get('content-length'))
  if (declaredLength > 16 * 1024 * 1024) return json(413, { error: '请求内容过大' })
  try {
    const reader = request.body?.getReader()
    if (!reader) throw new SyntaxError('body')
    const chunks = []
    let size = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 16 * 1024 * 1024) {
        await reader.cancel()
        return json(413, { error: '请求内容过大' })
      }
      chunks.push(Buffer.from(value))
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!['text', 'vision'].includes(body.kind)) throw new SyntaxError('kind')
    const messages = convertMessages(body.messages)
    const result = await runtimeServices.chatCompletion({ messages, timeoutMs: 120000, signal: request.signal })
    if (typeof result.content !== 'string' || !result.content) return json(502, { error: '模型服务返回内容为空' })
    return json(200, { content: result.content })
  } catch (error) {
    if (error instanceof SyntaxError) return json(400, { error: '请求格式无效' })
    return json(502, { error: '模型服务连接失败，请稍后重试。' })
  }
})
