import { useSession } from '@/store/session'

const mounted = location.pathname.match(/^\/lesson-app\/[^/]+(?:\/_teacher\/[^/]+)?/)
export const lessonRoot = mounted
  ? new URL(mounted[0] + '/', location.origin)
  : new URL(import.meta.env.BASE_URL, location.origin)

let revision = 0
let confirmed = false
let authorized = false
let snapshotKey: string | undefined
let controller = new AbortController()
let sessionController: AbortController | undefined
let lastLogin = 0

function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return '{' + Object.keys(record).sort().map(k => JSON.stringify(k) + ':' + stable(record[k])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}

export function requestLessonLogin(): void {
  if (Date.now() - lastLogin < 500) return
  lastLogin = Date.now()
  window.frameElement?.dispatchEvent(new CustomEvent('rdfz:lesson-identity'))
}

export function identityRequest() {
  return { revision, signal: controller.signal }
}

export function isCurrentIdentity(version: number): boolean {
  return version === revision
}

export async function refreshLessonIdentity(): Promise<boolean> {
  sessionController?.abort()
  const current = new AbortController()
  sessionController = current
  const version = revision
  try {
    const response = await fetch(new URL('api/session', lessonRoot), {
      credentials: 'same-origin', cache: 'no-store', signal: current.signal,
    })
    if (!response.ok) throw new Error('身份读取失败')
    const data = await response.json() as { student?: unknown; teacher?: unknown }
    if (version !== revision || current !== sessionController) return false
    confirmed = true
    authorized = Boolean(data.student || data.teacher)
    return authorized
  } catch {
    if (version === revision && current === sessionController) {
      confirmed = false
      authorized = false
    }
    return false
  }
}

export async function requireLessonIdentity(interactive = true): Promise<void> {
  if (!confirmed) await refreshLessonIdentity()
  if (authorized) return
  if (interactive) requestLessonLogin()
  throw new Error('请先确认平台身份，然后重试本次操作。')
}

window.addEventListener('message', (event: MessageEvent) => {
  if (event.source !== window.parent || event.origin !== location.origin) return
  if (event.data?.type !== 'rdfz:lesson-identity-changed') return
  const key = stable(event.data.student ?? null)
  if (key === snapshotKey) return
  snapshotKey = key
  revision++
  confirmed = false
  authorized = false
  controller.abort()
  controller = new AbortController()
  useSession.setState({
    image: null, diagnosis: null, diagnoseLoading: false,
    guideEntries: [], guideStage: 0, guideLoading: false, guideSessionId: null,
    guideForm: {
      topic: '', grade: '高中', learnedExtra: '', guideExtra: '',
      activeBook: 'b1', selected: new Set<string>(),
    },
  })
  void refreshLessonIdentity()
})

void refreshLessonIdentity()
