import { z } from 'zod'
import { callAI } from '@/lib/ai'
import { parseAIJSON } from '@/lib/schemas'
import type { ExamQuestion } from '@/data/examQuestions'

const matchSchema = z.object({ ids: z.array(z.string()) })

function filterByIds(pool: ExamQuestion[], ids: string[]): ExamQuestion[] {
  const set = new Set(ids)
  return pool.filter((q) => set.has(q.id))
}

/** 专题匹配使用当前请求的宿主模型；失败由原界面回退全库随机。 */
export async function matchExamQuestions(
  topic: string,
  pool: ExamQuestion[]
): Promise<ExamQuestion[] | null> {
  const key = topic.trim()
  if (!key || pool.length === 0) return null
  const list = pool
    .map((q) => `${q.id}|${q.stem.replace(/\s+/g, ' ').slice(0, 42)}`)
    .join('\n')
  const messages = [
    {
      role: 'system' as const,
      content:
        '你是一名化学老师。用户给出一个化学学习专题，题库列表每行格式为「id|题干截取」。' +
        '请挑选出所有考查内容与该专题直接相关的题目 id（题干中被截断的部分按其可见内容判断，宁可少选不要错选）。' +
        '若没有任何相关题目，返回空数组。只输出 JSON，格式：{"ids": ["...", "..."]}',
    },
    { role: 'user' as const, content: `专题：${key}\n\n题库列表：\n${list}` },
  ]
  const raw = await callAI(messages, 'text', 0.2, false)
  const parsed = parseAIJSON(raw, matchSchema)
  if (!parsed.ok) return null
  return filterByIds(pool, parsed.data.ids.filter((id) => typeof id === 'string'))
}
