import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './lib/migrate'
import { identityRevision, subscribeIdentity } from './lib/identity'
import App from './App'

function Lesson() {
  const revision = useSyncExternalStore(subscribeIdentity, identityRevision)
  return <App key={revision} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Lesson />
  </StrictMode>
)
