// 验证健康资料草稿初始化（缺键默认「不清楚」）、差量 PATCH 构造与三态病史删除键。

const assert = require('node:assert/strict');
const test = require('node:test');

const {
  createProfileHealthDraft,
  createProfilePatch,
  hasProfilePatchChanges,
  splitDecimalForWheel,
  toHistoryAnswer,
} = require('../node_modules/.cache/native-test/pages/user/ProfileHealthScreen/profilePatch.js');

test('服务端缺键或 historyJson 为空时默认映射为「不清楚」，不会隐式写入 false', () => {
  assert.equal(toHistoryAnswer(true), 'true');
  assert.equal(toHistoryAnswer(false), 'false');
  assert.equal(toHistoryAnswer(undefined), 'unknown');

  const initial = {
    name: '小安',
    gender: 1,
    birthDate: '1992-06-15',
    heightCm: '172.00',
    weightKg: '65.50',
    medicalHistory: null,
    historyJson: {
      isDiabetic: false,
      extraServerTag: 'keep-me',
    },
  };

  const draft = createProfileHealthDraft(initial);
  assert.equal(draft.isHypertensive, 'unknown');
  assert.equal(draft.isDiabetic, 'false');

  // 仅修改身高时，不提交未修改字段，也不把缺席的 isHypertensive 写入 false。
  const patch = createProfilePatch({ ...draft, heightCm: '175.5' }, initial);
  assert.deepEqual(patch, { heightCm: '175.5' });
  assert.equal(hasProfilePatchChanges(patch), true);

  // 未改动任何字段或仅小数末尾零格式不同，不产生差量。
  const sameNumericPatch = createProfilePatch({ ...draft, heightCm: '172.0', weightKg: '65.5' }, initial);
  assert.deepEqual(sameNumericPatch, {});
  assert.equal(hasProfilePatchChanges(sameNumericPatch), false);
});

test('清空性别发 0、清空可空字段发 null、病史改为不清楚发单键 null 并保留另一病史', () => {
  const initial = {
    name: '小安',
    gender: 2,
    birthDate: '1995-03-20',
    heightCm: '165.00',
    weightKg: '54.20',
    medicalHistory: '轻微过敏',
    historyJson: {
      isHypertensive: true,
      isDiabetic: false,
      customNote: 'server-only',
    },
  };

  const draft = createProfileHealthDraft(initial);
  const patch = createProfilePatch(
    {
      ...draft,
      gender: 0,
      birthDate: null,
      medicalHistory: '   ',
      isDiabetic: 'unknown',
    },
    initial,
  );

  assert.deepEqual(patch, {
    gender: 0,
    birthDate: null,
    medicalHistory: null,
    historyJson: {
      isDiabetic: null,
    },
  });
  assert.equal('isHypertensive' in patch.historyJson, false);
});

test('双列滚轮拆分正确处理空值、边界裁剪与小数四舍五入', () => {
  assert.deepEqual(splitDecimalForWheel(null, 100, 230, 170), { whole: '170', decimal: '0' });
  assert.deepEqual(splitDecimalForWheel('172.50', 100, 230, 170), { whole: '172', decimal: '5' });
  assert.deepEqual(splitDecimalForWheel('65.25', 25, 200, 60), { whole: '65', decimal: '3' });
  assert.deepEqual(splitDecimalForWheel('300.0', 100, 230, 170), { whole: '230', decimal: '0' });
});
