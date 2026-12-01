// 验证前台只是原生认证投影；真正的刷新并发与落盘由 Kotlin 回归验证。
const assert = require('node:assert/strict');
const { afterEach, test } = require('node:test');
const { AuthSessionError } = require('../node_modules/.cache/native-test/app/auth/session.js');
const { apiError, clearHarnessQueryClients, createHarness, deferred, flushMicrotasks } = require('./helpers.cjs');
afterEach(clearHarnessQueryClients);

function scriptedPort(handlers = {}, initial = {}) {
  let snapshot = { generation: 7, credentialVersion: 2, status: 'authenticated', userId: 17, username: 'native-user', ...initial };
  const listeners = new Set();
  const calls = [];
  const publish = (update) => {
    snapshot = { ...snapshot, ...update };
    for (const listener of listeners) listener();
  };
  const native = {
    async configure() {},
    authSnapshot() { return JSON.stringify(snapshot); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    async authCommand(action, encoded) {
      const payload = JSON.parse(encoded);
      calls.push({ action, payload });
      let data = null;
      if (handlers[action]) {
        const result = await handlers[action](payload, publish, () => snapshot);
        if (result?.error) return JSON.stringify({ snapshot, error: result.error });
        data = result;
      } else if (action === 'migrationStatus') {
        data = { takenOver: true, complete: false };
      } else if (action === 'lease' || action === 'refresh') {
        data = { accessToken: `native-access-${snapshot.credentialVersion}`, generation: snapshot.generation, credentialVersion: snapshot.credentialVersion };
      } else if (action === 'register' || action === 'login') {
        data = { userId: 17, username: 'native-user' };
      } else if (action === 'logout') {
        publish({ generation: snapshot.generation + 1, status: 'anonymous' });
        data = { remoteRevocation: 'confirmed', credentialDeletion: 'succeeded', acquisitionClosure: 'succeeded' };
      }
      return JSON.stringify({ snapshot, data });
    },
  };
  return { native, calls, publish };
}

test('登录注册与恢复只走原生命令，公开状态不含凭据', async () => {
  const port = scriptedPort();
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  assert.equal(harness.operations.reads, 0);
  assert.equal(harness.operations.writes, 0);
  assert.deepEqual(harness.auth.state.get(), { status: 'authenticated', userId: 17, username: 'native-user' });
  const input = { username: 'user', password: 'private-password' };
  await harness.auth.register(input);
  await harness.auth.signIn(input);
  assert.equal(port.calls.filter(({ action }) => action === 'login').length, 1);
  assert.equal(port.calls.filter(({ action }) => action === 'register').length, 1);
  assert.equal(JSON.stringify(harness.auth.state.get()).includes('private'), false);
  assert.equal(harness.queryClient.getMutationCache().getAll().length, 0);
});

test('恢复失败后可重新确认身份，并合并同一轮在途恢复', async () => {
  const firstStarted = deferred();
  const firstFinished = deferred();
  let attempts = 0;
  const port = scriptedPort({
    async restore(_payload, publish) {
      attempts += 1;
      if (attempts === 1) {
        firstStarted.resolve();
        await firstFinished.promise;
        publish({ status: 'unavailable', reason: 'network' });
        return { error: { kind: 'network', code: 'request-failed' } };
      }
      publish({ status: 'authenticated', userId: 17, username: 'native-user', reason: null });
      return { userId: 17, username: 'native-user' };
    },
  }, { status: 'restoring' });
  const harness = createHarness({ native: port.native });
  const first = harness.auth.restore();
  const concurrent = harness.auth.restore();
  await firstStarted.promise;
  assert.equal(attempts, 1);
  firstFinished.resolve();
  await Promise.all([first, concurrent]);
  assert.deepEqual(harness.auth.state.get(), { status: 'unavailable', reason: 'network' });
  await harness.auth.restore();
  assert.equal(attempts, 2);
  assert.deepEqual(harness.auth.state.get(), { status: 'authenticated', userId: 17, username: 'native-user' });
});

test('令牌只在单次HTTP选项短引用，明确401交由原生并至多重发一次', async () => {
  const port = scriptedPort({
    refresh(payload, publish) {
      assert.deepEqual(payload, { generation: 7, credentialVersion: 2 });
      publish({ credentialVersion: 3 });
      return { accessToken: 'rotated-native-access', generation: 7, credentialVersion: 3 };
    },
  });
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  const seen = [];
  const result = await harness.auth.runProtected(async (options) => {
    seen.push(options.accessToken);
    if (seen.length === 1) throw apiError(401, 'INVALID_TOKEN');
    return 'ok';
  });
  assert.equal(result, 'ok');
  assert.deepEqual(seen, ['native-access-2', 'rotated-native-access']);
  assert.equal(harness.operations.writes, 0);
  assert.equal(JSON.stringify(harness.auth.state.get()).includes('access'), false);
});

test('403、其他401及网络失败不触发刷新或重试', async () => {
  for (const error of [apiError(403, 'CHANNEL_FORBIDDEN'), apiError(401, 'OTHER'), Object.assign(new Error(), { kind: 'network' })]) {
    const port = scriptedPort();
    const harness = createHarness({ native: port.native });
    await harness.auth.restore();
    let attempts = 0;
    await assert.rejects(harness.auth.runProtected(async () => { attempts += 1; throw error; }), error);
    assert.equal(attempts, 1);
    assert.equal(port.calls.some(({ action }) => action === 'refresh'), false);
  }
});

test('刷新等待者取消后不重发，原生命令自身仍可完成', async () => {
  const started = deferred();
  const rotation = deferred();
  const port = scriptedPort({ refresh() { started.resolve(); return rotation.promise; } });
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  const controller = new AbortController();
  let attempts = 0;
  const request = harness.auth.runProtected(async () => { attempts += 1; throw apiError(401, 'INVALID_TOKEN'); }, { signal: controller.signal });
  const outcome = request.catch((error) => error);
  await started.promise;
  controller.abort();
  assert.equal((await outcome).code, 'operation-cancelled');
  rotation.resolve({ accessToken: 'late-native-access', generation: 7, credentialVersion: 3 });
  await flushMicrotasks();
  assert.equal(attempts, 1);
});

test('原生后台撤权立即中止前台请求，迟到结果不能复活旧代次', async () => {
  const port = scriptedPort();
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  const started = deferred();
  const response = deferred();
  let signal;
  const request = harness.auth.runProtected(async (options) => {
    signal = options.signal;
    started.resolve();
    return response.promise;
  });
  const outcome = request.catch((error) => error);
  await started.promise;
  port.publish({ generation: 8, status: 'anonymous' });
  assert.equal(signal.aborted, true);
  response.resolve('late');
  assert.ok(await outcome instanceof AuthSessionError);
  port.publish({ generation: 7, status: 'authenticated' });
  assert.deepEqual(harness.auth.state.get(), { status: 'anonymous' });
});

test('刷新未知投影为不可用，不再尝试前台操作', async () => {
  const port = scriptedPort({
    refresh(_payload, publish) {
      publish({ status: 'unavailable', reason: 'refresh-indeterminate' });
      return { error: { kind: 'session', code: 'refresh-indeterminate' } };
    },
  });
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  await assert.rejects(harness.auth.runProtected(async () => { throw apiError(401, 'INVALID_TOKEN'); }));
  assert.deepEqual(harness.auth.state.get(), { status: 'unavailable', reason: 'refresh-indeterminate' });
  let called = false;
  await assert.rejects(harness.auth.runProtected(async () => { called = true; }));
  assert.equal(called, false);
  assert.equal(port.calls.filter(({ action }) => action === 'refresh').length, 1);
});

test('接管中断后只清理旧副本，不重新读取或导入旧Token', async () => {
  const port = scriptedPort();
  const harness = createHarness({
    native: port.native,
    secureStore: { async getItemAsync() { throw new Error('不允许读旧副本'); } },
  });
  await harness.auth.restore();
  assert.equal(harness.auth.state.get().status, 'authenticated');
  assert.equal(port.calls.some(({ action }) => action === 'importLegacy'), false);
  assert.equal(harness.operations.reads, 0);
  assert.equal(harness.operations.deletes, 1);
});

test('旧副本删除失败时不completeMigration也不开放前台操作', async () => {
  const port = scriptedPort();
  const harness = createHarness({ native: port.native });
  harness.faults.delete = true;
  await harness.auth.restore();
  assert.deepEqual(harness.auth.state.get(), { status: 'unavailable', reason: 'credential-storage' });
  assert.equal(port.calls.some(({ action }) => action === 'completeMigration'), false);
  await assert.rejects(harness.auth.runProtected(async () => assert.fail('不应执行')));
});

test('首次读取旧记录失败不被当作无凭据完成交接', async () => {
  const port = scriptedPort({ migrationStatus() { return { takenOver: false, complete: false }; } });
  const harness = createHarness({ native: port.native });
  harness.faults.read = true;
  await harness.auth.restore();
  assert.deepEqual(harness.auth.state.get(), { status: 'unavailable', reason: 'credential-storage' });
  assert.equal(port.calls.some(({ action }) => action === 'importLegacy' || action === 'completeMigration'), false);
});

test('退出如实传递采集关闭失败和远端撤销未知', async () => {
  const port = scriptedPort({
    logout(_payload, publish) {
      publish({ generation: 8, status: 'anonymous' });
      return { remoteRevocation: 'unconfirmed', credentialDeletion: 'succeeded', acquisitionClosure: 'failed' };
    },
  });
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  assert.deepEqual(await harness.auth.signOut(), {
    remoteRevocation: 'unconfirmed', credentialDeletion: 'succeeded', acquisitionClosure: 'failed',
  });
  assert.deepEqual(harness.auth.state.get(), { status: 'anonymous' });
});

test('重复快照和lease不重复发布认证状态，真实凭据版本变化只通知一次', async () => {
  const port = scriptedPort();
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  let changes = 0;
  const unsubscribe = harness.auth.state.subscribe(() => { changes += 1; });
  changes = 0;
  await harness.auth.runProtected(async () => 'first');
  await harness.auth.runProtected(async () => 'second');
  harness.auth.isAuthenticatedAt(harness.auth.getSessionGeneration());
  assert.equal(changes, 0);
  port.publish({ credentialVersion: 3 });
  port.publish({ credentialVersion: 3 });
  assert.equal(changes, 1);
  unsubscribe();
});

test('clearRevokedSession 传入 skipRemote 并清理代次缓存、取消在途请求且不发远端登出', async () => {
  const port = scriptedPort({
    logout(payload, publish, getSnapshot) {
      assert.deepEqual(payload, { skipRemote: true });
      publish({ generation: getSnapshot().generation + 1, status: 'anonymous' });
      return { remoteRevocation: 'not-attempted', credentialDeletion: 'succeeded', acquisitionClosure: 'succeeded' };
    },
  });
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  const oldGen = harness.auth.getSessionGeneration();
  const cachedKey = ['server', harness.scope.serviceRoot, harness.scope.channel, oldGen, 'avatar'];
  harness.queryClient.setQueryData(cachedKey, 'data:image/jpeg;base64,AAAA');

  const started = deferred();
  const pending = deferred();
  let aborted = false;
  const inFlight = harness.auth.runProtected(async ({ signal }) => {
    signal.addEventListener('abort', () => { aborted = true; });
    started.resolve();
    return pending.promise;
  });
  const inFlightError = inFlight.catch((error) => error);
  await started.promise;

  const result = await harness.auth.clearRevokedSession();
  assert.deepEqual(result, {
    remoteRevocation: 'not-attempted',
    credentialDeletion: 'succeeded',
    acquisitionClosure: 'succeeded',
  });
  assert.equal(aborted, true);
  assert.deepEqual(harness.auth.state.get(), { status: 'anonymous' });
  assert.equal(harness.queryClient.getQueryData(cachedKey), undefined);
  pending.resolve('late');
  assert.ok((await inFlightError) instanceof AuthSessionError);
});

test('401 INVALID_CREDENTIALS 不会触发令牌刷新，也不清除当前有效会话', async () => {
  const port = scriptedPort();
  const harness = createHarness({ native: port.native });
  await harness.auth.restore();
  const invalidCredentials = apiError(401, 'INVALID_CREDENTIALS');
  let attempts = 0;
  await assert.rejects(
    harness.auth.runProtected(async () => {
      attempts += 1;
      throw invalidCredentials;
    }),
    invalidCredentials,
  );
  assert.equal(attempts, 1);
  assert.equal(port.calls.some(({ action }) => action === 'refresh'), false);
  assert.deepEqual(harness.auth.state.get(), { status: 'authenticated', userId: 17, username: 'native-user' });
});
