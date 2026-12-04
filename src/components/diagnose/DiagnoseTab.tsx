import { useRef, useState } from 'react'
import { useDropzone } from '@/hooks/useDropzone'
import { Copy, ImagePlus, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/input'
import { Spinner } from '@/components/Spinner'
import { Markdown } from '@/components/Markdown'
import { DiagnoseResult } from '@/components/diagnose/DiagnoseResult'
import { callAI } from '@/lib/ai'
import { DIAGNOSE_SYSTEM } from '@/lib/prompts'
import { diagnosisSchema, parseAIJSON } from '@/lib/schemas'
import { newSessionId, putSession } from '@/lib/history'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'
import type { DiagnoseHistoryPayload } from '@/types'

export function DiagnoseTab() {
  const image = useSession((s) => s.image)
  const setImage = useSession((s) => s.setImage)
  const loading = useSession((s) => s.diagnoseLoading)
  const setLoading = useSession((s) => s.setDiagnoseLoading)
  const diagnosis = useSession((s) => s.diagnosis)
  const setDiagnosis = useSession((s) => s.setDiagnosis)
  const jumpToGuide = useSession((s) => s.jumpToGuide)

  const [focus, setFocus] = useState('')
  const [answer, setAnswer] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const dropzone = useDropzone((file) => handleFile(file))

  async function handleFile(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('图片请小于 10MB')
      return
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
    setImage({ dataUrl, name: file.name })
  }

  async function diagnose() {
    const { image: img } = useSession.getState()
    if (!img) {
      toast.error('请先上传一张图片')
      return
    }

    setLoading(true)
    setDiagnosis(null)

    const focusText = focus.trim()
    const answerText = answer.trim()
    const userText =
      (focusText ? `请重点关注：${focusText}\n` : '') +
      (answerText ? `我的作答：${answerText}\n` : '') +
      '请诊断这张图片中的化学学习内容，重点分析错因。'

    try {
      const raw = await callAI(
        [
          { role: 'system', content: DIAGNOSE_SYSTEM },
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: img.dataUrl, detail: 'high' } },
            ],
          },
        ],
        'vision',
        0.4
      )
      const parsed = parseAIJSON(raw, diagnosisSchema)
      setDiagnosis({ data: parsed.ok ? parsed.data : null, raw })

      const payload: DiagnoseHistoryPayload = {
        imageDataUrl: img.dataUrl,
        imageName: img.name,
        focus: focusText,
        answer: answerText,
        report: parsed.ok ? parsed.data : null,
        raw,
      }
      const title = parsed.ok
        ? parsed.data.question_type.split(/[，,、/]/)[0].trim() || '图片诊断'
        : '图片诊断'
      const now = Date.now()
      await putSession({
        id: newSessionId(),
        kind: 'diagnose',
        title,
        createdAt: now,
        updatedAt: now,
        payload,
      })
    } catch (err) {
      setDiagnosis({ data: null, raw: '', error: err instanceof Error ? err.message : String(err) })
    } finally {
      setLoading(false)
    }
  }

  function copyReport() {
    const d = useSession.getState().diagnosis
    if (!d) return
    navigator.clipboard
      .writeText(d.raw || JSON.stringify(d.data, null, 2))
      .then(() => toast.success('报告已复制'))
      .catch(() => toast.error('复制失败，请手动选择文本'))
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,420px)_1fr]">
      {/* 左：输入 */}
      <Card>
        <CardHeader>
          <CardTitle>上传你的题目 / 笔记</CardTitle>
          <CardDescription>拍照或截图上传，AI 会按题型结构化定位错因、给出引导入口</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {image ? (
            <div className="relative mt-0">
              <img
                src={image.dataUrl}
                alt="已上传图片预览"
                className="max-h-[260px] w-full rounded-[10px] border border-line bg-white object-contain"
              />
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-2 top-2 bg-white/90"
                onClick={() => setImage(null)}
              >
                <X /> 移除
              </Button>
            </div>
          ) : (
            <div
              tabIndex={0}
              role="button"
              aria-label="选择图片"
              className={cn(
                'cursor-pointer rounded-xl border-2 border-dashed border-[#c9d8d3] bg-surface-soft px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary-soft',
                dropzone.dragOver && 'border-primary bg-primary-soft'
              )}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              {...dropzone.handlers}
            >
              <div className="text-[34px] leading-none">
                <ImagePlus className="mx-auto size-9 text-primary" />
              </div>
              <div className="mt-1.5 font-semibold">点击选择图片，或拖拽到此处</div>
              <div className="mt-0.5 text-xs text-ink-muted">支持 JPG / PNG / WEBP，建议单张 &lt; 10MB</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
          )}

          <Label htmlFor="diagnose-focus">重点关注（可选）</Label>
          <Textarea
            id="diagnose-focus"
            rows={2}
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="例如：这块钠和水的反应我总是搞不清，帮我重点讲讲"
          />

          <Label htmlFor="diagnose-answer">我的作答（可选，能更准确定位错因）</Label>
          <Textarea
            id="diagnose-answer"
            rows={2}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="把你写的答案或选择打在这里；图片里有手写答案可不填"
          />

          <div className="mt-3.5 flex items-start gap-2 rounded-[10px] border border-[#f3dcb6] bg-accent-soft px-3 py-2.5 text-[12.5px] leading-relaxed text-[#8a5a12]">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              图片诊断必须使用<strong>视觉模型</strong>。请在设置里填写支持图片的模型（如 gpt-4o /
              qwen-vl-max / glm-4v-plus），否则会报错。
            </span>
          </div>

          <Button className="mt-4 w-full" onClick={diagnose} disabled={loading}>
            <RefreshCw /> {loading ? '诊断中…' : '开始诊断'}
          </Button>
        </CardContent>
      </Card>

      {/* 右：报告 */}
      <Card>
        <CardHeader className="flex items-start justify-between">
          <div>
            <CardTitle>诊断报告</CardTitle>
            <CardDescription>按题型结构化的易错点与错因分析</CardDescription>
          </div>
          {diagnosis && (
            <Button variant="ghost" size="sm" onClick={copyReport}>
              <Copy /> 复制文本
            </Button>
          )}
        </CardHeader>
        <CardContent className="min-h-[420px] max-h-[70vh] overflow-y-auto pt-0 lg:max-h-[calc(100vh-220px)]">
          {loading && (
            <div className="py-10 text-center">
              <Spinner text="AI 正在分析图片，请稍候…" />
            </div>
          )}

          {!loading && !diagnosis && (
            <div className="py-24 text-center text-ink-muted">
              <div className="text-[40px] opacity-70">📝</div>
              <p className="mt-3 text-[13.5px]">
                上传图片并点击「开始诊断」
                <br />
                报告会显示在这里
              </p>
            </div>
          )}

          {!loading && diagnosis && (
            <>
              {diagnosis.data ? (
                <DiagnoseResult data={diagnosis.data} onJump={jumpToGuide} />
              ) : diagnosis.error ? (
                <div className="rounded-xl border-l-[3px] border-danger bg-surface-soft p-4">
                  <h3 className="mb-2 font-semibold text-danger">诊断失败</h3>
                  <p className="text-[13.5px]">{diagnosis.error}</p>
                  <p className="mt-2 text-xs text-ink-muted">
                    请检查视觉模型是否支持图片输入、API 余额与跨域设置。
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-line bg-surface-soft p-4">
                  <h3 className="mb-2 font-semibold">⚠️ 输出解析失败</h3>
                  <p className="text-[13.5px]">模型没有返回标准 JSON，以下为原始内容：</p>
                  <div className="mt-2">
                    <Markdown>{diagnosis.raw}</Markdown>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
