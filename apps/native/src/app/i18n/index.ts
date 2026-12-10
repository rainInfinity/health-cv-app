/** 提供离线翻译注册、公共参数操作与 locale 感知格式化。 */

import { count, createI18n, formatter, params } from '@nanostores/i18n'
import type { Components, ComponentsJSON, ExtractTemplateParams, Messages, TranslationFunction, Translations, TranslationsJSON } from '@nanostores/i18n'

import { currentLocale } from './locale'
import type { AppLocale } from './resolveLocale'
import zhCNTranslations from './locales/zh-CN.json'

/** 产品固定简体中文，运行时不再将未启用的英文资源打进客户端包。 */
const translationCache: Record<AppLocale, Components> = {
  'zh-CN': zhCNTranslations,
  'en-US': zhCNTranslations,
}

/** JSON 资源值会扩宽为 string；显式保留界面实际使用的插值参数契约。 */
type FeatureMessageParameters = {
  bloodPressureResults: {
    qualityLabel: { score: string }
    estimateText: { value: string }
    estimateWithRangeText: { value: string; range: string }
  }
  fingertipResults: {
    qualityLabel: { score: string }
    diabetesRiskLowSummary: { level: string }
    diabetesRiskElevatedSummary: { level: string }
  }
  'pages/history': {
    emptyInterval: { metric: string }
    recentCountSummary: { recent: number; total: number }
    historyRecordsTotal: { total: number }
    historyRecordsEmptyTitle: { metric: string }
    pageStatus: { page: number; totalPages: number; start: number; end: number }
  }
  'pages/auth': {
    showPassword: { field: string }
    hidePassword: { field: string }
  }
  'pages/permissions': {
    detailTitle: { name: string }
    detailCurrentStatus: { status: string }
    notificationRuntimeRow: { status: string }
    notificationAppRow: { status: string }
    notificationChannelRow: { status: string }
  },
  'pages/about': {
    versionPill: { version: string }
    currentVersionValue: { version: string }
    copyEmailA11y: { email: string }
    legalEffectiveDate: { date: string }
    legalFooterContact: { email: string }
  },
  'pages/feedback': {
    historyCount: { count: number }
    loadMore: { count: number }
  },
  'pages/profile': {
    currentAccountHint: { username: string }
    guideBannerMissing: { missing: string }
    guideBannerA11y: { completed: number; total: number; missing: string }
    guideModalProgressDone: { completed: number; total: number }
    gateModalMissingCount: { count: number }
    completenessDone: { completed: number; total: number }
    completenessProgress: { completed: number; total: number }
    editTipGateReady: { action: string }
    editTipGateMissing: { action: string; completed: number; total: number; missing: string }
    editTipGuideMissing: { completed: number; total: number; missing: string }
    editTipProfileMissing: { completed: number; total: number; missing: string }
    requiredFieldsMissingError: { missing: string }
  },
  'acquisition/passive': {
    durationBelowMinimum: { seconds: string }
  }
}

type MessageParametersFor<ComponentName extends string> =
  ComponentName extends keyof FeatureMessageParameters
    ? FeatureMessageParameters[ComponentName]
    : Record<never, never>

/** 将资源形状映射为运行时插值函数类型。 */
type ParameterizedMessages<
  Body extends TranslationsJSON,
  Parameters extends Record<string, Record<string, number | string>> = Record<never, never>,
> = {
  [Key in keyof Body]: Key extends keyof Parameters
    ? TranslationFunction<[Parameters[Key]], string>
    : Body[Key] extends string
      ? Body[Key] extends `${string}{${string}}${string}`
        ? TranslationFunction<[ExtractTemplateParams<Body[Key]>], string>
        : Body[Key]
      : Body[Key] extends TranslationsJSON
        ? ParameterizedMessages<Body[Key]>
        : never
} & Translations
/** 递归包装 JSON 中的参数文案，使不同语言复用相同的插值规则。 */
function parameterizeMessages<
  Body extends TranslationsJSON,
  Parameters extends Record<string, Record<string, number | string>> = Record<never, never>,
>(
  messages: Body,
): ParameterizedMessages<Body, Parameters> {
  return Object.fromEntries(
    Object.entries(messages).map(([key, value]) => [
      key,
      typeof value === 'string'
        ? /\{[A-Za-z][A-Za-z0-9]*\}/.test(value)
          ? params(value)
          : value
        : parameterizeMessages(value),
    ]),
  ) as ParameterizedMessages<Body, Parameters>
}
const i18n = createI18n(currentLocale, {
  baseLocale: 'zh-CN',
  cache: translationCache,
  get: async (locale, componentNames) => {
    const translations: ComponentsJSON = {}
    for (const componentName of componentNames) {
      const componentTranslations = translationCache[locale][componentName]
      if (componentTranslations == null) {
        throw new Error(`未注册 ${locale} 的本地化文案：${componentName}`)
      }
      translations[componentName] = componentTranslations as TranslationsJSON
    }
    return translations
  },
})

/** 注册功能对应的中文基准文案；其他语言从同命名空间 JSON 资源读取。 */
export function defineFeatureMessages<
  const ComponentName extends keyof typeof zhCNTranslations,
>(
  componentName: ComponentName,
): Messages<
  ParameterizedMessages<
    (typeof zhCNTranslations)[ComponentName],
    MessageParametersFor<ComponentName>
  >
> {
  return i18n(
    componentName,
    parameterizeMessages<
      (typeof zhCNTranslations)[ComponentName],
      MessageParametersFor<ComponentName>
    >(zhCNTranslations[componentName]),
  )
}

/** 按当前 locale 格式化日期、数字和相对时间；单调时间不得传给 time。 */
export const format = formatter(currentLocale)

/** 支持带参数与数量规则的功能文案。 */
export { count, params }

/** 首发支持的界面语言。 */
export type { AppLocale }
