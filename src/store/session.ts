import { create } from 'zustand'
import { toast } from 'sonner'
import type { CurrentImage, DiagnosisReport, GuideEntry } from '@/types'
import { findChapterByTopic, chapterKey, type BookId } from '@/data/textbooks'

export type TabId = 'diagnose' | 'guide' | 'history'

export interface GuideForm {
  topic: string
  grade: string
  learnedExtra: string
  guideExtra: string
  activeBook: BookId
  selected: Set<string>
}

interface SessionStore {
  activeTab: TabId

  /* 图片诊断 */
  image: CurrentImage | null
  diagnoseLoading: boolean
  diagnosis: { data: DiagnosisReport | null; raw: string; error?: string } | null

  /* 引导学习 */
  guideForm: GuideForm
  guideEntries: GuideEntry[]
  guideStage: 0 | 1 | 2
  guideLoading: boolean
  guideSessionId: string | null

  setTab: (t: TabId) => void
  setImage: (img: CurrentImage | null) => void
  setDiagnoseLoading: (loading: boolean) => void
  setDiagnosis: (d: { data: DiagnosisReport | null; raw: string; error?: string } | null) => void
  patchGuideForm: (patch: Partial<GuideForm>) => void
  toggleChapter: (key: string) => void
  pushGuideEntry: (entry: GuideEntry) => void
  setGuideStage: (stage: 0 | 1 | 2) => void
  setGuideLoading: (loading: boolean) => void
  setGuideSessionId: (id: string | null) => void
  resetGuide: () => void
  jumpToGuide: (topic: string, causeNote?: string) => void
}

export const useSession = create<SessionStore>()((set, get) => ({
  activeTab: 'diagnose',

  image: null,
  diagnoseLoading: false,
  diagnosis: null,

  guideForm: {
    topic: '',
    grade: '高中',
    learnedExtra: '',
    guideExtra: '',
    activeBook: 'b1',
    selected: new Set<string>(),
  },
  guideEntries: [],
  guideStage: 0,
  guideLoading: false,
  guideSessionId: null,

  setTab: (t) => set({ activeTab: t }),
  setImage: (img) => set({ image: img }),
  setDiagnoseLoading: (loading) => set({ diagnoseLoading: loading }),
  setDiagnosis: (d) => set({ diagnosis: d }),

  patchGuideForm: (patch) => set({ guideForm: { ...get().guideForm, ...patch } }),

  toggleChapter: (key) => {
    const { selected } = get().guideForm
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    set({ guideForm: { ...get().guideForm, selected: next } })
  },

  pushGuideEntry: (entry) => set({ guideEntries: [...get().guideEntries, entry] }),
  setGuideStage: (stage) => set({ guideStage: stage }),
  setGuideLoading: (loading) => set({ guideLoading: loading }),
  setGuideSessionId: (id) => set({ guideSessionId: id }),

  resetGuide: () =>
    set({ guideEntries: [], guideStage: 0, guideLoading: false, guideSessionId: null }),

  /** 从诊断报告跳转到引导学习：带主题、带错因背景、自动带前置章节 */
  jumpToGuide: (topic, causeNote) => {
    if (!topic) {
      toast.error('这个条目没有可跳转的主题')
      return
    }
    const form = get().guideForm
    const patch: Partial<GuideForm> = {
      topic,
      guideExtra: causeNote
        ? `来自图片诊断的错因：${causeNote}。请针对这点引导我独立思考。`
        : '',
    }
    try {
      const found = findChapterByTopic(topic, form.grade)
      if (found) {
        patch.activeBook = found.book
        const selected = new Set<string>()
        for (let i = 0; i < found.index; i++) selected.add(chapterKey(found.book, i))
        patch.selected = selected
      }
    } catch {
      /* 自动带入失败时静默忽略，用户可手动勾选 */
    }
    set({
      activeTab: 'guide',
      guideForm: { ...form, ...patch },
      guideEntries: [],
      guideStage: 0,
      guideLoading: false,
      guideSessionId: null,
    })
    toast.success('已跳转到引导学习，主题已带入')
  },
}))
