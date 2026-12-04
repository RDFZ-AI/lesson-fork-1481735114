import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Compass, RotateCcw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, Textarea } from '@/components/ui/input'
import { Spinner } from '@/components/Spinner'
import { Conversation } from '@/components/guide/Conversation'
import { ExamPractice } from '@/components/guide/ExamPractice'
import { callAI, type ChatMessage } from '@/lib/ai'
import { FOLLOWUP_SYSTEM, GUIDE1_SYSTEM, GUIDE2_SYSTEM, SUMMARY_SYSTEM } from '@/lib/prompts'
import { guide1Schema, guide2Schema, parseAIJSON, summarySchema } from '@/lib/schemas'
import { newSessionId, putSession } from '@/lib/history'
import { BOOK_ORDER, TEXTBOOKS, chapterKey, findChapterByTopic, getLearnedText } from '@/data/textbooks'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'
import type { GuideEntry, GuideHistoryPayload } from '@/types'

function setupString(entry: Extract<GuideEntry, { type: 'setup' }>): string {
  return (
    `学习主题：${entry.topic}\n学段：${entry.grade}\n` +
    `已经学过的相关内容（按人教版教材顺序）：${entry.learned || '未指定，请根据学段假设前置知识并在类比中注明'}\n` +
    `其他要求：${entry.extra || '无'}`
  )
}

/** 从结构化对话记录还原出对话上下文（assistant 用原始输出，保证多轮连贯） */
function turnsFromEntries(entries: GuideEntry[]): ChatMessage[] {
  const turns: ChatMessage[] = []
  for (const e of entries) {
    switch (e.type) {
      case 'setup':
        turns.push({ role: 'user', content: setupString(e) })
        break
      case 'guide1':
        turns.push({ role: 'assistant', content: e.raw })
        break
      case 'aiRaw':
        turns.push({ role: 'assistant', content: e.text })
        break
      case 'answer':
        turns.push({ role: 'user', content: `我的思考：${e.text}` })
        break
      case 'guide2':
        turns.push({ role: 'assistant', content: e.raw })
        break
      case 'followupQ':
        turns.push({ role: 'user', content: e.text })
        break
      case 'followupA':
        turns.push({ role: 'assistant', content: e.text })
        break
      case 'summary':
        // 总结卡不参与后续对话上下文
        break
      case 'error':
        break
    }
  }
  return turns
}

