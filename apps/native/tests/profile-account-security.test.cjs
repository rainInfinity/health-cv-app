// 验证修改账号／修改密码表单校验、头像体积限制与服务端错误安全分类。

const assert = require('node:assert/strict');
const test = require('node:test');

const {
  MAX_AVATAR_FILE_BYTES,
  classifyAccountSecurityError,
  isAvatarInvalidInputError,
  isAvatarSizeAllowed,
  validateChangePasswordForm,
  validateChangeUsernameForm,
} = require('../node_modules/.cache/native-test/pages/user/ProfileAccountScreen/accountSecurityValidation.js');

test('修改账号本地校验拦截空值、当前账号不匹配、超长及与原账号相同', () => {
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: '   ',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: 'member-2',
    }),
    'currentUsernameRequired',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'wrong-user',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: 'member-2',
    }),
    'currentUsernameMismatch',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'member-1',
      expectedUsername: 'member-1',
      currentPassword: '',
      newUsername: 'member-2',
    }),
    'currentPasswordRequired',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'member-1',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: '   ',
    }),
    'newUsernameRequired',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'member-1',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: 'a'.repeat(151),
    }),
    'newUsernameTooLong',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'member-1',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: ' member-1 ',
    }),
    'newUsernameUnchanged',
  );
  assert.equal(
    validateChangeUsernameForm({
      currentUsername: 'member-1',
      expectedUsername: 'member-1',
      currentPassword: 'old-password',
      newUsername: 'member-2',
    }),
    null,
  );
});

test('修改密码本地校验拦截空密码、与旧密码相同及确认密码不一致', () => {
  assert.equal(
    validateChangePasswordForm({ currentPassword: '', newPassword: 'new-1', confirmPassword: 'new-1' }),
    'currentPasswordRequired',
  );
  assert.equal(
    validateChangePasswordForm({ currentPassword: 'old-1', newPassword: '', confirmPassword: '' }),
    'newPasswordRequired',
  );
  assert.equal(
    validateChangePasswordForm({ currentPassword: 'old-1', newPassword: 'old-1', confirmPassword: 'old-1' }),
    'newPasswordSameAsCurrent',
  );
  assert.equal(
    validateChangePasswordForm({ currentPassword: 'old-1', newPassword: 'new-1', confirmPassword: '' }),
    'confirmPasswordRequired',
  );
  assert.equal(
    validateChangePasswordForm({ currentPassword: 'old-1', newPassword: 'new-1', confirmPassword: 'new-2' }),
    'confirmPasswordMismatch',
  );
  assert.equal(
    validateChangePasswordForm({ currentPassword: 'old-1', newPassword: 'new-1', confirmPassword: 'new-1' }),
    null,
  );
});

test('服务端安全错误精确区分 401/409/422/429 与网络异常', () => {
  assert.equal(
    classifyAccountSecurityError({ kind: 'api', status: 401, code: 'INVALID_CREDENTIALS' }),
    'securityErrorInvalidCredentials',
  );
  assert.equal(
    classifyAccountSecurityError({ kind: 'api', status: 409, code: 'USERNAME_EXISTS' }),
    'securityErrorUsernameExists',
  );
  assert.equal(
    classifyAccountSecurityError({ kind: 'api', status: 422, code: 'INVALID_INPUT' }),
    'securityErrorInvalidInput',
  );
  assert.equal(
    classifyAccountSecurityError({ kind: 'api', status: 429, code: 'RATE_LIMITED' }),
    'securityErrorRateLimited',
  );
  assert.equal(
    classifyAccountSecurityError({ kind: 'network' }),
    'securityErrorNetwork',
  );
  assert.equal(
    classifyAccountSecurityError({ kind: 'timeout' }),
    'securityErrorNetwork',
  );
  assert.equal(
    classifyAccountSecurityError(new Error('unexpected')),
    'securityErrorGeneric',
  );
});

test('自定义头像体积校验限制在 5 MiB 以内，并准确识别 422 拒绝', () => {
  assert.equal(isAvatarSizeAllowed(null), true);
  assert.equal(isAvatarSizeAllowed(1024), true);
  assert.equal(isAvatarSizeAllowed(MAX_AVATAR_FILE_BYTES), true);
  assert.equal(isAvatarSizeAllowed(MAX_AVATAR_FILE_BYTES + 1), false);
  assert.equal(isAvatarSizeAllowed(0), false);
  assert.equal(isAvatarInvalidInputError({ kind: 'api', status: 422, code: 'INVALID_INPUT' }), true);
  assert.equal(isAvatarInvalidInputError({ kind: 'api', status: 500, code: 'INTERNAL_ERROR' }), false);
});
