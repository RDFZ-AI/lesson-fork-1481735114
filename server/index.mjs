import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('../public/', import.meta.url)))
const base = '/' + (process.env.BASE_PATH || '').split('/').filter(Boolean).join('/')
const prefix = base === '/' ? '' : base
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
const json = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)) }

async function chat(req, res) {
  try {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (Buffer.byteLength(body) > 16 * 1024 * 1024) return json(res, 413, { error: '请求内容过大' })
    }
    const { kind, messages, temperature } = JSON.parse(body)
    if (!['text', 'vision'].includes(kind) || !Array.isArray(messages) || !messages.length || !messages.every(m => m && ['system', 'user', 'assistant'].includes(m.role) && (typeof m.content === 'string' || Array.isArray(m.content))) || (temperature !== undefined && (typeof temperature !== 'number' || temperature < 0 || temperature > 2))) return json(res, 400, { error: '请求格式无效' })
    const vision = kind === 'vision'
    const key = (vision ? process.env.VISION_API_KEY : process.env.TEXT_API_KEY) || process.env.API_KEY
    const model = vision ? process.env.VISION_MODEL : process.env.TEXT_MODEL
    const url = (vision ? process.env.VISION_BASE_URL : process.env.TEXT_BASE_URL) || process.env.API_BASE_URL || 'https://api.openai.com/v1'
    if (!key || !model) return json(res, 503, { error: '模型服务尚未配置，请联系部署者。' })
    const upstream = await fetch(url.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: temperature ?? 0.7, stream: false }),
      signal: AbortSignal.timeout(120000),
    })
    if (!upstream.ok) return json(res, 502, { error: `模型服务请求失败（HTTP ${upstream.status}）` })
    const data = await upstream.json()
    const content = data.choices?.[0]?.message?.content
    const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map(p => typeof p === 'string' ? p : p?.text || '').join('') : ''
    if (!text) return json(res, 502, { error: '模型服务返回内容为空' })
    return json(res, 200, { content: text })
  } catch (error) {
    if (error instanceof SyntaxError) return json(res, 400, { error: '请求格式无效' })
    return json(res, 502, { error: '模型服务连接失败，请稍后重试。' })
  }
}

createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  if (pathname === `${prefix}/api/health` && req.method === 'GET') return json(res, 200, { ok: true })
  if (pathname === `${prefix}/api/chat` && req.method === 'POST') return chat(req, res)
  if (pathname === prefix && prefix) { res.writeHead(308, { Location: `${prefix}/` }); return res.end() }
  if (!pathname.startsWith(`${prefix}/`) || !['GET', 'HEAD'].includes(req.method) || pathname.startsWith(`${prefix}/api/`)) return json(res, 404, { error: 'Not found' })
  try {
    const relative = decodeURIComponent(pathname.slice(prefix.length + 1)) || 'index.html'
    const path = resolve(root, relative)
    if (!path.startsWith(root + sep)) return json(res, 404, { error: 'Not found' })
    const data = await readFile(path)
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch { json(res, 404, { error: 'Not found' }) }
}).listen(Number(process.env.PORT || 3000), process.env.HOSTNAME || '0.0.0.0', () => console.log(`Listening on ${process.env.HOSTNAME || '0.0.0.0'}:${process.env.PORT || 3000}${prefix}/`))
