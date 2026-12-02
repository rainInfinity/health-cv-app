/** 判定健康资料五项基本体征完善度与缺失清单；病史不阻塞检测准入。 */

/** 检测前必须完善的基本体征字段键。 */
export type RequiredHealthFieldKey = 'name' | 'gender' | 'birthDate' | 'heightCm' | 'weightKg'

/** 单个必填基本体征字段的评估状态。 */
export interface RequiredHealthFieldStatus {
  /** 字段键名。 */
  key: RequiredHealthFieldKey
  /** 是否已有效填写。 */
  filled: boolean
}

/** 健康资料完善度评估结果。 */
export interface HealthProfileCompleteness {
  /** 五项基本体征是否全部已有效填写。 */
  isComplete: boolean
  /** 已填写的必填项数量（0–5）。 */
  completedCount: number
  /** 必填项总数（固定为 5）。 */
  totalCount: number
  /** 按固定顺序排列的五项字段评估明细。 */
  items: RequiredHealthFieldStatus[]
  /** 尚未填写的字段明细列表。 */
  missingItems: RequiredHealthFieldStatus[]
  /** 尚未填写的字段键列表。 */
  missingKeys: RequiredHealthFieldKey[]
}

/** 兼容服务端 MyProfile 与编辑页草稿的最小字段投影。 */
export interface HealthProfileCompletenessInput {
  /** 姓名或称呼。 */
  name?: string | null
  /** 性别：0 未知、1 男、2 女。 */
  gender?: number | null
  /** 出生日期 YYYY-MM-DD。 */
  birthDate?: string | null
  /** 身高（cm），字符串或数值。 */
  heightCm?: string | number | null
  /** 体重（kg），字符串或数值。 */
  weightKg?: string | number | null
}

/** 五项必填基本体征的固定顺序。 */
export const REQUIRED_HEALTH_FIELD_KEYS: readonly RequiredHealthFieldKey[] = [
  'name',
  'gender',
  'birthDate',
  'heightCm',
  'weightKg',
] as const

/** 判断单个必填基本体征字段是否已有效填写。 */
function isRequiredFieldFilled(
  profile: HealthProfileCompletenessInput | null | undefined,
  key: RequiredHealthFieldKey,
): boolean {
  if (!profile) return false
  if (key === 'name') {
    return typeof profile.name === 'string' && profile.name.trim().length > 0
  }
  if (key === 'gender') {
    const value = Number(profile.gender)
    return value === 1 || value === 2
  }
  if (key === 'birthDate') {
    return typeof profile.birthDate === 'string' && profile.birthDate.trim().length > 0
  }
  const raw = profile[key]
  if (raw === null || raw === undefined) return false
  if (typeof raw === 'string' && raw.trim().length === 0) return false
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0
}

/** 计算健康资料基本体征（5 项）完善度与缺失清单；病史不参与判定。 */
export function evaluateHealthProfileCompleteness(
  profile: HealthProfileCompletenessInput | null | undefined,
): HealthProfileCompleteness {
  const items: RequiredHealthFieldStatus[] = REQUIRED_HEALTH_FIELD_KEYS.map((key) => ({
    key,
    filled: isRequiredFieldFilled(profile, key),
  }))
  const missingItems = items.filter((item) => !item.filled)
  const completedCount = items.length - missingItems.length
  return {
    isComplete: missingItems.length === 0,
    completedCount,
    totalCount: items.length,
    items,
    missingItems,
    missingKeys: missingItems.map((item) => item.key),
  }
}