export function GuideTab() {
  const form = useSession((s) => s.guideForm)
  const patchGuideForm = useSession((s) => s.patchGuideForm)
  const toggleChapter = useSession((s) => s.toggleChapter)
  const entries = useSession((s) => s.guideEntries)
  const loading = useSession((s) => s.guideLoading)
  const resetGuide = useSession((s) => s.resetGuide)

  const convRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    convRef.current?.scrollTo({ top: convRef.current.scrollHeight, behavior: 'smooth' })
  }, [entries.length, loading])

  async function saveGuideSnapshot(topic: string, grade: string) {
    const s = useSession.getState()
    if (!s.guideSessionId) return
    const now = Date.now()
    await putSession({
      id: s.guideSessionId,
      kind: 'guide',
      title: topic,
      createdAt: now,
      updatedAt: now,
      payload: { topic, grade, entries: s.guideEntries } satisfies GuideHistoryPayload,
    })
  }

  function autoChapters(silent = false) {
    const topic = form.topic.trim()
    if (!topic) {
      if (!silent) {
        toast.error('请先填写学习主题')
      }
      return
    }
    const found = findChapterByTopic(topic, form.grade)
    if (!found) {
      if (!silent) toast.error('没识别到对应章节，请手动勾选或补充')
      return
    }
    const selected = new Set<string>()
    for (let i = 0; i < found.index; i++) selected.add(chapterKey(found.book, i))
    patchGuideForm({ activeBook: found.book, selected })
    if (!silent) {
      const pre = TEXTBOOKS[found.book].chapters
        .slice(0, found.index)
        .map((c) => c.title)
        .join('、')
      toast.success(pre ? `已带入 ${found.index} 个前置章节：${pre}` : '该章是教材起始内容，没有前置章节')
    }
  }

  async function startGuide() {
    const topic = form.topic.trim()
    if (!topic) {
      toast.error('请填写学习主题')
      return
    }

    const learned = getLearnedText(form.selected, form.learnedExtra)
    const entry: GuideEntry = {
      type: 'setup',
      topic,
      grade: form.grade,
      learned,
      extra: form.guideExtra.trim(),
    }
    const s = useSession.getState()
    s.pushGuideEntry(entry)
    s.setGuideStage(1)
    s.setGuideSessionId(newSessionId())
    s.setGuideLoading(true)

    try {
      const raw = await callAI(
        [{ role: 'system', content: GUIDE1_SYSTEM }, { role: 'user', content: setupString(entry) }],
        'text',
        0.7
      )
      const parsed = parseAIJSON(raw, guide1Schema)
      useSession
        .getState()
        .pushGuideEntry(parsed.ok ? { type: 'guide1', data: parsed.data, raw } : { type: 'aiRaw', text: raw })
      await saveGuideSnapshot(topic, form.grade)
    } catch (err) {
      useSession
        .getState()
        .pushGuideEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    } finally {
      useSession.getState().setGuideLoading(false)
    }
  }

  async function submitAnswer(text: string) {
    const s = useSession.getState()
    if (s.guideStage !== 1) return
    const t = text.trim() || '（我暂时没有思路，想直接看解析。）'
    s.pushGuideEntry({ type: 'answer', text: t })
    s.setGuideStage(2)
    s.setGuideLoading(true)

    try {
      const raw = await callAI(
        [{ role: 'system', content: GUIDE2_SYSTEM }, ...turnsFromEntries(useSession.getState().guideEntries)],
        'text',
        0.6
      )
      const parsed = parseAIJSON(raw, guide2Schema)
      useSession
        .getState()
        .pushGuideEntry(parsed.ok ? { type: 'guide2', data: parsed.data, raw } : { type: 'aiRaw', text: raw })
      await saveGuideSnapshot(form.topic.trim(), form.grade)
    } catch (err) {
      useSession
        .getState()
        .pushGuideEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) })
      useSession.getState().setGuideStage(1)
    } finally {
      useSession.getState().setGuideLoading(false)
    }
  }

  async function sendFollowup(text: string) {
    const t = text.trim()
    if (!t) {
      toast.error('请输入你想追问的内容')
      return
    }
    const s = useSession.getState()
    s.pushGuideEntry({ type: 'followupQ', text: t })
    s.setGuideLoading(true)

    try {
      const raw = await callAI(
        [{ role: 'system', content: FOLLOWUP_SYSTEM }, ...turnsFromEntries(useSession.getState().guideEntries)],
        'text',
        0.6
      )
      useSession.getState().pushGuideEntry({ type: 'followupA', text: raw })
      await saveGuideSnapshot(form.topic.trim(), form.grade)
    } catch (err) {
      useSession
        .getState()
        .pushGuideEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    } finally {
      useSession.getState().setGuideLoading(false)
    }
  }

  async function generateSummary() {
    const s = useSession.getState()
    if (s.guideLoading) return
    if (!s.guideEntries.some((e) => e.type === 'guide2')) {
      toast.error('先完成一次引导解析（提交思考或直接看解析），再生成总结')
      return
    }
    s.setGuideLoading(true)
    try {
      const raw = await callAI(
        [
          { role: 'system', content: SUMMARY_SYSTEM },
          ...turnsFromEntries(useSession.getState().guideEntries),
        ],
        'text',
        0.4
      )
      const parsed = parseAIJSON(raw, summarySchema)
      useSession
        .getState()
        .pushGuideEntry(parsed.ok ? { type: 'summary', data: parsed.data } : { type: 'error', message: '总结格式解析失败，请重试一次' })
      await saveGuideSnapshot(form.topic.trim(), form.grade)
    } catch (err) {
      useSession
        .getState()
        .pushGuideEntry({ type: 'error', message: err instanceof Error ? err.message : String(err) })
    } finally {
      useSession.getState().setGuideLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,420px)_1fr]">
      {/* 左：表单 */}
      <Card>
        <CardHeader>
          <CardTitle>今天想学哪个知识点？</CardTitle>
          <CardDescription>AI 先用问题引导你思考，你写下想法后，再给解析与易错点</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <Label htmlFor="topic">
            学习主题 <span className="text-danger">*</span>
          </Label>
          <input
            id="topic"
            value={form.topic}
            onChange={(e) => patchGuideForm({ topic: e.target.value })}
            placeholder="例如：钠元素的性质"
            className="w-full rounded-[10px] border border-line bg-surface-soft px-3 py-2.5 text-sm outline-none transition-colors placeholder:text-[#a8b5b1] focus:border-primary focus:bg-white"
          />

          <Label htmlFor="grade">学段</Label>
          <Select id="grade" value={form.grade} onChange={(e) => patchGuideForm({ grade: e.target.value })}>
            <option value="初中">初中</option>
            <option value="高中">高中</option>
            <option value="大学">大学</option>
          </Select>

          <Label>
            已经学过的教材内容 <span className="font-normal text-xs text-ink-muted">（按人教版章节勾选，用于类比）</span>
          </Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {BOOK_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => patchGuideForm({ activeBook: id })}
                className={cn(
                  'cursor-pointer rounded-lg border px-2.5 py-1 text-[11.5px] transition-colors',
                  id === form.activeBook
                    ? 'border-[#a9d9cd] bg-primary-soft font-semibold text-primary-dark'
                    : 'border-line bg-surface-soft text-ink-muted hover:border-[#bcd4cd] hover:text-ink'
                )}
              >
                {TEXTBOOKS[id].label}
              </button>
            ))}
          </div>
          <div className="mt-2 max-h-[186px] overflow-y-auto rounded-[10px] border border-line bg-surface-soft">
            {TEXTBOOKS[form.activeBook].chapters.map((c, i) => {
              const key = chapterKey(form.activeBook, i)
              const checked = form.selected.has(key)
              return (
                <label
                  key={key}
                  className={cn(
                    'flex cursor-pointer flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line px-2.5 py-1.5 transition-colors last:border-b-0 hover:bg-[#eef7f4]',
                    checked && 'bg-primary-soft'
                  )}
                >
                  <input
                    type="checkbox"
                    className="m-0 accent-primary"
                    checked={checked}
                    onChange={() => toggleChapter(key)}
                  />
                  <span className="text-[12.5px] font-semibold">{c.title}</span>
                  <span className="basis-full pl-5 text-[11px] text-ink-muted">{c.hint}</span>
                </label>
              )
            })}
          </div>

          <Label htmlFor="learned-extra">补充已学内容（可选）</Label>
          <Textarea
            id="learned-extra"
            rows={2}
            value={form.learnedExtra}
            onChange={(e) => patchGuideForm({ learnedExtra: e.target.value })}
            placeholder="例如：初中还学过金属活动性顺序；竞赛中学过配位化合物"
          />
          <Button variant="ghost" size="block-sm" className="mt-2" onClick={() => autoChapters(false)}>
            <Sparkles /> 按主题自动带入前置章节
          </Button>

          <Label htmlFor="guide-extra">其他要求（可选）</Label>
          <Textarea
            id="guide-extra"
            rows={2}
            value={form.guideExtra}
            onChange={(e) => patchGuideForm({ guideExtra: e.target.value })}
            placeholder="例如：多用生活例子，或者重点讲和已学物质的类比"
          />

          <Button className="mt-4 w-full" onClick={startGuide} disabled={loading}>
            <Compass /> 生成引导问题
          </Button>
          <p className="mt-2.5 text-center text-xs text-ink-muted">
            提示：生成后先别急着看答案，把你的想法写下来，收获会更大。
          </p>
        </CardContent>
      </Card>

      {/* 右：对话 */}
      <Card>
        <CardHeader className="flex items-start justify-between">
          <div>
            <CardTitle>思考对话</CardTitle>
            <CardDescription>引导 → 你的思考 → 解析与易错点 → 追问</CardDescription>
          </div>
          {entries.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => resetGuide()}>
              <RotateCcw /> 重新开始
            </Button>
          )}
        </CardHeader>
        <CardContent className="max-h-[70vh] overflow-y-auto pt-0 lg:max-h-[calc(100vh-220px)]" ref={convRef}>
          <Conversation
            entries={entries}
            interactive
            onAnswer={submitAnswer}
            onFollowup={sendFollowup}
            onSummary={generateSummary}
            summaryLoading={loading}
          />
          {loading && (
            <div className="mb-4 flex gap-2.5">
              <div className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-primary-soft text-[15px]">
                🧪
              </div>
              <div className="rounded-[4px_12px_12px_12px] border border-line bg-surface px-3.5 py-3">
                <Spinner text="正在思考…" />
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      </div>

      {/* 下方：历年真题挑战 */}
      <ExamPractice />
    </div>
  )
}
