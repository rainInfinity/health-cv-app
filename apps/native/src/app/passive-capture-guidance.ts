/** 按设备品牌与电池优化状态生成精简的无扰后台运行引导文案。 */

/** 支持细分后台运行路径指引的 Android 品牌分组。 */
export type PassiveGuidanceBrand =
  | 'honor'
  | 'huawei'
  | 'xiaomi'
  | 'oppo'
  | 'vivo'
  | 'samsung'
  | 'generic'

/** 用于识别设备品牌的系统常量输入。 */
export interface PassiveDeviceBrandInfo {
  /** 系统品牌名，如 Platform.constants.Brand。 */
  brand?: string | null
  /** 系统制造商名，如 Platform.constants.Manufacturer。 */
  manufacturer?: string | null
}

/** 构造精简后台运行说明所需的本地化文案切片。 */
export interface PassiveGuidanceMessages {
  /** 尚未忽略系统电池优化时的首句提示。 */
  guidanceLeadRequest: string
  /** 已忽略系统电池优化时的首句提示。 */
  guidanceLeadIgnored: string
  /** 无法读取电池优化状态时的首句提示。 */
  guidanceLeadUnknown: string
  /** 荣耀设备的后台活动指引。 */
  guidanceBrandHonor: string
  /** 华为设备的后台活动指引。 */
  guidanceBrandHuawei: string
  /** 小米／红米设备的后台省电指引。 */
  guidanceBrandXiaomi: string
  /** OPPO／一加／真我设备的后台耗电指引。 */
  guidanceBrandOppo: string
  /** vivo／iQOO 设备的后台耗电指引。 */
  guidanceBrandVivo: string
  /** 三星设备的电池不受限制指引。 */
  guidanceBrandSamsung: string
  /** 未命中主流品牌时的通用 Android 电池设置指引。 */
  guidanceBrandGeneric: string
}

/** 按品牌优先级匹配分组，荣耀早于华为以兼容早期制造商字段为 HUAWEI 的荣耀机型。 */
export function resolvePassiveGuidanceBrand(
  device?: PassiveDeviceBrandInfo | null,
): PassiveGuidanceBrand {
  const brand = typeof device?.brand === 'string' ? device.brand.trim().toLowerCase() : ''
  const manufacturer = typeof device?.manufacturer === 'string'
    ? device.manufacturer.trim().toLowerCase()
    : ''
  const combined = `${brand} ${manufacturer}`.trim()
  if (combined.length === 0) return 'generic'

  if (combined.includes('honor')) return 'honor'
  if (combined.includes('huawei')) return 'huawei'
  if (combined.includes('xiaomi') || combined.includes('redmi') || combined.includes('poco')) {
    return 'xiaomi'
  }
  if (combined.includes('oppo') || combined.includes('oneplus') || combined.includes('realme')) {
    return 'oppo'
  }
  if (combined.includes('vivo') || combined.includes('iqoo')) return 'vivo'
  if (combined.includes('samsung')) return 'samsung'
  return 'generic'
}

/** 根据忽略电池优化状态与品牌分组组合 2 句精简后台引导文案。 */
export function buildPassiveGuidanceMessage(
  messages: PassiveGuidanceMessages,
  options: {
    /** 当前是否已忽略电池优化；读取失败或非 Android 传入 null。 */
    ignoringBatteryOptimizations: boolean | null
    /** 当前设备品牌信息；缺省时回退通用指引。 */
    device?: PassiveDeviceBrandInfo | null
  },
): string {
  const lead = options.ignoringBatteryOptimizations === true
    ? messages.guidanceLeadIgnored
    : options.ignoringBatteryOptimizations === false
      ? messages.guidanceLeadRequest
      : messages.guidanceLeadUnknown

  const brand = resolvePassiveGuidanceBrand(options.device)
  const brandHint = selectBrandGuidance(messages, brand)
  return `${lead}\n${brandHint}`
}

/** 选择对应品牌分组的单句后台设置指引。 */
function selectBrandGuidance(
  messages: PassiveGuidanceMessages,
  brand: PassiveGuidanceBrand,
): string {
  switch (brand) {
    case 'honor':
      return messages.guidanceBrandHonor
    case 'huawei':
      return messages.guidanceBrandHuawei
    case 'xiaomi':
      return messages.guidanceBrandXiaomi
    case 'oppo':
      return messages.guidanceBrandOppo
    case 'vivo':
      return messages.guidanceBrandVivo
    case 'samsung':
      return messages.guidanceBrandSamsung
    case 'generic':
      return messages.guidanceBrandGeneric
  }
}

/** 按系统版本与当前白名单状态决定是否在启用前先申请忽略电池优化，失败或拒绝不阻断后续流程。 */
export async function requestBatteryOptimizationBeforeEnable(options: {
  /** 是否为 Android 6 及以上设备。 */
  supportsBatteryOptimizationRequest: boolean
  /** 查询当前忽略电池优化状态；返回 false 时触发一次申请。 */
  isIgnoringBatteryOptimizations(): boolean | null
  /** 拉起系统忽略电池优化授权弹窗。 */
  requestIgnoreBatteryOptimizations(): Promise<boolean>
}): Promise<void> {
  if (!options.supportsBatteryOptimizationRequest) return
  let ignoring: boolean | null
  try {
    ignoring = options.isIgnoringBatteryOptimizations()
  } catch {
    return
  }
  if (ignoring !== false) return
  try {
    await options.requestIgnoreBatteryOptimizations()
  } catch {
    // 电池优化申请拒绝、不可解析或异常均不阻断后续相机、通知授权与服务启动。
  }
}
