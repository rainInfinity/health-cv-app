/** 统一检查、原生包过期解析、显式下载与安全重载；SDK 适配层不拥有业务状态。 */

import type { UpdateActivityGate } from './activity'

/** 热更新元数据，不与原生安装版本混淆。 */
export interface HotUpdateInfo {
  /** 区分热更新分支的判别字段。 */
  kind: 'hot'
  /** 服务端目标热更新标识。 */
  hash: string
  /** 发布者给出的热更新名称。 */
  name: string
  /** 发布说明正文。 */
  description: string
}

/** 原生安装包过期引导元数据，版本与说明来自官网同源清单或静默降级为空。 */
export interface NativeUpdateInfo {
  /** 区分原生安装包更新分支的判别字段。 */
  kind: 'native'
  /** 经协议校验的官网下载地址，仅允许 http: 或 https:。 */
  downloadUrl: string
  /** 官网 latest.json 返回的最新原生版本号；清单不可达时为 null。 */
  version: string | null
  /** 官网 latest.json 拼接后的更新说明；清单不可达或为空时为空字符串。 */
  description: string
}

/** 统一强制更新弹窗处理的更新目标联合类型。 */
export type AppUpdateInfo = HotUpdateInfo | NativeUpdateInfo

/** Pushy 检查结果中与客户端决策相关的最小字段子集。 */
export interface PushyCheckResultLike {
  /** 当前原生安装包是否已被标记为过期。 */
  expired?: boolean
  /** 原生包过期时服务端下发的外部下载页地址。 */
  downloadUrl?: string
  /** 当前原生基准是否存在可用热更新。 */
  update?: boolean
  /** 目标热更新唯一哈希。 */
  hash?: string
  /** 热更新展示名称。 */
  name?: string
  /** 热更新发布说明。 */
  description?: string
}

/** 读取官网同源版本清单的可选注入参数。 */
export interface NativeManifestFetchOptions {
  /** 自定义网络请求实现，便于单测替换。 */
  fetchImpl?: typeof fetch
  /** 单次请求超时时间（毫秒），默认 3000 毫秒。 */
  timeoutMs?: number
}

/** 可呈现的真实更新状态。 */
export interface AppUpdateState {
  /** 无更新及静默检查不会弹出界面。 */
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'reloading' | 'error'
  /** 已发现的更新（热更新或原生安装包）；没有可用更新时为空。 */
  update: AppUpdateInfo | null
  /** SDK 实际收到的字节数。 */
  received: number
  /** 未知总量为空，不伪造百分比。 */
  total: number | null
  /** 面向用户的安全错误说明，不回显 SDK 异常。 */
  error: string | null
  /** 真实 JS／原生活动对应的用户可读原因。 */
  busyReason: string | null
  /** 存在可用更新时固定保持呈现，不可由用户收起。 */
  presented: boolean
}

/** 最小 SDK 与系统能力操作接口，仅由适配层持有 Pushy 与 RN 原生桥接。 */
export interface UpdateDriver {
  /** 检查当前安装包是否过期或存在兼容热更新。 */
  check(): Promise<AppUpdateInfo | null>
  /** 等待热更新下载、补丁与校验均完成，失败返回 false 或抛出异常。 */
  download(): Promise<boolean>
  /** 立即切换热更新会再次调用 beforeReload，失败必须抛出异常。 */
  apply(): Promise<void>
  /** 使用系统浏览器打开官网下载地址，失败必须抛出异常。 */
  openDownload(url: string): Promise<void>
  /** 退出当前应用界面。 */
  exitApp(): void
}

/** 原生进程级准入与一次性交接操作，不依赖健康后端。 */
export interface UpdateReloadControl {
  /** 真实资源未释放时给出稳定忙碌原因。 */
  getSnapshot(): { busyReason: string | null; reloading: boolean }
  /** 订阅真实原生资源变化。 */
  subscribe(listener: (snapshot: { busyReason: string | null; reloading: boolean }) => void): () => void
  /** 原子冻结新采集并安全关闭原已启用的等待服务。 */
  prepareReload(): Promise<string>
  /** 旧环境重载失败时撤销并恢复此前等待意图。 */
  cancelReload(token: string): Promise<void>
  /** 新根前台就绪后一次性交接；普通启动无副作用。 */
  completeHandoff(): Promise<void>
}

