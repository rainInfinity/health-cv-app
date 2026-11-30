/** 原生认证命令只经私有调用传递秘密，公开状态永不包含令牌。 */
/** 可公开订阅的认证事实，不包含 Access 或 Refresh。 */
export interface NativeAuthSnapshot {
  /** 账号切换与撤权代次，隔离迟到请求。 */
  generation: number;
  /** 完整令牌对成功落盘后的版本。 */
  credentialVersion: number;
  /** 规范化服务根地址。 */
  serviceBaseUrl: string;
  /** 凭据签发和请求所属渠道。 */
  channel: string;
  /** 已确认、恢复中、游客或暂不可确认。 */
  status: 'restoring' | 'anonymous' | 'authenticated' | 'unavailable';
  /** 仅认证确认后存在的账号标识。 */
  userId?: number;
  /** 仅认证确认后存在的用户名。 */
  username?: string;
  /** 不可确认原因；交接完成前不开放后台操作。 */
  reason?: 'credential-storage' | 'network' | 'refresh-indeterminate' | 'identity-unconfirmed' | 'migration-pending';
}

/** 只供一次前台 HTTP 操作短期使用的私有凭据租约。 */
export interface NativeAuthLease {
  /** 本次请求使用的 Access，不得进入普通缓存。 */
  accessToken: string;
  /** 401 返回时用于判断是否已被其他请求轮换。 */
  credentialVersion: number;
  /** 本次请求所属认证代次。 */
  generation: number;
}

/** 原生认证命令载荷，交接与刷新均由原生持久屏障控制。 */
export interface NativeAuthPayloads {
  restore: Record<string, never>;
  register: { username: string; password: string };
  login: { username: string; password: string };
  logout: Record<string, never>;
  migrationStatus: { beginCleanup?: boolean };
  importLegacy: { accessToken: string; refreshToken: string };
  completeMigration: Record<string, never>;
  lease: { generation: number };
  refresh: { generation: number; credentialVersion: number };
}

/** 单次命令回复；data 中的秘密仅由认证私有代码消费。 */
export interface NativeAuthReply<T = unknown> {
  /** 操作完成后的公开认证事实。 */
  snapshot: NativeAuthSnapshot;
  /** 注册账号、请求租约或退出事实，按命令解释。 */
  data?: T;
  /** 已清理底层载荷的结构化错误。 */
  error?: {
    /** 通信失败与会话边界失败分别表达。 */
    kind: 'api' | 'network' | 'timeout' | 'session';
    /** 仅有真实 HTTP 响应时存在。 */
    status?: number;
    /** 稳定错误代码，不含凭据或服务端原文。 */
    code: string;
  };
}

/** 可替换的桥端口便于验证前台投影，不在 JS 实现第二份凭据权威。 */
export interface NativeAuthPort {
  /** 配置固定服务作用域，不打开设备。 */
  configure(serviceBaseUrl: string, channel: string): Promise<void>;
  /** 发送一次私有认证命令。 */
  authCommand(action: string, payload: string): Promise<string>;
  /** 读取不含凭据的同步认证投影。 */
  authSnapshot(): string;
  /** 仅在真实状态、代次或凭据版本变化时通知。 */
  subscribe(listener: () => void): () => void;
}
