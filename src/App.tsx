import { BookOpen, Camera, History } from 'lucide-react'
import { Toaster } from 'sonner'
import { TopBar } from '@/components/TopBar'
import { DiagnoseTab } from '@/components/diagnose/DiagnoseTab'
import { GuideTab } from '@/components/guide/GuideTab'
import { HistoryTab } from '@/components/history/HistoryTab'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

const TABS = [
  { id: 'diagnose' as const, label: '图片诊断', icon: Camera },
  { id: 'guide' as const, label: '引导学习', icon: BookOpen },
  { id: 'history' as const, label: '历史记录', icon: History },
]

export default function App() {
  const activeTab = useSession((s) => s.activeTab)
  const setTab = useSession((s) => s.setTab)

  return (
    <div className="mx-auto max-w-[1240px] px-[22px] pb-10">
      <TopBar />

      <nav className="mb-5 flex gap-2 border-b border-line" role="tablist" aria-label="功能切换">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={activeTab === id}
            onClick={() => setTab(id)}
            className={cn(
              '-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 border-transparent bg-transparent px-4 py-2.5 font-semibold text-ink-muted transition-colors hover:text-ink',
              activeTab === id && 'border-primary text-primary'
            )}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </nav>

      <main>
        {activeTab === 'diagnose' && <DiagnoseTab />}
        {activeTab === 'guide' && <GuideTab />}
        {activeTab === 'history' && <HistoryTab />}
      </main>

      <footer className="pt-6 text-center text-xs text-ink-muted">
        诊断报告和学习记录保存在本机浏览器 · 化学启思
      </footer>

      <Toaster position="bottom-center" richColors />
    </div>
  )
}
