/** 注册个人资料展示、账号安全与健康资料编辑页使用的中文文案。 */

import { defineFeatureMessages } from '@/app/i18n'
import type { RequiredHealthFieldKey } from '@/app/profile/healthProfileCompleteness'

/** 个人资料三页共用的本地化文案。 */
export const profileMessages = defineFeatureMessages('pages/profile')

/** 个人资料文案快照类型。 */
export type ProfileMessagesSnapshot = ReturnType<typeof profileMessages.get>

/** 将五项必填基本体征字段键映射为对应的本地化字段名。 */
export function getRequiredHealthFieldLabel(
  key: RequiredHealthFieldKey,
  messages: Pick<
    ProfileMessagesSnapshot,
    'nameLabel' | 'genderLabel' | 'birthDateLabel' | 'heightLabel' | 'weightLabel'
  >,
): string {
  switch (key) {
    case 'name':
      return messages.nameLabel
    case 'gender':
      return messages.genderLabel
    case 'birthDate':
      return messages.birthDateLabel
    case 'heightCm':
      return messages.heightLabel
    case 'weightKg':
      return messages.weightLabel
  }
}

/** 按中文顿号拼接缺失必填项名称，供引导条、弹窗与校验提示复用。 */
export function formatMissingHealthFields(
  keys: readonly RequiredHealthFieldKey[],
  messages: Pick<
    ProfileMessagesSnapshot,
    'nameLabel' | 'genderLabel' | 'birthDateLabel' | 'heightLabel' | 'weightLabel'
  >,
): string {
  return keys.map((key) => getRequiredHealthFieldLabel(key, messages)).join('、')
}
