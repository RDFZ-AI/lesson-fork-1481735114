import runtime from '../rdfz-runtime/server.cjs'
const { startLessonApplication } = runtime
const json = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

function convertMessages(messages) {
  if (!Array.isArray(messages) || !messages.length) throw new TypeError('invalid_messages')
  return messages.map(m => {
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) throw new TypeError('invalid_role')
    if (typeof m.content === 'string') return { role: m.role, content: m.content }
    if (!Array.isArray(m.content)) throw new TypeError('invalid_content')
    return { role: m.role, content: m.content.map(part => {
      if (part?.type === 'text' && typeof part.text === 'string') return { type: 'text', text: part.text }
      if (part?.type === 'image_url') {
        const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(part.image_url?.url || '')
        if (match) return { type: 'image', image: { data: match[2], mimeType: match[1] } }
      }
      throw new TypeError('invalid_part')
    }) }
  })
}

startLessonApplication(async ({ request, context, pathSegments, runtimeServices }) => {
  const path = pathSegments.join('/')
  if (path === 'api/health' && request.method === 'GET') return json(200, { ok: true })
  if (path === 'api/session' && request.method === 'GET') {
    return json(200, { student: context.student ?? null, teacher: context.teacher ?? null })
  }
  if (path !== 'api/chat' || request.method !== 'POST') return json(404, { error: 'Not found' })
  if ((!context.student && !context.teacher) || !context.dataScope) return json(401, { error: '请先确认平台身份，然后重试本次操作。' })
  try {
    let size = 0
    const chunks = []
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength
      if (size > 16 * 1024 * 1024) return json(413, { error: '请求内容过大' })
      chunks.push(chunk)
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!['text', 'vision'].includes(body.kind)) return json(400, { error: '请求格式无效' })
    const messages = convertMessages(body.messages)
    const result = await runtimeServices.chatCompletion({
      messages,
      timeoutMs: 120000,
      signal: request.signal,
    })
    if (typeof result.content !== 'string' || !result.content) return json(502, { error: '模型服务返回内容为空' })
    return json(200, { content: result.content })
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return json(400, { error: '请求格式无效' })
    return json(502, { error: '模型服务连接失败，请稍后重试。' })
  }
})
