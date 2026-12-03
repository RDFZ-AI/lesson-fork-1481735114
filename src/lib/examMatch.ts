import { z } from 'zod'
import { callAI } from '@/lib/ai'
import { parseAIJSON } from '@/lib/schemas'
import type { ExamQuestion } from '@/data/examQuestions'

const matchSchema = z.object({ ids: z.array(z.string()) })

/** 专题 → 匹配题 id 的缓存（本次页面会话内有效） */
const cache = new Map<string, string[]>()

function filterByIds(pool: ExamQuestion[], ids: string[]): ExamQuestion[] {
  const set = new Set(ids)
  return pool.filter((q) => set.has(q.id))
}

/**
 * 用大模型从题库中挑出与学习专题直接相关的真题。
 * 返回匹配到的题目；若专题为空或调用失败返回 null（调用方回退全库随机）。
 */
export async function matchExamQuestions(
  topic: string,
  pool: ExamQuestion[]
): Promise<ExamQuestion[] | null> {
  const key = topic.trim()
  if (!key || pool.length === 0) return null

  const cached = cache.get(key)
  if (cached) return filterByIds(pool, cached)

  // 题干截取 42 字参与匹配，控制 token 用量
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

  const raw = await callAI(messages, 'text', 0.2)
  const parsed = parseAIJSON(raw, matchSchema)
  if (!parsed.ok) return null

  const ids = parsed.data.ids.filter((id) => typeof id === 'string')
  cache.set(key, ids)
  return filterByIds(pool, ids)
}
