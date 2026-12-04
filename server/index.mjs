import http from 'node:http'

const base = `/${(process.env.BASE_PATH || '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '')
const port = Number(process.env.PORT || 3000)
const host = process.env.HOSTNAME || '0.0.0.0'
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  if (req.method === 'GET' && path === `${base}/health`) return send(res, 200, { ok: true })
  if (req.method !== 'POST' || path !== `${base}/api/chat`) return send(res, 404, { error: 'Not found' })
  try {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 20_000_000) return send(res, 413, { error: '请求过大' })
    }
    const { messages, kind, temperature } = JSON.parse(body)
    if (!Array.isArray(messages) || !['text', 'vision'].includes(kind) || (temperature !== undefined && (typeof temperature !== 'number' || temperature < 0 || temperature > 2))) {
      return send(res, 400, { error: '请求格式无效' })
    }
    const { AI_BASE_URL, AI_API_KEY, AI_TEXT_MODEL, AI_VISION_MODEL } = process.env
    const model = kind === 'vision' ? AI_VISION_MODEL : AI_TEXT_MODEL
    if (!AI_BASE_URL || !AI_API_KEY || !model) return send(res, 503, { error: '服务端模型尚未配置' })
    const upstream = await fetch(`${AI_BASE_URL.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${AI_API_KEY}` },
      body: JSON.stringify({ model, messages, temperature, stream: false }),
    })
    const data = await upstream.json()
    if (!upstream.ok) return send(res, 502, { error: '模型服务请求失败' })
    const value = data.choices?.[0]?.message?.content
    const content = typeof value === 'string' ? value : Array.isArray(value) ? value.map(p => typeof p === 'string' ? p : p.text || '').join('') : ''
    if (!content) return send(res, 502, { error: '模型服务返回内容为空' })
    return send(res, 200, { content })
  } catch {
    return send(res, 502, { error: '模型服务请求失败或请求格式无效' })
  }
}).listen(port, host, () => console.log(`Listening on ${host}:${port}${base}`))
