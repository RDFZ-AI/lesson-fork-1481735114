export interface LessonStudent {
  kind: string
  studentId: string
  name: string
  schoolId: string
  classId: string | null
  className: string | null
  studentNumber: string | null
  group?: unknown
}

export interface LessonIdentity {
  student: LessonStudent | null
  teacher: unknown | null
}

export function lessonURL(path: string): URL {
  const current = new URL(window.location.href)
  const mounted = current.pathname.match(/^\/lesson-app\/[^/]+(?:\/_teacher\/[^/]+)?(?:\/|$)/)
  const root = mounted
    ? new URL(mounted[0].replace(/\/$/, '') + '/', current.origin)
    : new URL(import.meta.env.BASE_URL, current.origin)
  return new URL(path, root)
}

let identity: LessonIdentity | null = null
let generation = 0
let pending: AbortController | null = null
let lastSnapshot: string | undefined

export function getLessonIdentity(): LessonIdentity | null {
  return identity
}

export function requestLessonLogin(): void {
  window.frameElement?.dispatchEvent(new CustomEvent('rdfz:lesson-identity'))
}

export async function refreshLessonIdentity(): Promise<LessonIdentity | null> {
  const version = ++generation
  pending?.abort()
  const controller = new AbortController()
  pending = controller
  identity = null
  try {
    const response = await fetch(lessonURL('api/session'), {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('会话读取失败')
    const value = await response.json() as LessonIdentity
    if (version !== generation) return null
    identity = { student: value.student ?? null, teacher: value.teacher ?? null }
    return identity
  } catch {
    return null
  } finally {
    if (version === generation) pending = null
  }
}

function stable(value: unknown): string {
  if (value === undefined) return 'undefined'
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  const object = value as Record<string, unknown>
  return '{' + Object.keys(object).sort().map(key => JSON.stringify(key) + ':' + stable(object[key])).join(',') + '}'
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return
  if (event.data?.type !== 'rdfz:lesson-identity-changed') return
  const key = stable(event.data.student ?? null)
  if (key === lastSnapshot) return
  lastSnapshot = key
  identity = null
  void refreshLessonIdentity()
})

// 监听先于读取；会话失败不阻塞应用挂载，也不打开登录框。
void refreshLessonIdentity()
