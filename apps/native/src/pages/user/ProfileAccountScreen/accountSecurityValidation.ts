/** 提供账号改名、改密表单的纯前端校验与服务端安全错误分类，便于独立单元测试。 */

/** 头像自定义上传单文件最大体积（5 MiB）。 */
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024

/** 修改用户名表单输入。 */
export interface ChangeUsernameFormInput {
  /** 用户输入的当前账号（用于二次确认）。 */
  currentUsername: string
  /** 当前会话的实际账号名。 */
  expectedUsername: string
  /** 当前登录密码。 */
  currentPassword: string
  /** 期望修改的新账号名。 */
  newUsername: string
}

/** 修改密码表单输入。 */
export interface ChangePasswordFormInput {
  /** 当前登录密码。 */
  currentPassword: string
  /** 期望修改的新密码。 */
  newPassword: string
  /** 二次确认新密码。 */
  confirmPassword: string
}

/** 对应 pages/profile 命名空间的错误消息键。 */
export type AccountSecurityMessageKey =
  | 'currentUsernameRequired'
  | 'currentUsernameMismatch'
  | 'currentPasswordRequired'
  | 'newUsernameRequired'
  | 'newUsernameTooLong'
  | 'newUsernameUnchanged'
  | 'newPasswordRequired'
  | 'newPasswordSameAsCurrent'
  | 'confirmPasswordRequired'
  | 'confirmPasswordMismatch'
  | 'securityErrorInvalidCredentials'
  | 'securityErrorUsernameExists'
  | 'securityErrorInvalidInput'
  | 'securityErrorRateLimited'
  | 'securityErrorNetwork'
  | 'securityErrorGeneric'

/** 校验修改用户名表单；通过返回 null，否则返回稳定文案键。 */
export function validateChangeUsernameForm(
  input: ChangeUsernameFormInput,
): AccountSecurityMessageKey | null {
  const current = input.currentUsername.trim()
  const expected = input.expectedUsername.trim()
  const next = input.newUsername.trim()

  if (current.length === 0) return 'currentUsernameRequired'
  if (current !== expected) return 'currentUsernameMismatch'
  if (input.currentPassword.length === 0) return 'currentPasswordRequired'
  if (next.length === 0) return 'newUsernameRequired'
  if (next.length > 150) return 'newUsernameTooLong'
  if (next === expected) return 'newUsernameUnchanged'
  return null
}

/** 校验修改密码表单；通过返回 null，否则返回稳定文案键。 */
export function validateChangePasswordForm(
  input: ChangePasswordFormInput,
): AccountSecurityMessageKey | null {
  if (input.currentPassword.length === 0) return 'currentPasswordRequired'
  if (input.newPassword.length === 0) return 'newPasswordRequired'
  if (input.newPassword === input.currentPassword) return 'newPasswordSameAsCurrent'
  if (input.confirmPassword.length === 0) return 'confirmPasswordRequired'
  if (input.confirmPassword !== input.newPassword) return 'confirmPasswordMismatch'
  return null
}

/** 将服务端结构化异常分类为不含敏感信息的中文文案键。 */
export function classifyAccountSecurityError(error: unknown): AccountSecurityMessageKey {
  if (typeof error !== 'object' || error === null) {
    return 'securityErrorGeneric'
  }
  const candidate = error as { kind?: unknown; status?: unknown; code?: unknown }
  if (candidate.kind === 'network' || candidate.kind === 'timeout') {
    return 'securityErrorNetwork'
  }
  if (candidate.kind === 'api') {
    if (candidate.status === 401 && candidate.code === 'INVALID_CREDENTIALS') {
      return 'securityErrorInvalidCredentials'
    }
    if (candidate.status === 409 || candidate.code === 'USERNAME_EXISTS') {
      return 'securityErrorUsernameExists'
    }
    if (candidate.status === 422 || candidate.code === 'INVALID_INPUT') {
      return 'securityErrorInvalidInput'
    }
    if (candidate.status === 429 || candidate.code === 'RATE_LIMITED') {
      return 'securityErrorRateLimited'
    }
  }
  return 'securityErrorGeneric'
}

/** 校验上传头像文件体积是否落在 5 MiB 上限内。 */
export function isAvatarSizeAllowed(sizeBytes: number | null | undefined): boolean {
  if (sizeBytes == null) return true
  return Number.isFinite(sizeBytes) && sizeBytes > 0 && sizeBytes <= MAX_AVATAR_FILE_BYTES
}

/** 判断头像上传失败是否为 422 图片格式或超限拒绝。 */
export function isAvatarInvalidInputError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const candidate = error as { kind?: unknown; status?: unknown; code?: unknown }
  return candidate.kind === 'api' && (candidate.status === 422 || candidate.code === 'INVALID_INPUT')
}
