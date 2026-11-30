/** 定义认证会话、安全凭据与公开状态的数据契约。 */

/** 升级前安全记录的完整令牌对，仅用于一次受控交接。 */
export interface CredentialPair {
  /** 当前会话访问受保护接口的令牌。 */
  accessToken: string;
  /** 轮换访问令牌时使用的令牌。 */
  refreshToken: string;
}

/** 可安全发布给界面的当前账号最小身份。 */
export interface AuthIdentity {
  /** 后端公开的账号标识。 */
  userId: number;
  /** 后端公开的用户名。 */
  username: string;
}

/** 暂时无法确认认证状态时可公开的非敏感原因码。 */
export type AuthUnavailableReason =
  | 'credential-storage'
  | 'network'
  | 'refresh-indeterminate'
  | 'identity-unconfirmed';

/** 应用可订阅的认证事实；不包含令牌、密码或完整资料。 */
export type AuthState =
  | { status: 'restoring' }
  | { status: 'anonymous' }
  | ({ status: 'authenticated' } & AuthIdentity)
  | { status: 'unavailable'; reason: AuthUnavailableReason };

/** 升级前凭据只允许前台经 Expo 公共 API 读取和清理。 */
export interface LegacyCredentialStorage {
  read(): Promise<CredentialPair | null>;
  delete(): Promise<void>;
}


/** 认证命令可返回的远端撤销与本地凭据删除事实。 */
export interface LogoutResult {
  /** 远端 Refresh 撤销是否收到成功响应。 */
  remoteRevocation: 'confirmed' | 'unconfirmed' | 'not-attempted';
  /** 本地安全存储删除是否成功。 */
  credentialDeletion: 'succeeded' | 'failed';
  /** 无扰相机和文件关闭屏障是否真实完成。 */
  acquisitionClosure: 'succeeded' | 'failed';
}
