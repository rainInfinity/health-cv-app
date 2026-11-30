/** 原生持久同步与唯一认证权威的窄控制入口。 */
import type { HybridObject } from 'react-native-nitro-modules'

export interface CloudSync extends HybridObject<{ android: 'kotlin' }> {
  configure(serviceBaseUrl: string, channel: string): Promise<void>
  authCommand(action: string, payload: string): Promise<string>
  authSnapshot(): string
  /** 配置快照仅在桥内使用 JSON，公开客户端返回对象或 null。 */
  collectClientMetadata(): Promise<string>
  list(): Promise<string>
  resume(): Promise<void>
  acknowledge(taskId: number, validResult: boolean): Promise<void>
  addListener(listener: () => void): number
  removeListener(listenerId: number): void
}