/** 原生清理旧 JS 监听后，失败仍可回到原页面的真实状态订阅。 */
export interface UpdateSubscriptions {
  /** 成功取得准入后解除旧环境监听。 */
  suspend(): void
  /** 失败后重新订阅并刷新真实快照，不重新开启服务。 */
  resume(): void
}

const DEFAULT_MANIFEST_TIMEOUT_MS = 3000

/** 仅允许 http: 与 https: 协议的外部下载地址，拒绝自定义协议或非法字符串。 */
export function isAllowedDownloadUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** 由 Pushy 下发的官网 downloadUrl 推导同源最新原生版本清单地址。 */
export function deriveLatestManifestUrl(downloadUrl: string): string | null {
  if (!isAllowedDownloadUrl(downloadUrl)) return null
  try {
    return new URL('/releases/android/latest.json', downloadUrl.trim()).toString()
  } catch {
    return null
  }
}

/** 解析同源 latest.json 中的原生版本号与更新说明；字段不合法时返回 null。 */
export function parseLatestReleaseManifest(payload: unknown): { version: string; description: string } | null {
  if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) return null
  const record = payload as Record<string, unknown>
  if (typeof record.version !== 'string') return null
  const version = record.version.trim()
  if (version.length === 0) return null
  if (record.notes !== undefined && !Array.isArray(record.notes)) return null
  const lines: string[] = []
  if (Array.isArray(record.notes)) {
    for (const item of record.notes) {
      if (typeof item !== 'string') return null
      const trimmed = item.trim()
      if (trimmed.length > 0) lines.push(trimmed)
    }
  }
  return { version, description: lines.join('\n') }
}

/** 以只读无缓存和超时上限拉取同源 latest.json；任意异常均静默回退为空。 */
export async function fetchNativeReleaseManifest(
  downloadUrl: string,
  options: NativeManifestFetchOptions = {},
): Promise<{ version: string; description: string } | null> {
  const manifestUrl = deriveLatestManifestUrl(downloadUrl)
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  if (manifestUrl == null || typeof fetchImpl !== 'function') return null

  const timeoutMs = options.timeoutMs ?? DEFAULT_MANIFEST_TIMEOUT_MS
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller != null ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const response = await fetchImpl(manifestUrl, {
      cache: 'no-store',
      signal: controller?.signal,
    })
    if (!response.ok) return null
    const payload: unknown = await response.json()
    return parseLatestReleaseManifest(payload)
  } catch {
    return null
  } finally {
    if (timer != null) clearTimeout(timer)
  }
}

/** 按原生包过期优先于热更新的规则解析单次 Pushy 检查结果。 */
export async function resolvePushyCheckResult(
  result: PushyCheckResultLike | undefined,
  options: NativeManifestFetchOptions = {},
): Promise<AppUpdateInfo | null> {
  if (result?.expired === true) {
    if (!isAllowedDownloadUrl(result.downloadUrl)) return null
    const downloadUrl = result.downloadUrl.trim()
    const manifest = await fetchNativeReleaseManifest(downloadUrl, options)
    return {
      kind: 'native',
      downloadUrl,
      version: manifest?.version ?? null,
      description: manifest?.description ?? '',
    }
  }
  if (result?.update && typeof result.hash === 'string' && result.hash.length > 0) {
    return {
      kind: 'hot',
      hash: result.hash,
      name: result.name ?? result.hash,
      description: result.description ?? '',
    }
  }
  return null
}

/** 把资源与云端阶段映射为安全、明确的忙碌反馈。 */
function busyMessage(reason: string | null): string | null {
  if (reason == null) return null
  if (reason === 'MEASUREMENT_ROUND') return '本次检测、上传或结果等待尚未结束，请结束后再重启。'
  if (reason === 'CAPTURE_PREPARING') return '正在授权或准备检测，请完成后再重启。'
  if (reason === 'PASSIVE_COMMAND') return '正在处理无扰检测，请完成后再重启。'
  if (reason === 'RPPG_SYNC_BUSY') return '正在同步检测数据或确认账号，请完成后再重启。'
  if (reason === 'RPPG_RESULT_OBSERVATION') return '正在获取本次检测结果，请结束观察后再重启。'
  return '检测或采集资源尚未释放，请结束后再重启。'
}

