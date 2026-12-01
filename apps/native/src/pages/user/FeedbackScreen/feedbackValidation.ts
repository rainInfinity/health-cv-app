/** 提供意见反馈表单校验、北京时间格式化、分页去重合并与安全错误映射。 */

import type { Req, Rsp } from '@health-cv-app/cloud-client'

import { parseSubmittedAt } from '../../../shared/dateTime'

/** 反馈正文允许的最大字符数，与交互设计一致。 */
export const MAX_FEEDBACK_LENGTH = 500

/** 联系方式允许的最大字符数，遵循服务端接口上限。 */
export const MAX_CONTACT_LENGTH = 200

/** 默认选中的反馈类型：功能建议。 */
export const DEFAULT_FEEDBACK_CATEGORY: Req.Feedbacks.FeedbackCategory = 'suggestion'

/** 界面展示顺序的三选一反馈类型。 */
export const FEEDBACK_CATEGORIES: readonly Req.Feedbacks.FeedbackCategory[] = [
  'suggestion',
  'problem',
  'other',
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000

/** 意见反馈表单原始输入。 */
export interface FeedbackFormInput {
  /** 当前选中的反馈类型。 */
  category: Req.Feedbacks.FeedbackCategory
  /** 选填联系邮箱原文本。 */
  contact: string
  /** 必填反馈正文原文本。 */
  content: string
}

/** 通过本地校验后可直接提交的规范化反馈载荷（不含版本号）。 */
export interface ValidatedFeedbackPayload {
  /** 合法反馈类型枚举。 */
  category: Req.Feedbacks.FeedbackCategory
  /** 去除首尾空白后的非空反馈正文，长度 1–500。 */
  content: string
  /** 去除首尾空白后的联系邮箱；未填写时为 null。 */
  contact: string | null
}

/** 反馈表单校验结果。 */
export type FeedbackValidationResult =
  | { valid: true; payload: ValidatedFeedbackPayload }
  | { valid: false; field: 'contact' | 'content' }

/** 反馈提交错误分类键，仅映射安全中文提示，不透传原始异常或用户输入。 */
export type FeedbackSubmitErrorKey =
  | 'invalidInput'
  | 'rateLimited'
  | 'network'
  | 'unauthenticated'
  | 'generic'

/** 校验并归一反馈分类，非法值回退默认分类。 */
export function normalizeFeedbackCategory(value: unknown): Req.Feedbacks.FeedbackCategory {
  if (value === 'suggestion' || value === 'problem' || value === 'other') {
    return value
  }
  return DEFAULT_FEEDBACK_CATEGORY
}

/** 校验选填联系邮箱格式；空白视为合法，非空时须符合邮箱格式且不超过 200 字。 */
export function isValidFeedbackEmail(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed.length === 0) return true
  return trimmed.length <= MAX_CONTACT_LENGTH && EMAIL_PATTERN.test(trimmed)
}

/** 校验反馈表单并输出规范化提交载荷；优先拦截非法邮箱，其次拦截空白或超长正文。 */
export function validateFeedbackForm(input: FeedbackFormInput): FeedbackValidationResult {
  if (!isValidFeedbackEmail(input.contact)) {
    return { valid: false, field: 'contact' }
  }
  const trimmedContent = input.content.trim()
  if (trimmedContent.length === 0 || trimmedContent.length > MAX_FEEDBACK_LENGTH) {
    return { valid: false, field: 'content' }
  }
  const trimmedContact = input.contact.trim()
  return {
    valid: true,
    payload: {
      category: normalizeFeedbackCategory(input.category),
      content: trimmedContent,
      contact: trimmedContact.length > 0 ? trimmedContact : null,
    },
  }
}

/** 将服务端无时区后缀的北京时间原字符串格式化为 YYYY-MM-DD HH:mm，不依赖设备时区。 */
export function formatFeedbackTimestamp(raw: string): string {
  const millis = parseSubmittedAt(raw)
  if (Number.isNaN(millis)) {
    return raw.length >= 16 ? raw.slice(0, 16) : raw
  }
  const date = new Date(millis + BEIJING_OFFSET_MS)
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  const hours = String(date.getUTCHours()).padStart(2, '0')
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}`
}

/** 将下一页历史反馈按 feedbackId 去重后追加到已有列表末尾。 */
export function mergeFeedbackPages(
  existing: readonly Rsp.Feedbacks.FeedbackDetail[],
  incoming: readonly Rsp.Feedbacks.FeedbackDetail[],
): Rsp.Feedbacks.FeedbackDetail[] {
  if (incoming.length === 0) return existing.slice()
  const seen = new Set(existing.map((item) => item.feedbackId))
  const merged = existing.slice()
  for (const item of incoming) {
    if (!seen.has(item.feedbackId)) {
      seen.add(item.feedbackId)
      merged.push(item)
    }
  }
  return merged
}

/** 将新提交的反馈记录置顶插入列表，并按 feedbackId 去重。 */
export function prependCreatedFeedback(
  existing: readonly Rsp.Feedbacks.FeedbackDetail[],
  created: Rsp.Feedbacks.FeedbackDetail,
): Rsp.Feedbacks.FeedbackDetail[] {
  return [created, ...existing.filter((item) => item.feedbackId !== created.feedbackId)]
}

/** 将反馈提交异常映射为安全中文错误键，不暴露正文、联系方式或后端内部细节。 */
export function mapFeedbackSubmitError(error: unknown): FeedbackSubmitErrorKey {
  if (error != null && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code
    if (
      code === 'unauthenticated'
      || code === 'session-expired'
      || code === 'session-changed'
      || code === 'INVALID_TOKEN'
    ) {
      return 'unauthenticated'
    }
  }
  if (error != null && typeof error === 'object' && 'kind' in error) {
    const candidate = error as { kind?: unknown; status?: unknown; code?: unknown }
    if (candidate.kind === 'network' || candidate.kind === 'timeout') {
      return 'network'
    }
    if (candidate.status === 401 || candidate.code === 'INVALID_TOKEN') {
      return 'unauthenticated'
    }
    if (candidate.status === 422 || candidate.code === 'INVALID_INPUT') {
      return 'invalidInput'
    }
    if (candidate.status === 429 || candidate.code === 'RATE_LIMITED') {
      return 'rateLimited'
    }
  }
  return 'generic'
}
