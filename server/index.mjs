import { startLessonApplication } from './rdfz-runtime/server.cjs'

const json = (status, value) => new Response(JSON.stringify(value), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

async function chat(request) {
  try {
    const reader = request.body?.getReader()
    if (!reader) return json(400, { error: '请求格式无效' })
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
      chunks.push(value)
    }
    const { kind, messages, temperature } = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!['text', 'vision'].includes(kind) || !Array.isArray(messages) || !messages.length || !messages.every(m => m && ['system', 'user', 'assistant'].includes(m.role) && (typeof m.content === 'string' || Array.isArray(m.content))) || (temperature !== undefined && (typeof temperature !== 'number' || temperature < 0 || temperature > 2))) return json(400, { error: '请求格式无效' })
    const vision = kind === 'vision'
    const key = (vision ? process.env.VISION_API_KEY : process.env.TEXT_API_KEY) || process.env.API_KEY
    const model = vision ? process.env.VISION_MODEL : process.env.TEXT_MODEL
    const url = (vision ? process.env.VISION_BASE_URL : process.env.TEXT_BASE_URL) || process.env.API_BASE_URL || 'https://api.openai.com/v1'
    if (!key || !model) return json(503, { error: '模型服务尚未配置，请联系部署者。' })
    const upstream = await fetch(url.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: temperature ?? 0.7, stream: false }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(120000)]),
    })
    if (!upstream.ok) return json(502, { error: `模型服务请求失败（HTTP ${upstream.status}）` })
    const data = await upstream.json()
    const content = data.choices?.[0]?.message?.content
    const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map(p => typeof p === 'string' ? p : p?.text || '').join('') : ''
    if (!text) return json(502, { error: '模型服务返回内容为空' })
    return json(200, { content: text })
  } catch (error) {
    if (error instanceof SyntaxError) return json(400, { error: '请求格式无效' })
    return json(502, { error: '模型服务连接失败，请稍后重试。' })
  }
}

startLessonApplication(async ({ request, context, pathSegments }) => {
  const path = pathSegments.join('/')
  if (path === 'api/health' && request.method === 'GET') return json(200, { ok: true })
  if (path === 'api/session' && request.method === 'GET') {
    return json(200, { student: context.student ?? null, teacher: context.teacher ?? null })
  }
  if (path === 'api/chat' && request.method === 'POST') return chat(request)
  return json(404, { error: 'Not found' })
})
