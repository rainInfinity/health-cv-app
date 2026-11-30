/** 按持久项核对原任务；前台可见观察才轮询，事件不是恢复依据。 */
import type { Rsp } from '@health-cv-app/cloud-client'
import type { CloudSyncClient, RPPGSyncRecord } from '@health-cv-app/cloud-sync'
import { adaptRPPGResult } from './rppgResult'
import type { RPPGTaskResult } from './rppgResult'

/** 本环境的确认身份及认证代次，不保存凭据。 */
export interface RPPGResultOwner {
  /** 请求所属服务。 */
  serviceBaseUrl: string
  /** 请求所属渠道。 */
  channel: string
  /** 当前账号。 */
  userId: number
  /** 当前认证代次。 */
  generation: number
}
/** 当前轮的同步事实与只读结果投影。 */
export interface RPPGSyncView {
  /** 原生产物同步进度，不是健康结果缓存。 */
  record: RPPGSyncRecord
  /** 关联任务的顶层结果；未查询时为空。 */
  result: RPPGTaskResult | null
  /** 读取失败不改判服务端任务失败。 */
  queryFailed: boolean
}
/** 协调器依赖均为单次真实操作，便于验证跨生命周期的归属和核对边界。 */
export interface RPPGSyncResultsOptions {
  /** 原生持久入口。 */
  native: Pick<CloudSyncClient, 'list' | 'acknowledge'>
  /** 后台或身份未确认时为空。 */
  currentOwner(): RPPGResultOwner | null
  /** 按当前代次读取原 taskId。 */
  readTask(taskId: number, generation: number, signal: AbortSignal): Promise<Rsp.Tasks.TaskDetail>
  /** 有效结果只触发服务端健康资源失效。 */
  invalidate(generation: number): Promise<void>
  /** 发布当前账号的展示投影和安全的读取失败事实。 */
  publish(views: ReadonlyMap<string, RPPGSyncView>, failed: boolean): void
  /** 当前可见非终态观察阻止热重载。 */
  beginObservation(): () => void
}

/** 串行合并核对请求，退出及后台立即撤销观察，保留原生待核对事实。 */
export class RPPGSyncResults {
  private views = new Map<string, RPPGSyncView>()
  private owner: RPPGResultOwner | null = null
  private observed: string | null = null
  private controller: AbortController | null = null
  private running: Promise<void> | null = null
  private requested = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private releaseObservation: (() => void) | null = null
  private disposed = false

  /** 注入持久入口和受保护查询，不持有页面或采集资源。 */
  constructor(private readonly options: RPPGSyncResultsOptions) {}

  /** 切换可见会话只改变观察，不取消或重建原生上传。 */
  observe(sessionId: string | null): void {
    this.observed = sessionId
    this.stopTimer()
    this.releaseObservation?.()
    this.releaseObservation = null
    void this.refresh()
  }

  /** 启动、回前台和原生事件共用一次非重叠核对；可显式重取原任务。 */
  refresh(): Promise<void> {
    if (this.disposed) return Promise.resolve()
    const next = this.options.currentOwner()
    if (!this.sameOwner(this.owner, next)) {
      this.controller?.abort()
      this.owner = next
      this.views = new Map()
      this.stopTimer()
      this.releaseObservation?.()
      this.releaseObservation = null
      this.options.publish(this.views, false)
    }
    if (!next) return Promise.resolve()
    this.requested = true
    if (this.running) return this.running
    const work = this.drain().finally(() => {
      if (this.running === work) this.running = null
      this.scheduleVisible()
    })
    this.running = work
    return work
  }

  /** 清理本环境中的查询和定时器，不清理原生同步记录或文件。 */
  dispose(): void {
    this.disposed = true
    this.controller?.abort()
    this.stopTimer()
    this.releaseObservation?.()
    this.releaseObservation = null
  }

  /** 逐轮消费更新；持久事实只在原代次仍有效时应用到展示。 */
  private async drain(): Promise<void> {
    while (this.requested && !this.disposed) {
      this.requested = false
      const owner = this.options.currentOwner()
      if (!owner) return
      const controller = new AbortController()
      this.controller = controller
      const valid = () => !this.disposed && !controller.signal.aborted && this.sameOwner(owner, this.options.currentOwner())
      try {
        const records = await this.options.native.list()
        if (!valid()) continue
        const next = new Map<string, RPPGSyncView>()
        for (const record of records) {
          if (record.userId !== owner.userId || record.serviceBaseUrl !== owner.serviceBaseUrl || record.channel !== owner.channel) continue
          const previous = this.views.get(record.sessionId)
          const view: RPPGSyncView = { record, result: previous?.record.taskId === record.taskId ? previous.result : null, queryFailed: false }
          next.set(record.sessionId, view)
          if (!record.taskId || (!record.healthRevisionPending && record.sessionId !== this.observed)) continue
          // 创建未知、草稿上传及暂停不被结果查询接管或重放。
          if (record.phase !== 'submitted' && record.phase !== 'terminal') continue
          try {
            if (record.sessionId === this.observed && !this.releaseObservation) this.releaseObservation = this.options.beginObservation()
            const task = await this.options.readTask(record.taskId, owner.generation, controller.signal)
            if (!valid()) break
            view.result = adaptRPPGResult(task, record)
            if (task.status === 'SUCCEEDED' || task.status === 'FAILED') {
              if (view.result.state === 'succeeded' && record.healthRevisionPending) await this.options.invalidate(owner.generation)
              if (!valid()) break
              // 格式不受支持保留核对标记，不把它确认为已消费的有效结果。
              if (view.result.state !== 'unavailable' && record.healthRevisionPending) await this.options.native.acknowledge(record.taskId, view.result.state === 'succeeded')
            }
          } catch {
            if (valid()) view.queryFailed = true
          }
          if (!valid()) break
        }
        if (valid()) { this.views = next; this.options.publish(next, false) }
      } catch {
        if (valid()) this.options.publish(this.views, true)
      } finally {
        if (this.controller === controller) this.controller = null
      }
    }
  }

  /** 可见非终态才继续查询；失败、后台或离页均停止，不常驻后台等待结果。 */
  private scheduleVisible(): void {
    this.stopTimer()
    const view = this.observed ? this.views.get(this.observed) : null
    if (!this.disposed && this.options.currentOwner() && view && !view.queryFailed && view.result?.state === 'pending') {
      this.timer = setTimeout(() => { this.timer = null; void this.refresh() }, 2000)
    } else {
      this.releaseObservation?.()
      this.releaseObservation = null
    }
  }

  /** 定时器所有权归单一观察者，每次新请求前撤销旧计时。 */
  private stopTimer(): void { clearTimeout(this.timer ?? undefined); this.timer = null }

  /** 同账号重新登录仍是新代次，旧响应不能回写新环境。 */
  private sameOwner(a: RPPGResultOwner | null, b: RPPGResultOwner | null): boolean {
    return a === b || !!a && !!b && a.userId === b.userId && a.generation === b.generation && a.serviceBaseUrl === b.serviceBaseUrl && a.channel === b.channel
  }
}