/** 手动检查更新的结构化结果，用于「关于」页决定弹窗或安全 Toast 反馈。 */
export type ManualUpdateCheckResult =
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'ready'
  | 'unavailable'
  | 'error'

/** 公开命令同时防重；发现热更新或原生包过期后进入强制更新态，业务空闲只恢复按钮而不自动重载。 */
export class UpdateCoordinator {
  private state: AppUpdateState = {
    phase: 'idle', update: null, received: 0, total: null,
    error: null, busyReason: null, presented: false,
  }
  private readonly listeners = new Set<() => void>()
  private driver: UpdateDriver | null = null
  private operation = false
  private activeCheck: Promise<ManualUpdateCheckResult> | null = null
  private token: string | null = null
  private reloadRequested = false
  private handoff: Promise<void> | null = null
  private readonly disconnect: (() => void)[]

  /** 同时订阅 JS 活动与原生真实资源，保持最终准入与按钮依据一致。 */
  constructor(private readonly activities: UpdateActivityGate, private readonly native: UpdateReloadControl, private readonly subscriptions?: UpdateSubscriptions) {
    this.disconnect = [activities.subscribe(() => this.refreshBusy()), native.subscribe(() => this.refreshBusy())]
    this.refreshBusy()
  }

  /** 安装唯一 SDK 驱动，不在页面创建多个客户端。 */
  setDriver(driver: UpdateDriver): void { this.driver = driver }

  /** 提供稳定快照供根环境订阅。 */
  getSnapshot = (): AppUpdateState => this.state

  /** 订阅可见进度和用户动作结果。 */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** 启动检查不阻塞开屏；无更新、未配置和网络失败均保持静默放行。 */
  async check(): Promise<void> {
    if (this.operation || this.driver == null || this.state.update != null) return
    await this.runCheck()
  }

  /** 关于页显式触发检查更新；已有更新或下载中直接保持呈现，不中断在途流程。 */
  async manualCheck(): Promise<ManualUpdateCheckResult> {
    if (this.driver == null) return 'unavailable'
    if (this.state.update != null) {
      if (!this.state.presented) this.publish({ presented: true })
      if (this.state.phase === 'downloading') return 'downloading'
      if (this.state.phase === 'ready' || this.state.phase === 'reloading') return 'ready'
      return 'available'
    }
    if (this.activeCheck != null) return this.activeCheck
    if (this.operation) return 'unavailable'
    return this.runCheck()
  }

  /** 接纳 SDK 启动策略的异步解析结果并与手动检查共用单次并发锁。 */
  adoptCheckResult(resolver: () => Promise<AppUpdateInfo | null>): Promise<void> {
    if (this.state.update != null || this.operation) return Promise.resolve()
    return this.executeCheck(resolver).then(() => undefined)
  }

  /** 执行单次更新检查并合并并发请求，供启动静默检查与手动检查共用。 */
  private runCheck(): Promise<ManualUpdateCheckResult> {
    const driver = this.driver
    if (driver == null) return Promise.resolve('unavailable')
    return this.executeCheck(() => driver.check())
  }

  /** 在互斥锁内运行一次检查解析并发布状态。 */
  private executeCheck(resolver: () => Promise<AppUpdateInfo | null>): Promise<ManualUpdateCheckResult> {
    this.operation = true
    this.publish({ phase: 'checking' })
    const task = (async (): Promise<ManualUpdateCheckResult> => {
      try {
        const update = await resolver()
        if (update == null) {
          this.publish({ phase: 'idle', presented: false })
          return 'up-to-date'
        }
        this.publish({ phase: 'available', update, presented: true, error: null })
        return 'available'
      } catch {
        this.publish({ phase: 'idle', presented: false })
        return 'error'
      } finally {
        this.operation = false
        this.activeCheck = null
      }
    })()
    this.activeCheck = task
    return task
  }

  /** 接纳已同步解析的更新元数据；不会在下载时替换目标版本。 */
  discovered(update: AppUpdateInfo | null): void {
    if (this.state.update != null || this.operation) return
    this.publish(update == null ? { phase: 'idle', presented: false } : { phase: 'available', update, presented: true, error: null })
  }

