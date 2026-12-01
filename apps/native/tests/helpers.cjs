// 为 Native 认证、凭据和查询行为测试提供隔离依赖。

const {
  createLegacyCredentialStore,
} = require('../node_modules/.cache/native-test/app/auth/credentials.js');
const {
  createAuthScope,
} = require('../node_modules/.cache/native-test/app/auth/scope.js');
const {
  createAuthSessionManager,
} = require('../node_modules/.cache/native-test/app/auth/session.js');
const {
  createAppQueryClient,
} = require('../node_modules/.cache/native-test/app/query/client.js');
const queryClients = new Set();

function deferred() {
  return Promise.withResolvers();
}

function apiError(status, code) {
  return Object.assign(new Error('测试 API 错误'), {
    kind: 'api',
    status,
    code,
    requestId: 'test-request-id',
  });
}

function tokens(accessToken = 'access-old', refreshToken = 'refresh-old') {
  return { accessToken, refreshToken };
}

function createHarness({ scope: suppliedScope, client: clientOverrides = {}, secureStore: storeOverrides = {}, native: nativeOverrides = {} } = {}) {
  const scope = suppliedScope ?? createAuthScope('https://service.example', 'android-cn');
  const entries = new Map();
  const operations = { reads: 0, writes: 0, deletes: 0 };
  const faults = { read: false, write: false, delete: false };
  const secureStore = {
    async getItemAsync(key) {
      operations.reads += 1;
      if (faults.read) throw new Error('secure storage read failed');
      return entries.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      operations.writes += 1;
      if (faults.write) throw new Error('secure storage write failed');
      entries.set(key, value);
    },
    async deleteItemAsync(key) {
      operations.deletes += 1;
      if (faults.delete) throw new Error('secure storage delete failed');
      entries.delete(key);
    },
    ...storeOverrides,
  };
  const legacyCredentials = createLegacyCredentialStore(scope, secureStore);
  const account = { userId: 17, username: 'test-user' };
  const client = {
    auth: {
      async register() {
        return account;
      },
      async login() {
        return tokens('access-login', 'refresh-login');
      },
      async refresh() {
        return tokens('access-new', 'refresh-new');
      },
      async logout() {
        return null;
      },
      ...clientOverrides.auth,
    },
    users: {
      async getMe() {
        return account;
      },
      async getProfile() {
        return { name: '现有资料', heightCm: '170.00' };
      },
      async updateProfile(profile) {
        return { name: '更新后资料', ...profile, heightCm: '170.00' };
      },
      async changeUsername(payload) {
        return { userId: account.userId, username: payload.username };
      },
      async changePassword() {
        return null;
      },
      async uploadAvatar() {
        return { avatarUrl: `/api/v1/${scope.channel}/users/me/avatar` };
      },
      async getAvatar() {
        return {
          body: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }),
          contentType: 'image/jpeg',
          contentDisposition: null,
        };
      },
      async deleteAvatar() {
        return null;
      },
      ...clientOverrides.users,
    },
    models: {
      async list() {
        return { items: [], total: 0, offset: 0, limit: 20 };
      },
      ...clientOverrides.models,
    },
    tasks: {
      async list() {
        return { items: [], total: 0, offset: 0, limit: 20 };
      },
      async getById(taskId) {
        return { taskId, status: 'DRAFT' };
      },
      ...clientOverrides.tasks,
    },
    feedbacks: {
      async create(payload) {
        return {
          feedbackId: 1,
          category: payload.category,
          content: payload.content,
          contact: payload.contact ?? null,
          appVersion: payload.appVersion ?? null,
          channel: scope.channel,
          createdAt: '2026-11-30 10:00:00',
          reply: null,
        };
      },
      async list(query = {}) {
        return { items: [], total: 0, offset: query.offset ?? 0, limit: query.limit ?? 20 };
      },
      ...clientOverrides.feedbacks,
    },
  };
  // 此端口只为前台查询测试提供原生协议夹具；刷新竞争由真实 Kotlin broker 测试覆盖。
  let nativeTokens = null;
  let takenOver = false;
  let migrationComplete = false;
  let snapshot = { generation: 0, credentialVersion: 0, status: 'restoring' };
  const listeners = new Set();
  const nativeCalls = [];
  const accessTokenSource = { current: null };
  const notify = () => { for (const listener of listeners) listener(); };
  const identity = async () => {
    if (!nativeTokens) { snapshot.status = 'anonymous'; notify(); return null; }
    const result = await client.users.getMe({ signal: new AbortController().signal });
    snapshot = { ...snapshot, ...result, status: migrationComplete ? 'authenticated' : 'unavailable' };
    notify();
    return result;
  };
  const native = {
    async configure() {},
    authSnapshot() { return JSON.stringify(snapshot); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async authCommand(action, encoded) {
      const payload = JSON.parse(encoded);
      nativeCalls.push({ action, payload });
      let data = null;
      try {
        if (action === 'migrationStatus') {
          if (payload.beginCleanup) migrationComplete = false;
          data = { takenOver, complete: migrationComplete };
        } else if (action === 'importLegacy') {
          nativeTokens = { ...payload };
          takenOver = true;
          snapshot.credentialVersion += 1;
          data = await identity();
        } else if (action === 'completeMigration') {
          takenOver = true;
          migrationComplete = true;
          data = await identity();
        } else if (action === 'restore') {
          data = snapshot.status === 'authenticated' ? account : await identity();
        } else if (action === 'register') {
          data = await client.auth.register(payload);
        } else if (action === 'login') {
          snapshot = { generation: snapshot.generation + 1, credentialVersion: snapshot.credentialVersion, status: 'restoring' };
          notify();
          nativeTokens = await client.auth.login(payload);
          snapshot.credentialVersion += 1;
          data = await identity();
        } else if (action === 'lease' || action === 'refresh') {
          if (payload.generation !== snapshot.generation) throw Object.assign(new Error(), { code: 'session-changed' });
          if (action === 'refresh' && payload.credentialVersion === snapshot.credentialVersion) {
            nativeTokens = await client.auth.refresh(nativeTokens.refreshToken);
            snapshot.credentialVersion += 1;
          }
          accessTokenSource.current = nativeTokens.accessToken;
          data = { accessToken: nativeTokens.accessToken, generation: snapshot.generation, credentialVersion: snapshot.credentialVersion };
        } else if (action === 'logout') {
          const previous = nativeTokens;
          nativeTokens = null;
          accessTokenSource.current = null;
          snapshot = { generation: snapshot.generation + 1, credentialVersion: snapshot.credentialVersion, status: 'anonymous' };
          notify();
          let remoteRevocation = payload?.skipRemote || !previous ? 'not-attempted' : 'confirmed';
          if (previous && !payload?.skipRemote) try { await client.auth.logout(previous.refreshToken); } catch { remoteRevocation = 'unconfirmed'; }
          data = { remoteRevocation, credentialDeletion: 'succeeded', acquisitionClosure: 'succeeded' };
        }
        return JSON.stringify({ snapshot, data });
      } catch (error) {
        if (error.kind === 'network' || error.kind === 'timeout') {
          snapshot = { ...snapshot, status: 'unavailable', reason: 'network' };
        }
        notify();
        return JSON.stringify({ snapshot, error: { kind: error.kind ?? 'session', code: error.code ?? 'request-failed', status: error.status } });
      }
    },
    ...nativeOverrides,
  };
  // 仅测试夹具允许播种旧记录；生产适配器没有 write API。
  const credentials = {
    async write(pair) {
      await secureStore.setItemAsync(require('../node_modules/.cache/native-test/app/auth/scope.js').createCredentialStorageKey(scope), JSON.stringify(pair));
    },
    async read() { return takenOver ? nativeTokens : legacyCredentials.read(); },
    async delete() { return legacyCredentials.delete(); },
  };
  const queryClient = createAppQueryClient();
  queryClients.add(queryClient);
  const auth = createAuthSessionManager({ native, scope, legacyCredentials, queryClient });

  return { scope, entries, operations, faults, secureStore, credentials, legacyCredentials, client, native, nativeCalls, accessTokenSource, queryClient, auth };
}

/** 清理测试创建的查询客户端及其回收定时器。 */
function clearHarnessQueryClients() {
  for (const queryClient of queryClients) queryClient.clear();
  queryClients.clear();
}
async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

module.exports = { apiError, clearHarnessQueryClients, createHarness, deferred, flushMicrotasks, tokens };
