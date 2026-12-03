import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, FileText, RefreshCw, Target, Trophy, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { loadExamBank, pickQuestion, EXAM_QUESTIONS, type ExamQuestion } from '@/data/examQuestions'
import { matchExamQuestions } from '@/lib/examMatch'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

/** 答错后自动换题的等待秒数 */
const AUTO_SWAP_SECONDS = 8

const LETTERS = ['A', 'B', 'C', 'D'] as const

export function ExamPractice() {
  const [pool, setPool] = useState<ExamQuestion[]>(EXAM_QUESTIONS)
  /** 只存当前题目 id，题目对象从题池派生，题池变化时自动跟随 */
  const [currentId, setCurrentId] = useState(() => pickQuestion(EXAM_QUESTIONS).id)
  const [picked, setPicked] = useState<number | null>(null)
  const [autoIn, setAutoIn] = useState<number | null>(null)
  const [answered, setAnswered] = useState(0)
  const [correct, setCorrect] = useState(0)

  /** 专题匹配结果：null 表示未匹配（全库随机） */
  const [matched, setMatched] = useState<ExamQuestion[] | null>(null)
  const [matchedTopic, setMatchedTopic] = useState<string | null>(null)
  const [matching, setMatching] = useState(false)
  /** 填了专题但没匹配到题（或匹配失败），已回退全库 */
  const [matchFailed, setMatchFailed] = useState(false)

  const topic = useSession((s) => s.guideForm.topic)

  /** 启动时加载真题库 JSON（C-MHChem），失败回退到内置 12 道 */
  useEffect(() => {
    let alive = true
    void loadExamBank().then((bank) => {
      if (alive && bank) setPool([...bank, ...EXAM_QUESTIONS])
    })
    return () => {
      alive = false
    }
  }, [])

  const effectivePool = matched && matched.length > 0 ? matched : pool
  const question = effectivePool.find((q) => q.id === currentId) ?? effectivePool[0]

  /** 学习专题变化（防抖 800ms）后，用大模型挑出相关真题；清空专题则恢复全库 */
  const matchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const t = topic.trim()
    if (matchTimer.current) clearTimeout(matchTimer.current)
    if (!t) {
      matchTimer.current = setTimeout(() => {
        setMatched(null)
        setMatchedTopic(null)
        setMatchFailed(false)
      }, 0)
      return
    }
    matchTimer.current = setTimeout(() => {
      setMatching(true)
      matchExamQuestions(t, pool)
        .then((res) => {
          const ok = res !== null && res.length > 0
          setMatched(ok ? res : null)
          setMatchedTopic(ok ? t : null)
          setMatchFailed(!ok)
          setCurrentId((prev) =>
            ok && res && !res.some((q) => q.id === prev) ? pickQuestion(res).id : prev
          )
        })
        .catch(() => {
          setMatched(null)
          setMatchedTopic(null)
          setMatchFailed(true)
        })
        .finally(() => setMatching(false))
    }, 800)
    return () => {
      if (matchTimer.current) clearTimeout(matchTimer.current)
    }
  }, [topic, pool])

  const nextQuestion = useCallback(() => {
    setAutoIn(null)
    setPicked(null)
    setCurrentId(pickQuestion(effectivePool, question.id).id)
  }, [effectivePool, question.id])

  /** 答错时启动倒计时，到 0 自动换题 */
  useEffect(() => {
    if (autoIn === null) return
    const t = setTimeout(() => {
      if (autoIn <= 1) {
        nextQuestion()
      } else {
        setAutoIn(autoIn - 1)
      }
    }, 1000)
    return () => clearTimeout(t)
  }, [autoIn, nextQuestion])

  function pick(i: number) {
    if (picked !== null) return
    setPicked(i)
    setAnswered((n) => n + 1)
    const isCorrect = i === question.answer
    if (isCorrect) {
      setCorrect((n) => n + 1)
    } else {
      // 做错 → 自动换一道
      setAutoIn(AUTO_SWAP_SECONDS)
    }
  }

  const isCorrectPick = picked === question.answer

  return (
    <Card className="mx-auto w-full max-w-[900px]">
      <CardHeader className="flex items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-[18px] w-[18px] text-[#d9a441]" /> 历年真题挑战
          </CardTitle>
          <CardDescription className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <Target className="h-3.5 w-3.5" />
            {matching ? (
              <span>正在按专题筛选真题（约需十几秒），请稍候…</span>
            ) : matched ? (
              <span>
                专题「{matchedTopic}」· 匹配到 <b className="text-primary">{matched.length}</b> 道相关真题
              </span>
            ) : matchFailed ? (
              <span className="text-[#8a5a12]">
                没匹配到与「{topic.trim()}」直接相关的真题，已回退为全库随机出题
              </span>
            ) : (
              <span>
                全部题库（{pool.length} 道）随机出题 · 在左侧填写学习主题可按专题筛选
              </span>
            )}
          </CardDescription>
        </div>
        <div className="text-right text-xs text-ink-muted">
          已答 <span className="font-semibold text-ink">{answered}</span> 题 · 答对{' '}
          <span className="font-semibold text-primary">{correct}</span> 题
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {matching ? (
          <div className="animate-pulse space-y-2.5" aria-busy="true">
            <div className="h-5 w-44 rounded-full border border-line bg-surface-soft" />
            <div className="mt-4 h-4 w-3/4 rounded border border-line bg-surface-soft" />
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-11 rounded-[10px] border border-line bg-surface-soft" />
            ))}
            <p className="pt-1 text-center text-xs text-ink-muted">
              正在为你的专题挑选相关真题，题目马上就位…
            </p>
          </div>
        ) : (
          <>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary" className="gap-1">
            <FileText className="h-3 w-3" /> {question.source}
          </Badge>
          {question.stage && <Badge variant="muted">{question.stage}</Badge>}
          {pool.length > EXAM_QUESTIONS.length && (
            <span className="text-[11px] text-ink-muted">题库共 {pool.length} 道</span>
          )}
        </div>

        <p className="mt-3 text-[14.5px] leading-relaxed font-medium">{question.stem}</p>

        <div className="mt-3 grid gap-2">
          {question.options.map((opt, i) => {
            const state =
              picked === null
                ? 'idle'
                : i === question.answer
                  ? 'right'
                  : i === picked
                    ? 'wrong'
                    : 'dim'
            return (
              <button
                key={i}
                type="button"
                disabled={picked !== null}
                onClick={() => pick(i)}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2.5 text-left text-[13.5px] transition-colors',
                  state === 'idle' &&
                    'border-line bg-surface-soft hover:border-[#a9d9cd] hover:bg-[#eef7f4]',
                  state === 'right' && 'border-[#4caf7d] bg-[#e8f6ef] font-semibold text-[#2e7d54]',
                  state === 'wrong' && 'border-danger bg-[#fdeeee] font-semibold text-danger',
                  state === 'dim' && 'border-line bg-surface-soft text-ink-muted'
                )}
              >
                <span
                  className={cn(
                    'grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-bold',
                    state === 'right'
                      ? 'border-[#4caf7d] bg-[#4caf7d] text-white'
                      : state === 'wrong'
                        ? 'border-danger bg-danger text-white'
                        : 'border-line bg-white text-ink-muted'
                  )}
                >
                  {LETTERS[i]}
                </span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>

        {picked !== null && (
          <div
            className={cn(
              'mt-3 rounded-[10px] border px-3.5 py-3 text-[13px] leading-relaxed',
              isCorrectPick
                ? 'border-[#bfe3d1] bg-[#f0faf5] text-[#2e7d54]'
                : 'border-[#f3c1c1] bg-[#fdf4f4] text-danger'
            )}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {isCorrectPick ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> 回答正确，很棒！
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4" /> 回答错误，正确答案是{' '}
                  {LETTERS[question.answer]}
                </>
              )}
            </div>
            {question.explain ? (
              <p className="mt-1.5 text-ink">{question.explain}</p>
            ) : (
              <p className="mt-1.5 text-ink-muted">本题暂无解析，可以在「思考对话」里追问相关知识点。</p>
            )}
            <div className="mt-2.5 flex items-center gap-2.5">
              <Button size="sm" onClick={nextQuestion}>
                <RefreshCw /> 来一道新题
              </Button>
              {!isCorrectPick && autoIn !== null && (
                <span className="text-xs text-ink-muted">
                  {autoIn} 秒后自动换题…
                </span>
              )}
            </div>
          </div>
        )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
