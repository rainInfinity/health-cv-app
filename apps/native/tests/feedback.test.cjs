// 验证意见反馈表单校验、北京时间展示、安全错误映射及历史分页控制器行为。

const assert = require('node:assert/strict');
const test = require('node:test');

const {
  DEFAULT_FEEDBACK_CATEGORY,
  MAX_FEEDBACK_LENGTH,
  formatFeedbackTimestamp,
  isValidFeedbackEmail,
  mapFeedbackSubmitError,
  mergeFeedbackPages,
  normalizeFeedbackCategory,
  prependCreatedFeedback,
  validateFeedbackForm,
} = require('../node_modules/.cache/native-test/pages/user/FeedbackScreen/feedbackValidation.js');
const {
  createFeedbackHistoryController,
} = require('../node_modules/.cache/native-test/pages/user/FeedbackScreen/feedbackHistoryController.js');
const { deferred } = require('./helpers.cjs');

function makeItem(feedbackId, overrides = {}) {
  return {
    feedbackId,
    category: 'suggestion',
    content: `反馈内容 #${feedbackId}`,
    contact: null,
    appVersion: '1.0.3',
    channel: 'android-cn',
    createdAt: '2026-11-30 09:15:30',
    reply: null,
    ...overrides,
  };
}

test('反馈分类默认功能建议，非法值回退默认分类', () => {
  assert.equal(DEFAULT_FEEDBACK_CATEGORY, 'suggestion');
  assert.equal(normalizeFeedbackCategory('problem'), 'problem');
  assert.equal(normalizeFeedbackCategory('other'), 'other');
  assert.equal(normalizeFeedbackCategory('unknown'), 'suggestion');
  assert.equal(normalizeFeedbackCategory(null), 'suggestion');
});

test('联系邮箱为空合法、非空校验格式，正文拦截全空白和超 500 字', () => {
  assert.equal(isValidFeedbackEmail(''), true);
  assert.equal(isValidFeedbackEmail('   '), true);
  assert.equal(isValidFeedbackEmail('user@example.com'), true);
  assert.equal(isValidFeedbackEmail('invalid-email'), false);
  assert.equal(isValidFeedbackEmail('a@b'), false);

  assert.deepEqual(
    validateFeedbackForm({ category: 'problem', contact: 'bad@', content: '有效内容' }),
    { valid: false, field: 'contact' },
  );
  assert.deepEqual(
    validateFeedbackForm({ category: 'problem', contact: '', content: '   ' }),
    { valid: false, field: 'content' },
  );
  assert.deepEqual(
    validateFeedbackForm({
      category: 'suggestion',
      contact: '',
      content: 'a'.repeat(MAX_FEEDBACK_LENGTH + 1),
    }),
    { valid: false, field: 'content' },
  );
  assert.deepEqual(
    validateFeedbackForm({
      category: 'problem',
      contact: '  ok@example.com  ',
      content: '  测试提交  ',
    }),
    {
      valid: true,
      payload: {
        category: 'problem',
        content: '测试提交',
        contact: 'ok@example.com',
      },
    },
  );
  assert.deepEqual(
    validateFeedbackForm({
      category: 'other',
      contact: '   ',
      content: '仅正文',
    }),
    {
      valid: true,
      payload: {
        category: 'other',
        content: '仅正文',
        contact: null,
      },
    },
  );
});

test('北京时间原字符串按 UTC+8 格式化为 YYYY-MM-DD HH:mm，不受设备时区影响', () => {
  const originalTz = process.env.TZ;
  try {
    for (const tz of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
      process.env.TZ = tz;
      assert.equal(formatFeedbackTimestamp('2026-11-30 00:05:59'), '2026-11-30 00:05');
      assert.equal(formatFeedbackTimestamp('2026-10-31 23:59:00'), '2026-10-31 23:59');
    }
  } finally {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  }
});

test('反馈合并与置顶均按 feedbackId 去重', () => {
  const page1 = [makeItem(10), makeItem(9)];
  const page2 = [makeItem(9), makeItem(8)];
  assert.deepEqual(
    mergeFeedbackPages(page1, page2).map((item) => item.feedbackId),
    [10, 9, 8],
  );
  const created = makeItem(11);
  assert.deepEqual(
    prependCreatedFeedback(page1, created).map((item) => item.feedbackId),
    [11, 10, 9],
  );
  assert.deepEqual(
    prependCreatedFeedback([created, ...page1], created).map((item) => item.feedbackId),
    [11, 10, 9],
  );
});

