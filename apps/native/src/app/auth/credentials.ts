/** 仅通过 Expo 公共 API 读取并删除升级前凭据，不再拥有任何写入能力。 */

import type { AuthScope } from './scope';
import { createCredentialStorageKey } from './scope';
import type { CredentialPair, LegacyCredentialStorage } from './types';

/** 表示旧安全存储读取或删除失败，不携带底层异常或令牌内容。 */
export class CredentialStorageError extends Error {
  /** 失败的安全存储操作。 */
  readonly operation: 'read' | 'delete';

  /** 创建不泄露原生异常的安全存储错误。 */
  constructor(operation: 'read' | 'delete') {
    super(`安全凭据${operation === 'read' ? '读取' : '删除'}失败`);
    this.name = 'CredentialStorageError';
    this.operation = operation;
  }
}

/** 提供 SecureStore 所需的最小异步键值接口，便于隔离平台边界。 */
export interface SecureStorePort {
  /** 读取一个安全存储条目。 */
  getItemAsync(key: string): Promise<string | null>;
  /** 删除一个安全存储条目。 */
  deleteItemAsync(key: string): Promise<void>;
}

/** 只用于首次受控交接，不作为原生会话失败时的回退源。 */
export function createLegacyCredentialStore(
  scope: AuthScope,
  secureStore: SecureStorePort,
): LegacyCredentialStorage {
  const key = createCredentialStorageKey(scope);

  return {
    async read() {
      let value: string | null;
      try {
        value = await secureStore.getItemAsync(key);
      } catch {
        throw new CredentialStorageError('read');
      }

      if (value === null) {
        return null;
      }

      try {
        const parsed: unknown = JSON.parse(value);
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          'accessToken' in parsed &&
          typeof parsed.accessToken === 'string' &&
          parsed.accessToken.length > 0 &&
          'refreshToken' in parsed &&
          typeof parsed.refreshToken === 'string' &&
          parsed.refreshToken.length > 0
        ) {
          return {
            accessToken: parsed.accessToken,
            refreshToken: parsed.refreshToken,
          };
        }
      } catch {
        throw new CredentialStorageError('read');
      }

      throw new CredentialStorageError('read');
    },
    async delete() {
      try {
        await secureStore.deleteItemAsync(key);
      } catch {
        throw new CredentialStorageError('delete');
      }
    },
  };
}
