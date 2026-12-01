/** 统一检查、显式下载和安全重载；SDK 适配层不拥有业务状态。 */

import type { UpdateActivityGate } from './activity'

/** 更新服务返回的目标热更新，不与原生安装版本混淆。 */
export interface UpdateMetadata {
  /** 服务端目标版本标识。 */
  hash: string
  /** 发布者给出的热更新名称。 */
  name: string
  /** 发布说明正文。 */
  description: string
}

/** 可呈现的真实更新状态。 */
export interface AppUpdateState {
  /** 无更新及静默检查不会弹出界面。 */
  phase: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'reloading' | 'error'
  /** 已发现的更新；没有可用更新时为空。 */
  update: UpdateMetadata | null
  /** SDK 实际收到的字节数。 */
  received: number
  /** 未知总量为空，不伪造百分比。 */
  total: number | null
  /** 面向用户的安全错误说明，不回显 SDK 异常。 */
  error: string | null
  /** 真实 JS／原生活动对应的用户可读原因。 */
  busyReason: string | null
  /** 用户可收起呈现，但不因此取消下载。 */
  presented: boolean
}

/** 最小 SDK 操作接口，仅由适配层持有 Pushy 实例。 */
export interface UpdateDriver {
  /** 检查兼容基准上的实际可用版本。 */
  check(): Promise<UpdateMetadata | null>
  /** 等待下载、补丁与校验均完成，失败返回 false 或抛出异常。 */
  download(): Promise<boolean>
  /** 立即切换会再次调用 beforeReload，失败必须抛出异常。 */
  apply(): Promise<void>
  /** 只登记后续环境启动，不立即重载。 */
  later(): Promise<void>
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

/** 公开命令同时防重；业务变为空闲只更新按钮，不执行旧重载请求。 */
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

  /** 启动检查不阻塞开屏；无更新和检查失败均保持静默。 */
  async check(): Promise<void> {
    if (this.operation || this.driver == null || this.state.update != null) return
    await this.runCheck()
  }

  /** 关于页显式触发检查更新；已有更新或下载中仅重新唤起弹窗，不中断在途流程。 */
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

  /** 执行单次更新检查并合并并发请求，供启动静默检查与手动检查共用。 */
  private runCheck(): Promise<ManualUpdateCheckResult> {
    const driver = this.driver
    if (driver == null) return Promise.resolve('unavailable')
    this.operation = true
    this.publish({ phase: 'checking' })
    const task = (async (): Promise<ManualUpdateCheckResult> => {
      try {
        const update = await driver.check()
        if (update == null) {
          this.publish({ phase: 'idle' })
          return 'up-to-date'
        }
        this.publish({ phase: 'available', update, presented: true, error: null })
        return 'available'
      } catch {
        this.publish({ phase: 'idle' })
        return 'error'
      } finally {
        this.operation = false
        this.activeCheck = null
      }
    })()
    this.activeCheck = task
    return task
  }
  /** 接纳 SDK 启动策略的检查结果；不会在下载时替换目标版本。 */
  discovered(update: UpdateMetadata | null): void {
    if (this.state.update != null || this.operation) return
    this.publish(update == null ? { phase: 'idle' } : { phase: 'available', update, presented: true, error: null })
  }

  /** 只有用户确认才下载；字节进度与可应用状态分别由 SDK 事实驱动。 */
  async download(): Promise<void> {
    if (this.operation || this.driver == null || this.state.update == null || !['available', 'error'].includes(this.state.phase)) return
    this.operation = true
    this.publish({ phase: 'downloading', received: 0, total: null, error: null })
    try {
      if (!await this.driver.download()) throw new Error('update-download-failed')
      this.publish({ phase: 'ready', presented: true })
    } catch {
      this.publish({ phase: 'error', error: '更新下载失败，请检查网络后重新下载。', presented: true })
    } finally { this.operation = false }
  }

  /** 仅接纳当前下载对应的真实字节，不凭100%宣称准备完成。 */
  progress(hash: string, received: number, total: number): void {
    if (this.state.phase !== 'downloading' || this.state.update?.hash !== hash) return
    this.publish({ received, total: total > 0 ? total : null })
  }

  /** 收起呈现不取消下载，也不调用任何重载能力。 */
  dismiss(): void {
    if (this.state.phase !== 'reloading') this.publish({ presented: false })
  }

  /** 在返回前台时展示仍在进行的真实状态，不重启下载或应用更新。 */
  foreground(): void {
    if (['downloading', 'ready', 'error'].includes(this.state.phase)) this.publish({ presented: true })
    void this.completeHandoff()
  }

  /** 稍后生效不触碰无扰服务，也不在业务结束时重放。 */
  async later(): Promise<void> {
    if (this.operation || this.driver == null || this.state.phase !== 'ready') return
    this.operation = true
    try {
      await this.driver.later()
      this.publish({ presented: false, error: null })
    } catch {
      this.publish({ error: '暂时无法安排更新，请稍后重试。' })
    } finally { this.operation = false }
  }

  /** SDK 唯一重载钩子只接受已经完成相同准入流程的明确动作。 */
  beforeReload = (): boolean => this.reloadRequested && this.token != null && this.native.getSnapshot().reloading

  /** 先冻结 JS 启动，再原子取得原生资格；成功后锁保留到新环境交接。 */
  async restart(): Promise<void> {
    if (this.operation || this.driver == null || this.state.phase !== 'ready') return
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
    let error = '重启更新失败，当前版本仍可使用，请重试。'
    if (this.token != null) {
      try { await this.native.cancelReload(this.token) }
      catch { error = '重启更新失败，无扰检测未能恢复，请检查权限后手动开启。' }
    }
    this.subscriptions?.resume()
    this.token = null
    this.operation = false
    this.activities.unfreeze()
    this.publish({ phase: 'ready', error })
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
