/** 原生首次提交前生成的配置快照；不包含设备标识或实测性能。 */
/** v1 固定白名单；分组始终存在，系统未提供的字段为 null。 */
export type ClientMetadata = {
  /** 快照结构版本，不是应用或模型版本。 */
  readonly schemaVersion: 1
  /** 生成快照的 UTC ISO 8601 时间，不代表采样时间。 */
  readonly collectedAt: string
  /** 系统提供的品牌、制造商和型号，不推断市场名称。 */
  readonly device: {
    /** Build.BRAND。 */
    readonly brand: string | null
    /** Build.MANUFACTURER。 */
    readonly manufacturer: string | null
    /** Build.MODEL。 */
    readonly model: string | null
  }
  /** 当前 Android 系统版本。 */
  readonly os: {
    /** 固定目标平台。 */
    readonly name: 'android'
    /** 系统发布版本。 */
    readonly version: string | null
    /** Android API 整数版本。 */
    readonly apiLevel: number | null
  }
  /** 实际安装包信息，不能区分同一 APK 下的 JS 热更新。 */
  readonly app: {
    /** PackageManager 返回的 versionName。 */
    readonly version: string | null
    /** 实际构建号的十进制字符串，避免跨桥整数精度损失。 */
    readonly buildNumber: string | null
  }
  /** 主屏自然方向显示模式与逻辑密度，不是 Activity 窗口或物理 DPI。 */
  readonly screen: {
    /** 当前显示模式的正整数像素宽。 */
    readonly widthPx: number | null
    /** 当前显示模式的正整数像素高。 */
    readonly heightPx: number | null
    /** 主屏显示上下文的正数逻辑密度缩放。 */
    readonly density: number | null
    /** 同一主屏配置的正整数逻辑密度 DPI。 */
    readonly densityDpi: number | null
  }
  /** 系统可读取的配置能力，不表示商品容量、物理核心数或跑分。 */
  readonly hardware: {
    /** 内核可访问总内存，正整数字节数，不读取剩余内存。 */
    readonly totalMemoryBytes: number | null
    /** 当前进程可用的正整数处理器数。 */
    readonly availableProcessorCount: number | null
    /** 系统支持的 ABI，保留优先顺序；无有效项时为 null。 */
    readonly supportedAbis: readonly string[] | null
    /** API 31 起系统提供的 SoC 制造商。 */
    readonly socManufacturer: string | null
    /** API 31 起系统提供的 SoC 型号。 */
    readonly socModel: string | null
  }
}
