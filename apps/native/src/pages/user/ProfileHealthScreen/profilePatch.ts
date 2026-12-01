/** 健康资料草稿初始化、数值归一化与差量 ProfilePatchRequest 构造。 */

import type { Req, Rsp } from '@health-cv-app/cloud-client'

/** 病史三态选项：明确否、明确是、不清楚（对应删除键）。 */
export type HistoryAnswer = 'false' | 'true' | 'unknown'

/** 健康资料编辑页的本地草稿模型。 */
export interface ProfileHealthDraft {
  /** 姓名或称呼输入文本。 */
  name: string
  /** 性别：0 未知、1 男、2 女。 */
  gender: 0 | 1 | 2
  /** 出生日期 YYYY-MM-DD；未填写为 null。 */
  birthDate: string | null
  /** 身高字符串（cm）；未填写为 null。 */
  heightCm: string | null
  /** 体重字符串（kg）；未填写为 null。 */
  weightKg: string | null
  /** 高血压病史三态回答。 */
  isHypertensive: HistoryAnswer
  /** 糖尿病病史三态回答。 */
  isDiabetic: HistoryAnswer
  /** 其他病史多行文字（最多 200 字）。 */
  medicalHistory: string
}

/** 其他病史最大字符数。 */
export const MAX_MEDICAL_HISTORY_LENGTH = 200

/** 姓名最大字符数。 */
export const MAX_PROFILE_NAME_LENGTH = 50

/** 将服务端结构化病史键映射为三态回答；键缺席或 historyJson 为空一律视为「不清楚」。 */
export function toHistoryAnswer(value: boolean | undefined): HistoryAnswer {
  if (value === true) return 'true'
  if (value === false) return 'false'
  return 'unknown'
}

/** 将三态回答映射为 PATCH 载荷值：不清楚发送 null 删除该键。 */
function fromHistoryAnswer(answer: HistoryAnswer): boolean | null {
  if (answer === 'true') return true
  if (answer === 'false') return false
  return null
}

/** 归一化文本字段：首尾去空白后为空则视为 null。 */
function normalizeNullableText(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

/** 按十进制数值归一化身高／体重，避免 "170.00" 与 "170.0" 误判为已修改。 */
function normalizeDecimalComparable(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  if (trimmed.length === 0) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? String(parsed) : trimmed
}

/** 从服务端 MyProfile 建立独立表单草稿；缺席病史键默认选中「不清楚」。 */
export function createProfileHealthDraft(profile?: Rsp.Users.MyProfile): ProfileHealthDraft {
  return {
    name: profile?.name ?? '',
    gender: profile?.gender === 1 || profile?.gender === 2 ? profile.gender : 0,
    birthDate: normalizeNullableText(profile?.birthDate),
    heightCm: normalizeNullableText(profile?.heightCm),
    weightKg: normalizeNullableText(profile?.weightKg),
    isHypertensive: toHistoryAnswer(profile?.historyJson?.isHypertensive),
    isDiabetic: toHistoryAnswer(profile?.historyJson?.isDiabetic),
    medicalHistory: profile?.medicalHistory ?? '',
  }
}

/** 对比草稿与服务端初始资料，仅输出发生变化的字段与结构化病史键。 */
export function createProfilePatch(
  draft: ProfileHealthDraft,
  initial?: Rsp.Users.MyProfile,
): Req.Users.ProfilePatchRequest {
  const patch: Req.Users.ProfilePatchRequest = {}

  const nextName = normalizeNullableText(draft.name)
  if (nextName !== normalizeNullableText(initial?.name)) {
    patch.name = nextName
  }

  const initialGender: 0 | 1 | 2 = initial?.gender === 1 || initial?.gender === 2 ? initial.gender : 0
  if (draft.gender !== initialGender) {
    patch.gender = draft.gender
  }

  const nextBirthDate = normalizeNullableText(draft.birthDate)
  if (nextBirthDate !== normalizeNullableText(initial?.birthDate)) {
    patch.birthDate = nextBirthDate
  }

  const nextHeightComparable = normalizeDecimalComparable(draft.heightCm)
  if (nextHeightComparable !== normalizeDecimalComparable(initial?.heightCm)) {
    patch.heightCm = normalizeNullableText(draft.heightCm)
  }

  const nextWeightComparable = normalizeDecimalComparable(draft.weightKg)
  if (nextWeightComparable !== normalizeDecimalComparable(initial?.weightKg)) {
    patch.weightKg = normalizeNullableText(draft.weightKg)
  }

  const nextMedicalHistory = normalizeNullableText(draft.medicalHistory)
  if (nextMedicalHistory !== normalizeNullableText(initial?.medicalHistory)) {
    patch.medicalHistory = nextMedicalHistory
  }

  const history: Req.Users.StructuredHistoryPatch = {}
  const nextHypertensive = fromHistoryAnswer(draft.isHypertensive)
  const initialHypertensive = initial?.historyJson?.isHypertensive ?? null
  if (nextHypertensive !== initialHypertensive) {
    history.isHypertensive = nextHypertensive
  }

  const nextDiabetic = fromHistoryAnswer(draft.isDiabetic)
  const initialDiabetic = initial?.historyJson?.isDiabetic ?? null
  if (nextDiabetic !== initialDiabetic) {
    history.isDiabetic = nextDiabetic
  }

  if (Object.keys(history).length > 0) {
    patch.historyJson = history
  }

  return patch
}

/** 判断差量补丁是否包含至少一项待提交字段。 */
export function hasProfilePatchChanges(patch: Req.Users.ProfilePatchRequest): boolean {
  return Object.keys(patch).length > 0
}

/** 将身高或体重拆分为整数与十分位，供双列滚轮定位初值。 */
export function splitDecimalForWheel(
  value: string | null,
  min: number,
  max: number,
  fallbackWhole: number,
): { whole: string; decimal: string } {
  const trimmed = (value ?? '').trim()
  const parsed = Number(trimmed)
  if (trimmed.length === 0 || !Number.isFinite(parsed)) {
    return { whole: String(fallbackWhole), decimal: '0' }
  }
  const tenths = Math.round(parsed * 10)
  const clampedWhole = Math.max(min, Math.min(max, Math.floor(tenths / 10)))
  const decimal = Math.max(0, Math.min(9, tenths % 10))
  return { whole: String(clampedWhole), decimal: String(decimal) }
}
