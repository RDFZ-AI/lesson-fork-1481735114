import { useSession } from '@/store/session'

// 当前应用仅有一个文档入口；从实际文档位置保留普通或教师挂载前缀。
const root = new URL(location.href)
root.search = ''
root.hash = ''
if (/\/index\.html$/.test(root.pathname)) root.pathname = root.pathname.slice(0, -10)
else if (!root.pathname.endsWith('/')) root.pathname += '/'

export function lessonURL(path: string): URL {
  return new URL(path, root)
}

type Identity = Record<string, unknown> | null
type Session = { student: Identity; teacher: Identity }
let current: Session = { student: null, teacher: null }
let generation = 0
let controller = new AbortController()
let snapshotKey: string | undefined
let loginPending = false
let loginTimer: ReturnType<typeof setTimeout> | undefined

function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stable((value as Record<string, unknown>)[key])).join(',') + '}'
  return JSON.stringify(value) ?? 'null'
}

export function requestLessonLogin(): void {
  if (loginPending) return
  loginPending = true
  window.frameElement?.dispatchEvent(new CustomEvent('rdfz:lesson-identity'))
  clearTimeout(loginTimer)
  // 取消身份选择没有独立消息；允许用户稍后再次主动尝试。
  loginTimer = setTimeout(() => { loginPending = false }, 1000)
}

export function identitySignal(): AbortSignal {
  return controller.signal
}

export function getLessonIdentity(): Session {
  return current
}

export async function refreshLessonIdentity(): Promise<Session> {
  const version = generation
  const response = await fetch(lessonURL('api/session'), { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
  if (!response.ok) throw new Error('身份确认失败，请稍后重试。')
  const data = await response.json() as Session
  if (version !== generation) throw new Error('身份已切换')
  current = { student: data.student ?? null, teacher: data.teacher ?? null }
  return current
}

// 先监听，再启动会话读取；消息仅触发服务端重新确认。
window.addEventListener('message', event => {
  if (event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'rdfz:lesson-identity-changed') return
  const key = stable(event.data.student ?? null)
  if (key === snapshotKey) return
  const hadIdentity = Boolean(current.student || current.teacher)
  const hadSnapshot = snapshotKey !== undefined
  snapshotKey = key
  generation++
  controller.abort()
  controller = new AbortController()
  current = { student: null, teacher: null }
  loginPending = false
  clearTimeout(loginTimer)
  if (hadIdentity || hadSnapshot) {
    const activeTab = useSession.getState().activeTab
    useSession.setState({ ...useSession.getInitialState(), activeTab })
  }
  void refreshLessonIdentity().catch(() => {})
})
void refreshLessonIdentity().catch(() => {})
