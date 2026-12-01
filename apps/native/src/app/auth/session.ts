/** 投影原生会话；JS 不保存令牌对、不轮换 Refresh、不写安全凭据。 */

import { atom, readonlyType, type ReadableAtom } from 'nanostores';
import type { QueryClient } from '@tanstack/react-query';
import type { CloudRequestOptions, Req, Rsp } from '@health-cv-app/cloud-client';

import { CredentialStorageError } from './credentials';
import type { AuthScope } from './scope';
import type { AuthState, LegacyCredentialStorage, LogoutResult } from './types';
import { isScopedServerKey } from '../query/keys';

export type AuthSessionErrorCode =
  | 'not-authenticated'
  | 'session-changed'
  | 'operation-cancelled'
  | 'credential-storage-failed'
  | 'cache-cleanup-failed';

/** 只包含稳定原因，不泄露原生请求或凭据。 */
export class AuthSessionError extends Error {
  readonly code: AuthSessionErrorCode;
  constructor(code: AuthSessionErrorCode) {
    super(code);
    this.name = 'AuthSessionError';
    this.code = code;
  }
}

/** 结构端口与 cloud-sync 公开桥一致，测试无需加载 Nitro runtime。 */
export interface AuthSessionOptions {
  native: {
    configure(serviceBaseUrl: string, channel: string): Promise<void>;
    authCommand(action: string, payload: string): Promise<string>;
    authSnapshot(): string;
    subscribe(listener: () => void): () => void;
  };
  scope: AuthScope;
  legacyCredentials: LegacyCredentialStorage;
  queryClient: QueryClient;
}

export interface AuthSessionManager {
  state: ReadableAtom<AuthState>;
  restore(): Promise<void>;
  register(credentials: Req.Auth.AccountCredentialsRequest): Promise<Rsp.Users.UserAccount>;
  signIn(credentials: Req.Auth.AccountCredentialsRequest): Promise<Rsp.Users.UserAccount>;
  signOut(): Promise<LogoutResult>;
  /** 服务端已全端作废当前令牌（如改名或改密成功）后清理本地会话且跳过远端登出请求。 */
  clearRevokedSession(): Promise<LogoutResult>;
  runProtected<TResponse>(
    operation: (options: CloudRequestOptions) => Promise<TResponse>,
    options?: CloudRequestOptions,
    expectedGeneration?: number,
  ): Promise<TResponse>;
  getSessionGeneration(): number;
  isAuthenticatedAt(generation: number): boolean;
}

interface Snapshot {
  generation: number;
  credentialVersion?: number;
  status: AuthState['status'];
  userId?: number;
  username?: string;
  reason?: string;
}

interface Lease {
  accessToken: string;
  credentialVersion: number;
  generation: number;
}

/** 仅停止当前等待者，共享原生刷新不会因某个查询取消而被中断。 */
function waitWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new AuthSessionError('operation-cancelled'));
  // 旧 Hermes 尚无 withResolvers，保留仅此处的兼容构造。
  type Resolvers = { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void };
  const constructor = Promise as PromiseConstructor & { withResolvers?: () => Resolvers };
  let deferred: Resolvers;
  if (constructor.withResolvers) {
    deferred = constructor.withResolvers();
  } else {
    let resolve!: Resolvers['resolve'];
    let reject!: Resolvers['reject'];
    const promise = new Promise<T>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
    deferred = { promise, resolve, reject };
  }
  const { promise: waiting, resolve, reject } = deferred;
  const onAbort = () => reject(new AuthSessionError('operation-cancelled'));
  signal.addEventListener('abort', onAbort, { once: true });
  void promise.then(
    (value) => { signal.removeEventListener('abort', onAbort); resolve(value); },
    (error: unknown) => { signal.removeEventListener('abort', onAbort); reject(error); },
  );
  return waiting;
}

function isInvalidAccess(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'kind' in error && error.kind === 'api' &&
    'status' in error && error.status === 401 && 'code' in error && error.code === 'INVALID_TOKEN';
}

