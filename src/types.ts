import type { z } from 'zod'
import type { diagnosisSchema, guide1Schema, guide2Schema, summarySchema } from '@/lib/schemas'

/* ---------- 图片诊断报告 ---------- */
export type DiagnosisReport = z.infer<typeof diagnosisSchema>
export type Guide1Data = z.infer<typeof guide1Schema>
export type Guide2Data = z.infer<typeof guide2Schema>
export type SummaryData = z.infer<typeof summarySchema>

/* ---------- 界面状态 ---------- */
export interface CurrentImage {
  dataUrl: string
  name: string
}

/** 引导学习对话的一条消息（结构化，便于持久化与重放） */
export type GuideEntry =
  | { type: 'setup'; topic: string; grade: string; learned: string; extra: string }
  | { type: 'guide1'; data: Guide1Data; raw: string }
  | { type: 'aiRaw'; text: string }
  | { type: 'answer'; text: string }
  | { type: 'guide2'; data: Guide2Data; raw: string }
  | { type: 'followupQ'; text: string }
  | { type: 'followupA'; text: string }
  | { type: 'summary'; data: SummaryData }
  | { type: 'error'; message: string }

/* ---------- 历史记录 ---------- */
export interface DiagnoseHistoryPayload {
  imageDataUrl: string
  imageName: string
  focus: string
  answer: string
  report: DiagnosisReport | null
  raw: string
}

export interface GuideHistoryPayload {
  topic: string
  grade: string
  entries: GuideEntry[]
}