  /** 只有用户确认才下载热更新；字节进度与可应用状态分别由 SDK 事实驱动。 */
  async download(): Promise<void> {
    if (
      this.operation
      || this.driver == null
      || this.state.update?.kind !== 'hot'
      || !['available', 'error'].includes(this.state.phase)
    ) return
    this.operation = true
    this.publish({ phase: 'downloading', received: 0, total: null, error: null, presented: true })
    try {
      if (!await this.driver.download()) throw new Error('update-download-failed')
      this.publish({ phase: 'ready', presented: true })
    } catch {
      this.publish({ phase: 'error', error: '更新下载失败，请检查网络后重新下载。', presented: true })
    } finally { this.operation = false }
  }

  /** 仅接纳当前热更新下载对应的真实字节，不凭 100% 宣称准备完成。 */
  progress(hash: string, received: number, total: number): void {
    if (this.state.phase !== 'downloading' || this.state.update?.kind !== 'hot' || this.state.update.hash !== hash) return
    this.publish({ received, total: total > 0 ? total : null })
  }

  /** 通过系统浏览器打开官网下载地址；失败时在弹窗内提示且不关闭弹窗。 */
  async openDownload(): Promise<void> {
    if (this.operation || this.driver == null || this.state.update?.kind !== 'native') return
    this.operation = true
    this.publish({ error: null, presented: true })
    try {
      await this.driver.openDownload(this.state.update.downloadUrl)
    } catch {
      this.publish({
        error: '暂时无法打开系统浏览器，请手动访问心沐官网下载最新安装包。',
        presented: true,
      })
    } finally {
      this.operation = false
    }
  }

  /** 在非下载且非重载阶段响应用户的退出应用操作。 */
  exitApp(): void {
    if (this.driver == null || this.state.phase === 'downloading' || this.state.phase === 'reloading') return
    this.driver.exitApp()
  }

  /** 返回前台时保持强制更新呈现，不取消下载、不解除拦截，也不自动重载。 */
  foreground(): void {
    if (this.state.update != null) this.publish({ presented: true })
    void this.completeHandoff()
  }

  /** SDK 唯一重载钩子只接受已经完成相同准入流程的明确动作。 */
  beforeReload = (): boolean => this.reloadRequested && this.token != null && this.native.getSnapshot().reloading

  /** 先冻结 JS 启动，再原子取得原生资格；成功后锁保留到新环境交接。 */
  async restart(): Promise<void> {
    if (this.operation || this.driver == null || this.state.update?.kind !== 'hot' || this.state.phase !== 'ready') return
    this.refreshBusy()
    if (this.state.busyReason != null || !this.activities.freeze()) return
    this.operation = true
    this.reloadRequested = true
    this.publish({ phase: 'reloading', error: null, presented: true })
    try {
      this.token = await this.native.prepareReload()
      this.subscriptions?.suspend()
      await this.driver.apply()
    } catch {
      await this.reloadFailed()
    }
  }

  /** SDK 报告原生重载失败时恢复旧环境；重复失败通知只处理一次。 */
  async reloadFailed(): Promise<void> {
    if (!this.reloadRequested) return
    this.reloadRequested = false
    let error = '重启更新失败，请重试或退出应用后重新打开。'
    if (this.token != null) {
      try { await this.native.cancelReload(this.token) }
      catch { error = '重启更新失败，无扰检测未能恢复，请检查权限后手动开启。' }
    }
    this.subscriptions?.resume()
    this.token = null
    this.operation = false
    this.activities.unfreeze()
    this.publish({ phase: 'ready', error, presented: true })
  }

  /** 新根或前台只执行一次在途交接，原生令牌决定是否需要恢复服务。 */
  async completeHandoff(): Promise<void> {
    if (this.reloadRequested) return
    if (this.handoff != null) return this.handoff
    this.handoff = this.native.completeHandoff().catch(() => {
      this.publish({ error: '更新后无扰检测未能恢复，请检查权限后手动开启。', presented: true })
    }).finally(() => { this.handoff = null; this.refreshBusy() })
    return this.handoff
  }

  /** 旧环境清理订阅，不改变原生服务与一次性交接事实。 */
  dispose(): void {
    for (const disconnect of this.disconnect) disconnect()
    this.listeners.clear()
  }

  /** 每次最终准入前从真实资源重新读取，不依赖路由判断。 */
  private refreshBusy(): void {
    this.publish({ busyReason: busyMessage(this.activities.getBusyReason() ?? this.native.getSnapshot().busyReason) })
  }

  /** 合并状态并通知当前根环境。 */
  private publish(patch: Partial<AppUpdateState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}
