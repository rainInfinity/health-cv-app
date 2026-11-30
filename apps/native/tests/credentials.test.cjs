// 旧 SecureStore 适配器只有读取和删除能力，永不写入新令牌。
const assert = require('node:assert/strict');
const test = require('node:test');
const { CredentialStorageError, createLegacyCredentialStore } =
  require('../node_modules/.cache/native-test/app/auth/credentials.js');
const { createAuthScope, createCredentialStorageKey } =
  require('../node_modules/.cache/native-test/app/auth/scope.js');

test('旧凭据按服务和渠道分区且不暴露可写入口', async () => {
  const scope = createAuthScope('https://service.example/', 'android-cn');
  const pair = { accessToken: 'legacy-access', refreshToken: 'legacy-refresh' };
  const entries = new Map([[createCredentialStorageKey(scope), JSON.stringify(pair)]]);
  const port = {
    async getItemAsync(key) { return entries.get(key) ?? null; },
    async deleteItemAsync(key) { entries.delete(key); },
  };
  const legacy = createLegacyCredentialStore(scope, port);
  assert.equal('write' in legacy, false);
  assert.deepEqual(await legacy.read(), pair);
  assert.equal(await createLegacyCredentialStore(createAuthScope('https://other.example', 'android-cn'), port).read(), null);
  assert.equal(await createLegacyCredentialStore(createAuthScope('https://service.example', 'other'), port).read(), null);
  await legacy.delete();
  assert.equal(entries.size, 0);
});

test('损坏或读取失败不被解释成没有旧凭据，错误不泄露底层内容', async () => {
  const scope = createAuthScope('https://service.example', 'android-cn');
  for (const getItemAsync of [
    async () => { throw new Error('private-native-details'); },
    async () => '{broken',
    async () => JSON.stringify({ accessToken: 'only-one' }),
  ]) {
    const legacy = createLegacyCredentialStore(scope, { getItemAsync, async deleteItemAsync() {} });
    await assert.rejects(legacy.read(), (error) =>
      error instanceof CredentialStorageError && !error.message.includes('private-native-details'));
  }
  const legacy = createLegacyCredentialStore(scope, {
    async getItemAsync() { return null; },
    async deleteItemAsync() { throw new Error('private-native-details'); },
  });
  await assert.rejects(legacy.delete(), CredentialStorageError);
});
