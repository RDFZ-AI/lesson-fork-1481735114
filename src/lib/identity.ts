import { useSession } from '@/store/session'

interface LessonSession {
  student: Record<string, unknown> | null
  teacher: Record<string, unknown> | null
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stable(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

// Preserve the current normal or teacher document directory. A bare mount root
// is a directory, whereas an explicit HTML document resolves relative to itself.
export function lessonURL(relative: string): URL {
  const root = new URL(window.location.href)
  root.search = ''
  root.hash = ''
  if (!root.pathname.endsWith('/') && !/\.html?$/i.test(root.pathname)) root.pathname += '/'
  return new URL(relative, root)
}

let session: LessonSession = { student: null, teacher: null }
let ready = false
let epoch = 0
let uiRevision = 0
let lastSnapshot: string | undefined
let sessionRequest = 0
let sessionController: AbortController | undefined
const requests = new Set<AbortController>()
const subscribers = new Set<() => void>()

export const identityEpoch = () => epoch
export const identityRevision = () => uiRevision
export const subscribeIdentity = (listener: () => void) => {
  subscribers.add(listener)
  return () => { subscribers.delete(listener) }
}

export function trackIdentityRequest(controller: AbortController): () => void {
  requests.add(controller)
  return () => { requests.delete(controller) }
}

function clearIdentityState() {
  epoch++
  for (const controller of requests) controller.abort()
  requests.clear()
  const activeTab = useSession.getState().activeTab
  useSession.setState({ ...useSession.getInitialState(), activeTab }, true)
  uiRevision++
  for (const listener of subscribers) listener()
}

export async function confirmIdentity(): Promise<boolean> {
  const sequence = ++sessionRequest
  const currentEpoch = epoch
  sessionController?.abort()
  const controller = new AbortController()
  sessionController = controller
  try {
    const response = await fetch(lessonURL('api/session'), {
      cache: 'no-store', credentials: 'same-origin', signal: controller.signal,
    })
    if (!response.ok) throw new Error('会话读取失败')
    const next = await response.json() as LessonSession
    if (sequence !== sessionRequest || currentEpoch !== epoch) return false
    const normalized = { student: next.student ?? null, teacher: next.teacher ?? null }
    if (ready && stable(session) !== stable(normalized)) clearIdentityState()
    session = normalized
    ready = true
    return Boolean(session.student || session.teacher)
  } catch {
    if (sequence === sessionRequest && currentEpoch === epoch) {
      if (session.student || session.teacher) clearIdentityState()
      session = { student: null, teacher: null }
      ready = false
    }
    return false
  }
}

/** Only call this from an explicit user action. Snapshots never open login. */
export function requestLessonLogin(): void {
  window.frameElement?.dispatchEvent(new CustomEvent('rdfz:lesson-identity'))
}

export async function requireIdentity(interactive: boolean): Promise<boolean> {
  const confirmed = await confirmIdentity()
  if (confirmed) return true
  if (interactive) requestLessonLogin()
  return false
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return
  if (event.data?.type !== 'rdfz:lesson-identity-changed') return
  const signature = stable(event.data.student ?? null)
  if (signature === lastSnapshot) return
  const changed = lastSnapshot !== undefined || (ready && stable(session.student) !== signature)
  lastSnapshot = signature
  sessionRequest++
  sessionController?.abort()
  if (changed) clearIdentityState()
  session = { student: null, teacher: null }
  ready = false
  void confirmIdentity()
})

// Install the snapshot listener before the initial asynchronous session read.
void confirmIdentity()