/** 创建原生公开状态投影和单次前台请求适配器。 */
export function createAuthSessionManager(options: AuthSessionOptions): AuthSessionManager {
  const internalState = atom<AuthState>({ status: 'restoring' });
  const state = readonlyType(internalState);
  const activeRequests = new Set<AbortController>();
  let generation = 0;
  let credentialVersion = 0;
  let publishedGeneration = -1;
  let publishedVersion = -1;
  let restorePromise: Promise<void> | null = null;
  let handoffComplete = false;
  let handoffStorageFailed = false;
  let transitionPending = false;
  let cleanup = Promise.resolve();
  const configured = options.native.configure(options.scope.serviceRoot, options.scope.channel);
  void configured.catch(() => publish({ status: 'unavailable', reason: 'identity-unconfirmed' }));

  /** 相同 lease 或快照不重复通知，避免认证观察者和健康核对形成反馈环。 */
  function publish(next: AuthState): void {
    const previous = internalState.get();
    const sameState = previous.status === next.status && (
      previous.status === 'authenticated' && next.status === 'authenticated'
        ? previous.userId === next.userId && previous.username === next.username
        : previous.status === 'unavailable' && next.status === 'unavailable'
          ? previous.reason === next.reason
          : true
    );
    if (sameState && publishedGeneration === generation && publishedVersion === credentialVersion) return;
    publishedGeneration = generation;
    publishedVersion = credentialVersion;
    internalState.set(next);
  }

  function cancelRequests(): void {
    for (const request of activeRequests) request.abort();
    activeRequests.clear();
  }

  function clearCache(retired: number): Promise<void> {
    const belongs = (key: readonly unknown[] | undefined) => isScopedServerKey(key, options.scope, retired);
    const filters = { predicate: (query: { queryKey: readonly unknown[] }) => belongs(query.queryKey) };
    const cancellation = options.queryClient.cancelQueries(filters);
    options.queryClient.removeQueries(filters);
    const mutations = options.queryClient.getMutationCache();
    for (const mutation of mutations.getAll()) {
      if (belongs(mutation.options.mutationKey)) mutations.remove(mutation);
    }
    return cancellation;
  }

  function project(snapshot: Snapshot): void {
    if (snapshot.generation < generation) return;
    if (snapshot.generation !== generation ||
      (snapshot.status !== 'authenticated' && internalState.get().status === 'authenticated')) {
      const retired = generation;
      cancelRequests();
      cleanup = cleanup.then(() => clearCache(retired));
      void cleanup.catch(() => undefined);
    }
    generation = snapshot.generation;
    credentialVersion = snapshot.credentialVersion ?? 0;
    if (handoffStorageFailed) {
      publish({ status: 'unavailable', reason: 'credential-storage' });
      return;
    }
    if (snapshot.status === 'authenticated' && handoffComplete && !transitionPending) {
      publish({ status: 'authenticated', userId: snapshot.userId!, username: snapshot.username! });
    } else if (snapshot.status === 'authenticated') {
      // 旧副本清理失败或退出仍在途时，不因缓存的原生快照重新开放前台。
      if (!transitionPending && internalState.get().status !== 'unavailable') publish({ status: 'restoring' });
    } else if (snapshot.status === 'unavailable') {
      const reason = snapshot.reason === 'credential-storage' || snapshot.reason === 'network' ||
        snapshot.reason === 'refresh-indeterminate' ? snapshot.reason : 'identity-unconfirmed';
      publish({ status: 'unavailable', reason });
    } else {
      publish({ status: snapshot.status === 'anonymous' ? 'anonymous' : 'restoring' });
    }
  }

  function sync(): void {
    project(JSON.parse(options.native.authSnapshot()) as Snapshot);
  }
  options.native.subscribe(sync);

  async function command<T>(action: string, payload: object = {}): Promise<T> {
    await configured;
    const reply = JSON.parse(await options.native.authCommand(action, JSON.stringify(payload))) as {
      snapshot: Snapshot;
      data: T;
      error?: { kind: string; code: string; status?: number };
    };
    project(reply.snapshot);
    if (reply.error) {
      const error = reply.error;
      if (error.kind === 'api' || error.kind === 'network' || error.kind === 'timeout') {
        throw Object.assign(new Error('服务请求失败'), { kind: error.kind, code: error.code, status: error.status });
      }
      const code = error.code === 'session-changed' || error.code === 'not-authenticated' ||
        error.code === 'operation-cancelled' ? error.code : 'credential-storage-failed';
      throw new AuthSessionError(code);
    }
    return reply.data;
  }

  /** 接管标记先提交后删旧副本；任一步中断均不会把旧 Token 重新导入。 */
  async function handoff(): Promise<void> {
    try {
      const migration = await command<{ takenOver: boolean; complete: boolean }>('migrationStatus', { beginCleanup: true });
      if (!migration.takenOver) {
        const legacy = await options.legacyCredentials.read();
        if (legacy) await command('importLegacy', legacy);
      }
      // 已接管时只删旧副本，绝不再次读取或导入。
      await options.legacyCredentials.delete();
      if (!migration.complete) await command('completeMigration');
      handoffStorageFailed = false;
      handoffComplete = true;
      sync();
    } catch (error) {
      if (error instanceof CredentialStorageError) {
        handoffStorageFailed = true;
        publish({ status: 'unavailable', reason: 'credential-storage' });
        throw new AuthSessionError('credential-storage-failed');
      }
      throw error;
    }
  }

  /** 只合并在途恢复，结束后允许用户显式重新确认身份。 */
  function restore(): Promise<void> {
    if (!restorePromise) restorePromise = (async () => {
      try {
        if (!handoffComplete || handoffStorageFailed) await handoff();
        await command('restore');
      } catch {
        // 原生或交接流程已经发布真实网络/凭据状态，不向启动流程抛未处理异常。
      } finally {
        restorePromise = null;
      }
    })();
    return restorePromise;
  }

  async function register(credentials: Req.Auth.AccountCredentialsRequest): Promise<Rsp.Users.UserAccount> {
    return command('register', credentials);
  }

  async function signIn(credentials: Req.Auth.AccountCredentialsRequest): Promise<Rsp.Users.UserAccount> {
    await restore();
    if (!handoffComplete) {
      // 允许用户修复清理失败后重试，但接管标记禁止再次导入。
      await handoff();
    }
    cancelRequests();
    transitionPending = true;
    try {
      const result = await command<Rsp.Users.UserAccount>('login', credentials);
      await cleanup;
      return result;
    } finally {
      transitionPending = false;
      sync();
    }
  }

  async function executeSignOut(skipRemote: boolean): Promise<LogoutResult> {
    cancelRequests();
    transitionPending = true;
    publish({ status: 'anonymous' });
    try {
      const result = await command<LogoutResult>('logout', skipRemote ? { skipRemote: true } : {});
      try {
        await options.legacyCredentials.delete();
        handoffStorageFailed = false;
      } catch {
        handoffStorageFailed = true;
        publish({ status: 'unavailable', reason: 'credential-storage' });
        result.credentialDeletion = 'failed';
      }
      try { await cleanup; } catch { throw new AuthSessionError('cache-cleanup-failed'); }
      return result;
    } finally {
      transitionPending = false;
      sync();
    }
  }

  function signOut(): Promise<LogoutResult> {
    return executeSignOut(false);
  }

  function clearRevokedSession(): Promise<LogoutResult> {
    return executeSignOut(true);
  }

  async function runProtected<T>(
    operation: (request: CloudRequestOptions) => Promise<T>,
    request: CloudRequestOptions = {},
    expectedGeneration = generation,
  ): Promise<T> {
    sync();
    if (expectedGeneration !== generation) throw new AuthSessionError('session-changed');
    if (transitionPending || state.get().status !== 'authenticated') throw new AuthSessionError('not-authenticated');
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (request.signal?.aborted) controller.abort();
    else request.signal?.addEventListener('abort', abort, { once: true });
    activeRequests.add(controller);

    function assertCurrent(): void {
      sync();
      if (controller.signal.aborted) throw new AuthSessionError('operation-cancelled');
      if (generation !== expectedGeneration) throw new AuthSessionError('session-changed');
      if (transitionPending || state.get().status !== 'authenticated') throw new AuthSessionError('not-authenticated');
    }

    try {
      assertCurrent();
      let lease = await waitWithAbort(command<Lease>('lease', { generation: expectedGeneration }), controller.signal);
      assertCurrent();
      try {
        const result = await operation({ ...request, signal: controller.signal, accessToken: lease.accessToken });
        assertCurrent();
        return result;
      } catch (error) {
        if (!isInvalidAccess(error)) throw error;
        assertCurrent();
        lease = await waitWithAbort(command<Lease>('refresh', {
          generation: expectedGeneration, credentialVersion: lease.credentialVersion,
        }), controller.signal);
        assertCurrent();
        const result = await operation({ ...request, signal: controller.signal, accessToken: lease.accessToken });
        assertCurrent();
        return result;
      }
    } finally {
      request.signal?.removeEventListener('abort', abort);
      activeRequests.delete(controller);
    }
  }

  return {
    state, restore, register, signIn, signOut, clearRevokedSession, runProtected,
    getSessionGeneration: () => { sync(); return generation; },
    isAuthenticatedAt: (expected) => { sync(); return expected === generation && state.get().status === 'authenticated'; },
  };
}