test('提交错误映射只输出安全错误键', () => {
  assert.equal(mapFeedbackSubmitError({ kind: 'network' }), 'network');
  assert.equal(mapFeedbackSubmitError({ kind: 'timeout' }), 'network');
  assert.equal(mapFeedbackSubmitError({ kind: 'api', status: 422, code: 'INVALID_INPUT' }), 'invalidInput');
  assert.equal(mapFeedbackSubmitError({ kind: 'api', status: 429, code: 'RATE_LIMITED' }), 'rateLimited');
  assert.equal(mapFeedbackSubmitError({ kind: 'api', status: 401, code: 'INVALID_TOKEN' }), 'unauthenticated');
  assert.equal(mapFeedbackSubmitError({ code: 'session-expired' }), 'unauthenticated');
  assert.equal(mapFeedbackSubmitError(new Error('敏感内部错误')), 'generic');
});

test('历史反馈默认收起不请求，首次展开分页拉取、去重追加、提交置顶并支持重试', async () => {
  const calls = [];
  let failNext = false;
  let authenticated = true;
  const controller = createFeedbackHistoryController(
    {
      isAuthenticated: () => authenticated,
      async fetchPage({ offset, limit }) {
        calls.push({ offset, limit });
        if (failNext) {
          failNext = false;
          throw new Error('network failed');
        }
        if (offset === 0) {
          return {
            items: [makeItem(20), makeItem(19)],
            total: 3,
            offset: 0,
            limit,
          };
        }
        return {
          // 刻意制造与第一页重叠的 19，验证按 feedbackId 去重。
          items: [makeItem(19), makeItem(18)],
          total: 3,
          offset,
          limit,
        };
      },
    },
    2,
  );

  // 默认收起且零请求。
  assert.equal(controller.getState().expanded, false);
  assert.equal(calls.length, 0);

  // 首次展开失败后支持重试。
  failNext = true;
  await controller.toggleExpanded();
  assert.equal(controller.getState().expanded, true);
  assert.equal(controller.getState().error, true);
  assert.equal(controller.getState().hasLoaded, false);

  await controller.retry();
  assert.equal(controller.getState().error, false);
  assert.equal(controller.getState().hasLoaded, true);
  assert.equal(controller.getState().total, 3);
  assert.deepEqual(controller.getState().items.map((item) => item.feedbackId), [20, 19]);

  // 提交新反馈置顶并递增总数与偏移。
  controller.prependCreated(makeItem(21));
  assert.equal(controller.getState().total, 4);
  assert.deepEqual(controller.getState().items.map((item) => item.feedbackId), [21, 20, 19]);

  // 加载更多按 feedbackId 去重追加，且全部加载后不再发起多余请求。
  await controller.loadMore();
  assert.deepEqual(controller.getState().items.map((item) => item.feedbackId), [21, 20, 19, 18]);
  assert.equal(calls.length, 3);
  assert.equal(calls[2].offset, 3);

  await controller.loadMore();
  assert.equal(calls.length, 3);

  // 收起再展开保留已加载数据，不重复请求。
  await controller.toggleExpanded();
  assert.equal(controller.getState().expanded, false);
  await controller.toggleExpanded();
  assert.equal(controller.getState().expanded, true);
  assert.equal(calls.length, 3);
});

test('退出登录立即清空历史并阻断在途迟到响应写回', async () => {
  const pending = deferred();
  let authenticated = true;
  const controller = createFeedbackHistoryController(
    {
      isAuthenticated: () => authenticated,
      fetchPage: () => pending.promise,
    },
    10,
  );

  const expandPromise = controller.toggleExpanded();
  assert.equal(controller.getState().loading, true);

  authenticated = false;
  controller.reset();
  assert.equal(controller.getState().expanded, false);
  assert.equal(controller.getState().loading, false);
  assert.deepEqual(controller.getState().items, []);
  assert.equal(controller.getState().total, null);

  pending.resolve({
    items: [makeItem(99)],
    total: 1,
    offset: 0,
    limit: 10,
  });
  await expandPromise;

  assert.deepEqual(controller.getState().items, []);
  assert.equal(controller.getState().total, null);
  assert.equal(controller.getState().hasLoaded, false);
});
