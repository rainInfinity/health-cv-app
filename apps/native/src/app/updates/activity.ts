/** 记录仍在执行的业务活动，并让重载与新的业务启动在 JS 入口互斥。 */

/** 一项活动结束后释放其资格；释放操作可以重复调用。 */
export type ReleaseUpdateActivity = () => void

/** 同步保护更新重载与授权、采集准备及云端检测链。 */
export class UpdateActivityGate {
  private readonly activities = new Map<symbol, string>()
  private readonly listeners = new Set<() => void>()
  private frozen = false

  /** 读取实际活动原因，不把之前被拒绝的重载排队。 */
  getBusyReason(): string | null {
    return this.activities.values().next().value ?? null
  }

  /** 登记真实活动；重载资格持有期间拒绝新的业务。 */
  begin(reason: string): ReleaseUpdateActivity {
    if (this.frozen) throw Object.assign(new Error('正在重启更新，请稍后操作。'), { code: 'UPDATE_RELOADING' })
    const id = Symbol(reason)
    this.activities.set(id, reason)
    this.publish()
    return () => {
      if (this.activities.delete(id)) this.publish()
    }
  }

  /** 在同一同步边界检查活动并冻结后续启动。 */
  freeze(): boolean {
    if (this.frozen || this.activities.size > 0) return false
    this.frozen = true
    this.publish()
    return true
  }

  /** 失败后解除本次冻结，不发起任何业务或重载。 */
  unfreeze(): void {
    this.frozen = false
    this.publish()
  }

  /** 订阅活动结束及开始，用于更新按钮和呈现时机。 */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** 通知当前环境中的只读消费者。 */
  private publish(): void {
    for (const listener of this.listeners) listener()
  }
}

/** 当前 JS 环境唯一活动门控；原生资源由独立原子准入再次核对。 */
export const updateActivities = new UpdateActivityGate()
