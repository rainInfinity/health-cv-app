/** 公开类型与客户端；JSON 只在这里规范化，持久记录仍以原生为权威。 */
import { NitroModules } from 'react-native-nitro-modules'
import type { CloudSync } from './native/CloudSync.nitro'
import type { ClientMetadata } from './clientMetadata'
export type { ClientMetadata } from './clientMetadata'
export type { NativeAuthSnapshot, NativeAuthLease, NativeAuthPayloads, NativeAuthReply, NativeAuthPort } from './authTypes'

/** 本地执行阶段；submitted 不等于云端生成有效心率。 */
export type RPPGSyncPhase = 'ready' | 'creating' | 'uploading' | 'submitting' | 'submitted' | 'terminal' | 'paused' | 'create_unknown' | 'error'
/** 原账号的最小持久同步投影，不包含凭据或完整结果。 */
export interface RPPGSyncRecord {
  /** 采集前固定的原生会话身份。 */
  readonly sessionId: string
  /** 来源决定主动或无扰模型。 */
  readonly source: 'active' | 'passive'
  /** 原生冻结的正式整数毫秒；未测量为 0。 */
  readonly durationMs: number
  /** 原账号标识，不随当前登录账号替换。 */
  readonly userId: number
  /** 规范化服务根地址，不含 API 前缀。 */
  readonly serviceBaseUrl: string
  /** 任务与凭据所属渠道。 */
  readonly channel: string
  /** 已确认创建的原任务；无可信回执时为空。 */
  readonly taskId: number | null
  /** 当前同步阶段，不覆盖已确认上传事实。 */
  readonly phase: RPPGSyncPhase
  /** 安全错误代码；无错误时为空。 */
  readonly errorCode: string | null
  /** 前台仍需查询原任务并核对健康资源。 */
  readonly healthRevisionPending: boolean
}
/** 页面外原生执行器的唯一公开控制入口。 */
export interface CloudSyncClient {
  /** 注入显式服务配置，不启动采集。 */
  configure(serviceBaseUrl: string, channel: string): Promise<void>
  /** 认证私有 JSON 通道，秘密不得保存到业务状态。 */
  authCommand(action: string, payload: string): Promise<string>
  /** 读取不含凭据的认证快照。 */
  authSnapshot(): string
  /** 取得首次提交前的原生配置快照；整份不可用时返回 null。 */
  collectClientMetadata(): Promise<ClientMetadata | null>
  /** 查询当前确认账号的持久同步事实。 */
  list(): Promise<readonly RPPGSyncRecord[]>
  /** 补扫并恢复原账号可恢复项，不重建创建未知项。 */
  resume(): Promise<void>
  /** 前台完成原任务核对后确认消费标记，不保存结果正文。 */
  acknowledge(taskId: number, validResult: boolean): Promise<void>
  /** 仅加速展示刷新，持久列表仍是恢复依据。 */
  subscribe(listener: () => void): () => void
}

const phases = new Set<string>(['ready', 'creating', 'uploading', 'submitting', 'submitted', 'terminal', 'paused', 'create_unknown', 'error'])
/** 在公开边界校验原生投影，未知时长和归属不能进入同步项。 */
function records(json: string): readonly RPPGSyncRecord[] {
  const value: unknown = JSON.parse(json)
  if (!Array.isArray(value)) throw new Error('原生同步列表格式无效')
  return value.map((entry: unknown): RPPGSyncRecord => {
    if (!entry || typeof entry !== 'object') throw new Error('原生同步记录格式无效')
    const r = entry as Record<string, unknown>
    if (typeof r.sessionId !== 'string' || (r.source !== 'active' && r.source !== 'passive') ||
        typeof r.durationMs !== 'number' || !Number.isSafeInteger(r.durationMs) || r.durationMs < 0 ||
        typeof r.userId !== 'number' || !Number.isSafeInteger(r.userId) || r.userId <= 0 ||
        typeof r.serviceBaseUrl !== 'string' || typeof r.channel !== 'string' ||
        !(r.taskId === null || (typeof r.taskId === 'number' && Number.isSafeInteger(r.taskId) && r.taskId > 0)) ||
        typeof r.phase !== 'string' || !phases.has(r.phase) ||
        !(r.errorCode === null || typeof r.errorCode === 'string') || typeof r.healthRevisionPending !== 'boolean') {
      throw new Error('原生同步记录字段无效')
    }
    return {sessionId: r.sessionId, source: r.source, durationMs: r.durationMs, userId: r.userId,
      serviceBaseUrl: r.serviceBaseUrl, channel: r.channel, taskId: r.taskId, phase: r.phase as RPPGSyncPhase,
      errorCode: r.errorCode, healthRevisionPending: r.healthRevisionPending}
  })
}
let client: CloudSyncClient | undefined
/** 按当前 React runtime 创建单一桥对象，不拥有后台服务生命周期。 */
export function getCloudSyncClient(): CloudSyncClient {
  if (client) return client
  const native = NitroModules.createHybridObject<CloudSync>('CloudSync')
  client = {
    configure: (base, channel) => native.configure(base, channel),
    authCommand: (action, payload) => native.authCommand(action, payload),
    authSnapshot: () => native.authSnapshot(),
    collectClientMetadata: async () => {
      try {
        const value: unknown = JSON.parse(await native.collectClientMetadata())
        return value !== null && typeof value === 'object' && !Array.isArray(value)
          ? value as ClientMetadata
          : null
      } catch {
        return null
      }
    },
    list: async () => records(await native.list()),
    resume: () => native.resume(),
    acknowledge: (id, valid) => native.acknowledge(id, valid),
    subscribe: listener => {
      const id = native.addListener(listener)
      return () => native.removeListener(id)
    },
  }
  return client
}
