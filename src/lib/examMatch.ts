import { z } from 'zod'
import { callAI } from '@/lib/ai'
import { identityEpoch } from '@/lib/identity'
import { parseAIJSON } from '@/lib/schemas'
import type { ExamQuestion } from '@/data/examQuestions'

const matchSchema = z.object({ ids: z.array(z.string()) })
const cache = new Map<string, string[]>()
let cacheEpoch = identityEpoch()

function filterByIds(pool: ExamQuestion[], ids: string[]): ExamQuestion[] {
  const set = new Set(ids)
  return pool.filter((q) => set.has(q.id))
}

export async function matchExamQuestions(
  topic: string,
  pool: ExamQuestion[]
): Promise<ExamQuestion[] | null> {
  const key = topic.trim()
  if (!key || pool.length === 0) return null
  const epoch = identityEpoch()
  if (cacheEpoch !== epoch) {
    cache.clear()
    cacheEpoch = epoch
  }
  const cached = cache.get(key)
  if (cached) return filterByIds(pool, cached)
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
  // This is a debounced effect, not a login action. Anonymous practice remains available.
  const raw = await callAI(messages, 'text', 0.2, false)
  if (epoch !== identityEpoch()) return null
  const parsed = parseAIJSON(raw, matchSchema)
  if (!parsed.ok) return null
  const ids = parsed.data.ids.filter((id) => typeof id === 'string')
  cache.set(key, ids)
  return filterByIds(pool, ids)
}
