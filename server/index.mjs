import { startLessonApplication } from './rdfz-runtime/server.cjs'

const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
})

async function readBody(request) {
  const reader = request.body?.getReader()
  if (!reader) throw new Error('请求内容为空')
  const chunks = []
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > 20_000_000) {
        await reader.cancel()
        throw new Error('请求过大')
      }
      chunks.push(Buffer.from(value))
    }
  } finally {
    reader.releaseLock()
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function convertMessages(messages) {
  if (!Array.isArray(messages) || !messages.length) throw new Error('消息不能为空')
  return messages.map(message => {
    if (!message || !['system', 'user', 'assistant'].includes(message.role)) {
      throw new Error('消息角色无效')
    }
    if (typeof message.content === 'string') {
      return { role: message.role, content: message.content }
    }
    if (!Array.isArray(message.content)) throw new Error('消息内容无效')
    const content = message.content.map(part => {
      if (part?.type === 'text' && typeof part.text === 'string') {
        return { type: 'text', text: part.text }
      }
      if (part?.type === 'image_url' && typeof part.image_url?.url === 'string') {
        const image = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(part.image_url.url)
        if (!image) throw new Error('图片必须为支持格式的本地 data URL')
        return { type: 'image', image: { mimeType: image[1], data: image[2] } }
      }
      throw new Error('消息片段无效')
    })
    return { role: message.role, content }
  })
}

startLessonApplication(async ({ request, context, pathSegments, runtimeServices }) => {
  const path = pathSegments.join('/')
  if (request.method === 'GET' && path === 'api/health') return json({ ok: true })
  if (request.method === 'GET' && path === 'api/session') {
    return json({ student: context.student ?? null, teacher: context.teacher ?? null })
  }
  if (path !== 'api/chat') return json({ error: 'Not found' }, 404)
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  if ((!context.student && !context.teacher) || !context.dataScope) {
    return json({ error: '请先确认平台身份，再重新执行本次操作' }, 401)
  }
  let messages
  try {
    const body = await readBody(request)
    if (!['text', 'vision'].includes(body.kind)) throw new Error('请求类型无效')
    messages = convertMessages(body.messages)
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : '请求格式无效' }, 400)
  }
  try {
    const result = await runtimeServices.chatCompletion({
      messages,
      signal: request.signal,
    })
    if (typeof result.content !== 'string' || !result.content.trim()) {
      return json({ error: '模型服务返回内容为空' }, 502)
    }
    return json({ content: result.content })
  } catch {
    return json({ error: '平台模型服务请求失败，请稍后重试' }, 502)
  }
})
