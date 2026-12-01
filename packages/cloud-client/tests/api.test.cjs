const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { test } = require('node:test');
const axios = require('axios');
const {
  CloudClientError,
  createCloudClient,
} = require('../node_modules/.cache/cloud-client-test/index.js');

axios.defaults.adapter = 'fetch';

/** 启动只监听回环地址的本地 API 测试服务。 */
async function startServer(handler) {
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

/** 关闭测试服务并主动释放仍保持打开的本地连接。 */
function closeServer(server) {
  server.closeAllConnections();
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

/** 返回符合 API 包装格式的 JSON 正文。 */
function sendJson(response, status, body, headers = {}) {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(JSON.stringify(body));
}

/** 读取测试服务收到的请求正文。 */
async function readRequestBody(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
  }
  return body;
}

test('保留合法的 null 业务数据', async (t) => {
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'POST');
    assert.equal(request.url, '/api/v1/ios-cn/auth/logout');
    assert.equal(request.headers.authorization, undefined);
    sendJson(response, 200, { code: 'OK', message: '', data: null });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => null,
  });

  assert.equal(await client.auth.logout('refresh-token'), null);
});

test('拒绝非 JSON 和缺少业务数据的成功响应', async (t) => {
  let requestCount = 0;
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    requestCount += 1;

    if (requestCount === 1) {
      response.writeHead(200, {
        'content-type': 'text/html',
        'x-request-id': 'html-request-id',
      });
      response.end('<html>gateway failure</html>');
      return;
    }

    response.writeHead(200, {
      'content-type': 'application/json',
      'x-request-id': 'broken-envelope-id',
    });
    response.end(JSON.stringify({ code: 'OK', message: 'missing data' }));
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });

  await assert.rejects(() => client.users.getMe(), (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'protocol');
    assert.equal(error.status, 200);
    assert.equal(error.requestId, 'html-request-id');
    assert.equal(error.message.includes('gateway failure'), false);
    return true;
  });

  await assert.rejects(() => client.users.getMe(), (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'protocol');
    assert.equal(error.status, 200);
    assert.equal(error.requestId, 'broken-envelope-id');
    return true;
  });
  assert.equal(requestCount, 2);
});

test('保留 HTTP 状态、业务码、请求标识和 Retry-After 且不泄露请求载荷', async (t) => {
  const { server, baseUrl } = await startServer(async (request, response) => {
    const credentials = JSON.parse(await readRequestBody(request));
    const isUnknownCode = credentials.username === 'unknown-code';

    sendJson(
      response,
      isUnknownCode ? 422 : 401,
      {
        code: isUnknownCode ? 'FUTURE_BUSINESS_CODE' : 'INVALID_CREDENTIALS',
        message: 'safe server message',
        data: null,
        ...(isUnknownCode ? {} : { requestId: 'body-request-id' }),
      },
      {
        'x-request-id': 'header-request-id',
        'retry-after': isUnknownCode ? '17' : '11',
      },
    );
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => null,
  });

  await assert.rejects(
    () => client.auth.login({ username: 'known-user', password: 'sensitive-password' }),
    (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 401);
      assert.equal(error.code, 'INVALID_CREDENTIALS');
      assert.equal(error.requestId, 'body-request-id');
      assert.equal(error.retryAfter, '11');
      assert.equal(error.config, undefined);
      assert.equal(error.response, undefined);
      assert.equal(error.cause, undefined);
      assert.equal(Object.values(error).join(' ').includes('sensitive-password'), false);
      return true;
    },
  );

  await assert.rejects(
    () => client.auth.login({ username: 'unknown-code', password: 'sensitive-password' }),
    (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 422);
      assert.equal(error.code, 'FUTURE_BUSINESS_CODE');
      assert.equal(error.requestId, 'header-request-id');
      assert.equal(error.retryAfter, '17');
      return true;
    },
  );
});

test('资料 PATCH 只发送允许字段并保留 null 与 false', async (t) => {
  let sentBody = '';
  const profile = {
    name: '更新姓名',
    gender: 0,
    birthDate: null,
    heightCm: '168.50',
    weightKg: null,
    medicalHistory: null,
    historyJson: { isDiabetic: false, isHypertensive: null },
  };
  const { server, baseUrl } = await startServer(async (request, response) => {
    assert.equal(request.method, 'PATCH');
    assert.equal(request.url, '/api/v1/ios-cn/users/me/profile');
    sentBody = await readRequestBody(request);
    sendJson(response, 200, { code: 'OK', data: profile });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });

  const result = await client.users.updateProfile({
    name: '更新姓名',
    gender: 0,
    birthDate: null,
    heightCm: '168.50',
    historyJson: {
      isDiabetic: false,
      isHypertensive: null,
      unapproved_key: 'must not be sent',
    },
    userId: 999,
    password: 'must not be sent',
  });

  assert.deepEqual(result, profile);
  assert.deepEqual(JSON.parse(sentBody), {
    name: '更新姓名',
    gender: 0,
    birthDate: null,
    heightCm: '168.50',
    historyJson: { isDiabetic: false, isHypertensive: null },
  });
});

test('资料与失败任务保留原始值、时间、状态和示例标识', async (t) => {
  const profile = {
    name: null,
    gender: 0,
    birthDate: '1994-02-11',
    heightCm: '168.50',
    weightKg: null,
    medicalHistory: null,
    historyJson: { isDiabetic: false, vendor_extension: { source_key: 'unchanged' } },
  };
  const failedTask = {
    taskId: 42,
    modelId: 7,
    modelCode: 'example-model',
    modelName: '示例模型',
    versionId: 3,
    version: '1.0',
    status: 'FAILED',
    isExample: true,
    createdAt: '2026-10-19 08:12:13',
    submittedAt: '2026-10-19 08:13:00',
    startedAt: '2026-10-19 08:13:02',
    finishedAt: '2026-10-19 08:14:20',
    failureCode: 'PROCESSING_FAILED',
    failureMessage: '安全失败摘要',
    qualityFailure: null,
    measurement: null,
  };
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    if (request.url === '/api/v1/ios-cn/users/me/profile') {
      sendJson(response, 200, { code: 'OK', data: profile });
      return;
    }
    if (request.url === '/api/v1/ios-cn/tasks/42') {
      sendJson(response, 200, { code: 'OK', data: failedTask });
      return;
    }
    response.writeHead(404);
    response.end();
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });

  const returnedProfile = await client.users.getProfile();
  const returnedTask = await client.tasks.getById(42);

  assert.deepEqual(returnedProfile, profile);
  assert.equal(returnedProfile.heightCm, '168.50');
  assert.deepEqual(returnedProfile.historyJson, {
    isDiabetic: false,
    vendor_extension: { source_key: 'unchanged' },
  });
  assert.deepEqual(returnedTask, failedTask);
  assert.equal(returnedTask.status, 'FAILED');
  assert.equal(returnedTask.isExample, true);
  assert.equal(returnedTask.createdAt, '2026-10-19 08:12:13');
  assert.equal(Object.hasOwn(returnedTask, 'result'), false);
  assert.equal(returnedTask.measurement, null);
});

test('任务详情支持后端质量拒绝判别联合', async (t) => {
  const task = {
    taskId: 42,
    modelId: 7,
    modelCode: 'example-model',
    modelName: '示例模型',
    versionId: 3,
    version: '1.0',
    status: 'FAILED',
    isExample: false,
    createdAt: '2026-10-19 08:12:13',
    submittedAt: '2026-10-19 08:13:00',
    startedAt: '2026-10-19 08:13:02',
    finishedAt: '2026-10-19 08:14:20',
  };
  const qualityFailures = [
    { reason: 'LOW_SCORE', details: { score: 61.25, threshold: 70 } },
    { reason: 'NO_VALID_SIGNAL', details: null },
    null,
  ];
  let nextFailure = 0;
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    if (request.url === '/api/v1/ios-cn/tasks/42') {
      sendJson(response, 200, {
        code: 'OK',
        data: { ...task, qualityFailure: qualityFailures[nextFailure++] },
      });
      return;
    }
    response.writeHead(404);
    response.end();
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });

  const lowScore = await client.tasks.getById(42);
  const noValidSignal = await client.tasks.getById(42);
  const ordinaryFailure = await client.tasks.getById(42);

  assert.deepEqual(lowScore.qualityFailure, {
    reason: 'LOW_SCORE',
    details: { score: 61.25, threshold: 70 },
  });
  assert.deepEqual(noValidSignal.qualityFailure, {
    reason: 'NO_VALID_SIGNAL',
    details: null,
  });
  assert.equal(ordinaryFailure.status, 'FAILED');
  assert.equal(ordinaryFailure.qualityFailure, null);
});

test('任务提交独立发送采集属性与元数据并保留无请求体兼容', async (t) => {
  const requests = [];
  const taskSummary = {
    taskId: 42,
    modelId: 7,
    modelCode: 'example-model',
    modelName: '示例模型',
    versionId: 3,
    version: '1.0',
    status: 'SUBMITTED',
    isExample: true,
    createdAt: '2026-10-19 08:12:13',
    submittedAt: '2026-10-19 08:13:00',
    startedAt: null,
    finishedAt: null,
  };
  const { server, baseUrl } = await startServer(async (request, response) => {
    requests.push({
      method: request.method,
      url: request.url,
      body: await readRequestBody(request),
      authorization: request.headers.authorization,
    });
    sendJson(response, 200, { code: 'OK', data: taskSummary });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });
  const metadata = {
    deviceModel: 'Pixel 9',
    custom: { appBuild: 42 },
  };
  const measurement = {
    captureMethod: 'fingertip',
    captureMode: 'active',
    durationMs: 30001,
  };

  const submitted = await client.tasks.submit(42, { measurement, clientMetadata: metadata });
  const legacySubmitted = await client.tasks.submit(42);
  const metadataSubmitted = await client.tasks.submit(42, { clientMetadata: metadata });
  const unknownSubmitted = await client.tasks.submit(42, { measurement: null, clientMetadata: null });

  assert.deepEqual(submitted, taskSummary);
  assert.deepEqual(legacySubmitted, taskSummary);
  assert.deepEqual(metadataSubmitted, taskSummary);
  assert.deepEqual(unknownSubmitted, taskSummary);
  assert.equal(Object.hasOwn(submitted, 'measurement'), false);
  assert.deepEqual(requests, [
    {
      method: 'POST',
      url: '/api/v1/ios-cn/tasks/42/submit',
      authorization: 'Bearer access-token',
      body: JSON.stringify({ measurement, clientMetadata: metadata }),
    },
    {
      method: 'POST',
      url: '/api/v1/ios-cn/tasks/42/submit',
      body: '',
      authorization: 'Bearer access-token',
    },
    {
      method: 'POST',
      url: '/api/v1/ios-cn/tasks/42/submit',
      authorization: 'Bearer access-token',
      body: JSON.stringify({ clientMetadata: metadata }),
    },
    {
      method: 'POST',
      url: '/api/v1/ios-cn/tasks/42/submit',
      authorization: 'Bearer access-token',
      body: JSON.stringify({ measurement: null, clientMetadata: null }),
    },
  ]);
});

test('任务详情保留实际采集属性和原始场景结果', async (t) => {
  const measurement = { captureMethod: 'fingertip_chest', captureMode: 'active', durationMs: 29987 };
  const sceneResult = {
    outcome: 'PARTIAL_SUCCEEDED',
    members: {
      bp: { status: 'SUCCEEDED', result: { sbp: 123.456, dbp: 78.9 } },
      unknown_member: { status: 'FAILED', failureCode: 'FUTURE_FAILURE' },
    },
    output_files: { bp_processed_ppg: 'opaque-file-id' },
  };
  const detail = {
    taskId: 101, modelId: 8, modelCode: 'ppg_acc.active.offline.all', modelName: '联合场景',
    versionId: 12, version: '1.0.0-rc.2', status: 'SUCCEEDED', isExample: false,
    createdAt: '2026-11-22 08:29:00', submittedAt: '2026-11-22 08:30:00',
    startedAt: '2026-11-22 08:30:01', finishedAt: '2026-11-22 08:30:05',
    measurement, result: sceneResult, qualityFailure: null,
    failureCode: null, failureMessage: null,
  };
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'GET');
    assert.equal(request.url, '/api/v1/android-cn/tasks/101');
    assert.equal(request.headers.authorization, 'Bearer access-token');
    sendJson(response, 200, { code: 'OK', data: detail });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'access-token' });

  const returned = await client.tasks.getById(101);
  assert.deepEqual(returned, detail);
  assert.deepEqual(returned.measurement, measurement);
  assert.deepEqual(returned.result, sceneResult);
  assert.equal(Object.hasOwn(returned.measurement, 'capturedAt'), false);
});

test('指尖四成员和独立HR及BR原样保留各自状态、质量和处理后文件', async (t) => {
  const values = {
    hr: { hr: 79.25, quality: { score: 88.5, threshold: 70 } },
    br: { br: 15.125, quality: { score: 81.125, threshold: 72 } },
    spo2: { spo2: 98.5, quality: { score: 85, threshold: 70 } },
    diabetes: { prob: .55, risk_level: 0, quality: { score: 84, threshold: 70 } },
  };
  const cases = [[], ['hr'], ['br'], ['hr', 'br', 'spo2', 'diabetes']].map((failedKeys) => ({
    modelCode: 'ppg.active.offline.all',
    result: {
      outcome: failedKeys.length === 0 ? 'ALL_SUCCEEDED' : failedKeys.length === 4 ? 'ALL_FAILED' : 'PARTIALLY_SUCCEEDED',
      results: Object.fromEntries(Object.entries(values).map(([key, result]) => [key, {
        algorithmKey: `ppg.active.offline.${key}.v1`,
        status: failedKeys.includes(key) ? 'FAILED' : 'SUCCEEDED',
        result: failedKeys.includes(key) ? null : result,
        failureCode: failedKeys.includes(key) ? 'INFERENCE.QUALITY_REJECTED' : null,
        failureMessage: failedKeys.includes(key) ? '本项信号质量不足' : null,
        qualityFailure: failedKeys.includes(key) ? { reason: 'LOW_SCORE', details: { score: key === 'br' ? 51 : 55, threshold: 75 } } : null,
      }])),
      output_files: { hr_processed_ppg: 'opaque:hr', br_processed_rsp: 'opaque:br' },
    },
  }));
  cases.push(
    { modelCode: 'ppg.active.offline.hr', result: { ...values.hr, output_files: { processed_ppg: 'opaque:timestamp,ppg' } } },
    { modelCode: 'ppg.active.offline.br', result: { ...values.br, output_files: { processed_rsp: 'opaque:timestamp,rsp' } } },
  );
  const details = cases.map((item, index) => ({
    taskId: 101 + index, modelId: 7, modelName: '正式模型', versionId: 12, version: 'catalog-version',
    status: 'SUCCEEDED', isExample: false, createdAt: '2026-11-22 08:29:00',
    submittedAt: '2026-11-22 08:30:00', startedAt: null, finishedAt: null,
    measurement: null, qualityFailure: null, failureCode: null, failureMessage: null, ...item,
  }));
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'GET');
    const detail = details.find((item) => request.url === `/api/v1/android-cn/tasks/${item.taskId}`);
    assert.ok(detail);
    sendJson(response, 200, { code: 'OK', data: detail });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'access-token' });
  for (const detail of details) {
    const returned = await client.tasks.getById(detail.taskId);
    assert.deepEqual(returned, detail);
    assert.equal(returned.status, 'SUCCEEDED');
    assert.deepEqual(returned.result, detail.result);
  }
});

test('最新健康结果保留五键 null 并读取当前渠道的实时 Bearer', async (t) => {
  const latest = {
    bloodPressure: null, heartRate: null, respirationRate: null,
    oxygenSaturation: null, diabetesRisk: null,
  };
  const tokens = [];
  let accessToken = 'first-token';
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'GET');
    assert.equal(request.url, '/api/v1/android-cn/measurements/latest');
    tokens.push(request.headers.authorization);
    sendJson(response, 200, { code: 'OK', data: latest });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => accessToken });

  assert.deepEqual(await client.measurements.latest(), latest);
  accessToken = 'second-token';
  assert.deepEqual(await client.measurements.latest(), latest);
  assert.deepEqual(tokens, ['Bearer first-token', 'Bearer second-token']);
});

test('健康查询保留原时间、未知来源、读数、质量、风险及固定场景版本且只取一页', async (t) => {
  const heartRate = {
    recordId: '101:heartRate', taskId: 101, metric: 'heartRate',
    submittedAt: '2026-11-22 08:30:00', captureMethod: 'fingertip', captureMode: 'active',
    durationMs: 30001, readings: [{ code: 'hr', value: 79.123456, unit: 'beats_per_minute' }],
    quality: { score: 88.65866718458382, threshold: 70 }, riskLevel: null,
    modelId: 7, versionId: 12, version: '1.0.0-rc.2', algorithmKey: 'ppg.active.offline.hr.v1',
  };
  const oldHeartRate = {
    ...heartRate, recordId: '99:heartRate', taskId: 99, submittedAt: '2026-11-01 00:00:00',
    captureMethod: null, captureMode: null, durationMs: null, quality: null,
    versionId: 3, version: '0.09.0+legacy',
  };
  const diabetesRisk = {
    ...heartRate, recordId: '101:diabetesRisk', metric: 'diabetesRisk',
    readings: [{ code: 'diabetes_probability', value: 0.123456789, unit: 'ratio' }],
    riskLevel: 2, algorithmKey: 'ppg.active.offline.diabetes.v1',
  };
  const respirationRate = {
    ...heartRate, recordId: '101:respirationRate', metric: 'respirationRate',
    readings: [{ code: 'br', value: 15.125, unit: 'breaths_per_minute' }],
    quality: { score: 81.125, threshold: 72 }, algorithmKey: 'ppg.active.offline.br.v1',
  };
  const bloodPressure = {
    ...heartRate, recordId: '102:bloodPressure', taskId: 102, metric: 'bloodPressure',
    captureMethod: 'fingertip_chest',
    readings: [{ code: 'sbp', value: 123.456, unit: 'mmHg' }, { code: 'dbp', value: 78.9, unit: 'mmHg' }],
    algorithmKey: 'ppg_acc.active.offline.bp.v1',
  };
  const latest = { bloodPressure, heartRate, respirationRate, oxygenSaturation: null, diabetesRisk };
  const page = { items: [heartRate, oldHeartRate], total: 9, offset: 2, limit: 2 };
  const emptyPage = { items: [], total: 9, offset: 99, limit: 20 };
  const requests = [];
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'GET');
    assert.equal(request.headers.authorization, 'Bearer access-token');
    const url = new URL(request.url, 'http://localhost');
    requests.push({ path: url.pathname, params: Object.fromEntries(url.searchParams) });
    const data = url.pathname.endsWith('/latest')
      ? latest
      : url.searchParams.get('offset') === '99' ? emptyPage : page;
    sendJson(response, 200, { code: 'OK', data });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'access-token' });
  const query = { metric: 'heartRate', from: '2026-11-01', to: '2026-11-22', offset: 2, limit: 2 };

  const returnedLatest = await client.measurements.latest();
  assert.deepEqual(returnedLatest, latest);
  assert.deepEqual(returnedLatest.heartRate.quality, { score: 88.65866718458382, threshold: 70 });
  assert.deepEqual(returnedLatest.respirationRate.quality, { score: 81.125, threshold: 72 });
  const returnedPage = await client.measurements.list(query);
  assert.deepEqual(returnedPage, page);
  assert.equal(Object.hasOwn(returnedPage.items[1], 'capturedAt'), false);
  assert.deepEqual(await client.measurements.list({ ...query, offset: 99, limit: undefined }), emptyPage);
  assert.deepEqual(requests, [
    { path: '/api/v1/android-cn/measurements/latest', params: {} },
    { path: '/api/v1/android-cn/measurements', params: {
      metric: 'heartRate', from: '2026-11-01', to: '2026-11-22', offset: '2', limit: '2',
    } },
    { path: '/api/v1/android-cn/measurements', params: {
      metric: 'heartRate', from: '2026-11-01', to: '2026-11-22', offset: '99',
    } },
  ]);
});

test('非法健康筛选的 422 保留结构化错误，不修正参数或返回空列表', async (t) => {
  const queries = [
    { metric: 'heartRate', from: '2026-11-23', to: '2026-11-01', offset: 0, limit: 100 },
    { metric: 'unknown', from: '2026-11-01', to: '2026-11-22', offset: 0, limit: 20 },
    { metric: 'heartRate', from: '2026-02-30', to: '2026-11-22', offset: -1, limit: 0 },
  ];
  const requests = [];
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    assert.equal(request.method, 'GET');
    assert.equal(request.headers.authorization, 'Bearer access-token');
    const url = new URL(request.url, 'http://localhost');
    assert.equal(url.pathname, '/api/v1/android-cn/measurements');
    requests.push(Object.fromEntries(url.searchParams));
    sendJson(response, 422, {
      code: 'INVALID_INPUT', message: '筛选参数无效', data: null, requestId: 'invalid-measurements',
    });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'access-token' });

  for (const query of queries) {
    await assert.rejects(client.measurements.list(query), (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 422);
      assert.equal(error.code, 'INVALID_INPUT');
      assert.equal(error.requestId, 'invalid-measurements');
      return true;
    });
  }
  assert.deepEqual(requests, queries.map((query) =>
    Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)])),
  ));
});

test('健康查询鉴权失败不刷新或重发，采集属性提交错误不吞掉', async (t) => {
  const requests = [];
  const { server, baseUrl } = await startServer(async (request, response) => {
    const body = await readRequestBody(request);
    requests.push({ url: request.url, body, authorization: request.headers.authorization });
    const isSubmit = request.method === 'POST';
    sendJson(response, isSubmit ? 422 : 401, {
      code: isSubmit ? 'INVALID_INPUT' : 'INVALID_TOKEN', message: '请求被拒绝', data: null,
    });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'expired-token' });

  for (const invoke of [
    () => client.measurements.latest(),
    () => client.measurements.list({ metric: 'heartRate', from: '2026-11-01', to: '2026-11-22' }),
  ]) {
    await assert.rejects(invoke, (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.status, 401);
      assert.equal(error.code, 'INVALID_TOKEN');
      return true;
    });
  }
  const measurement = { captureMethod: 'fingertip', captureMode: 'active', durationMs: 1.5 };
  await assert.rejects(client.tasks.submit(101, { measurement }), (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'api');
    assert.equal(error.status, 422);
    assert.equal(error.code, 'INVALID_INPUT');
    return true;
  });
  assert.equal(requests.length, 3);
  assert.ok(requests.every(({ authorization }) => authorization === 'Bearer expired-token'));
  assert.equal(requests[2].body, JSON.stringify({ measurement }));
});


test('验证模拟 React Native 文件引用上传的 multipart 请求和回执', async (t) => {
  const syntheticFileContent = 'synthetic-rn-file-content';

  const NativeFormData = globalThis.FormData;
  const fileReferences = [];
  const uploads = [];

  globalThis.FormData = class extends NativeFormData {
    append(name, value, filename) {
      if (name === 'file' && typeof value === 'object' && value !== null && 'uri' in value) {
        fileReferences.push(value);
        return super.append(name, new Blob([syntheticFileContent], { type: value.type }), value.name);
      }
      if (filename === undefined) {
        return super.append(name, value);
      }
      return super.append(name, value, filename);
    }
  };

  const { server, baseUrl } = await startServer(async (request, response) => {
    const body = await readRequestBody(request);
    uploads.push({ body, contentType: request.headers['content-type'], authorization: request.headers.authorization });
    sendJson(response, 201, {
      code: 'OK',
      data: {
        fileId: 721,
        logicalName: 'input_image',
        sizeBytes: Buffer.byteLength(syntheticFileContent),
        uploadedAt: '2026-10-19 08:12:13',
        isSelected: true,
      },
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });

  try {
    const barePathResult = await client.tasks.uploadFile(42, {
      logicalName: 'input_image',
      file: { uri: '/tmp/synthetic.bin', name: 'synthetic.bin', type: 'application/octet-stream' },
    });
    const fileUriResult = await client.tasks.uploadFile(42, {
      logicalName: 'input_image',
      file: { uri: 'file:///tmp/synthetic.bin', name: 'synthetic.bin', type: 'application/octet-stream' },
    });

    assert.deepEqual(barePathResult, {
      fileId: 721,
      logicalName: 'input_image',
      sizeBytes: Buffer.byteLength(syntheticFileContent),
      uploadedAt: '2026-10-19 08:12:13',
      isSelected: true,
    });
    assert.deepEqual(fileUriResult, barePathResult);
  } finally {
    globalThis.FormData = NativeFormData;
  }

  assert.deepEqual(fileReferences, [
    { uri: 'file:///tmp/synthetic.bin', name: 'synthetic.bin', type: 'application/octet-stream' },
    { uri: 'file:///tmp/synthetic.bin', name: 'synthetic.bin', type: 'application/octet-stream' },
  ]);
  assert.equal(uploads.length, 2);
  for (const upload of uploads) {
    assert.equal(upload.authorization, 'Bearer access-token');
    assert.match(upload.contentType, /^multipart\/form-data;\s*boundary=/);
    const boundary = upload.contentType.match(/boundary=([^;]+)/)[1];
    assert.ok(upload.body.includes(`--${boundary}\r\n`));
    assert.match(upload.body, /Content-Disposition: form-data; name="logicalName"\r\n\r\ninput_image/);
    assert.match(upload.body, /Content-Disposition: form-data; name="file"; filename="synthetic\.bin"/);
    assert.ok(upload.body.includes('synthetic-rn-file-content'));
  }
});

test('输入和输出下载返回 Blob 与响应元数据并编码输出路径段', async (t) => {
  const binaryContent = Buffer.from([0, 1, 2, 127, 255]);
  const requests = [];
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    requests.push({ url: request.url, authorization: request.headers.authorization });
    response.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="sample.bin"',
      'content-length': binaryContent.length,
    });
    response.end(binaryContent);
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });
  const input = await client.tasks.downloadInput(42, 721);
  const output = await client.tasks.downloadOutput(42, 'ppg/结果.csv');

  assert.deepEqual(
    [...new Uint8Array(await input.body.arrayBuffer())],
    [...binaryContent],
  );
  assert.equal(input.contentType, 'application/octet-stream');
  assert.equal(input.contentDisposition, 'attachment; filename="sample.bin"');
  assert.equal(output.body.size, binaryContent.length);
  assert.equal(requests[0].url, '/api/v1/ios-cn/tasks/42/files/721/download');
  assert.equal(
    requests[1].url,
    '/api/v1/ios-cn/tasks/42/outputs/ppg%2F%E7%BB%93%E6%9E%9C.csv/download',
  );
  assert.deepEqual(requests.map(({ authorization }) => authorization), [
    'Bearer access-token',
    'Bearer access-token',
  ]);
});

test('下载失败的 JSON 正文恢复为结构化 API 错误', async (t) => {
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    sendJson(response, 401, {
      code: 'INVALID_TOKEN',
      message: '令牌无效',
      data: null,
      requestId: 'download-request-id',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'expired-token',
  });

  await assert.rejects(
    client.tasks.downloadInput(42, 721),
    (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 401);
      assert.equal(error.code, 'INVALID_TOKEN');
      assert.equal(error.requestId, 'download-request-id');
      assert.equal('config' in error, false);
      return true;
    },
  );
});

test('下载进度保留未知总量，且取消后不再通知', async (t) => {
  let streamInterval;
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    if (request.url?.includes('/files/2/')) {
      const totalBytes = 2 * 1024 * 1024;
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': totalBytes,
      });
      let sentBytes = 0;
      streamInterval = setInterval(() => {
        const chunk = Buffer.alloc(Math.min(64 * 1024, totalBytes - sentBytes), 0x5a);
        sentBytes += chunk.length;
        response.write(chunk);
        if (sentBytes === totalBytes) {
          clearInterval(streamInterval);
          response.end();
        }
      }, 10);
      response.on('close', () => clearInterval(streamInterval));
      return;
    }

    response.writeHead(200, { 'content-type': 'application/octet-stream' });
    response.write(Buffer.alloc(4096, 0x31));
    setTimeout(() => response.end(Buffer.alloc(4096, 0x32)), 20);
  });
  t.after(() => {
    clearInterval(streamInterval);
    return closeServer(server);
  });

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });
  const unknownTotalProgress = [];
  const unknownTotal = await client.tasks.downloadInput(42, 1, {
    onProgress: (progress) => unknownTotalProgress.push(progress),
  });

  assert.equal(unknownTotal.body.size, 8192);
  assert.ok(unknownTotalProgress.length > 0);
  assert.ok(unknownTotalProgress.every((progress) => progress.totalBytes === undefined));
  assert.ok(unknownTotalProgress.every((progress) => progress.loadedBytes > 0));

  const controller = new AbortController();
  const cancelledProgress = [];
  const cancelledDownload = client.tasks.downloadInput(42, 2, {
    signal: controller.signal,
    onProgress: (progress) => {
      cancelledProgress.push(progress);
      if (cancelledProgress.length === 1) {
        controller.abort();
      }
    },
  });

  await assert.rejects(cancelledDownload, (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'cancelled');
    return true;
  });
  const progressCountAtCancellation = cancelledProgress.length;
  const wait = Promise.withResolvers();
  setTimeout(wait.resolve, 50);
  await wait.promise;
  assert.equal(cancelledProgress.length, progressCountAtCancellation);
});

test('上传传输达到总量后仍等待服务器结果', async (t) => {
  const previousAdapter = axios.defaults.adapter;
  const NativeFormData = globalThis.FormData;
  const fileContent = Buffer.alloc(512 * 1024, 0x41);
  axios.defaults.adapter = 'http';
  globalThis.FormData = class extends NativeFormData {
    append(name, value, filename) {
      if (name === 'file' && typeof value === 'object' && value !== null && 'uri' in value) {
        return super.append(name, new Blob([fileContent], { type: value.type }), value.name);
      }
      return filename === undefined
        ? super.append(name, value)
        : super.append(name, value, filename);
    }
  };
  t.after(() => {
    axios.defaults.adapter = previousAdapter;
    globalThis.FormData = NativeFormData;
  });

  const { server, baseUrl } = await startServer(async (request, response) => {
    await readRequestBody(request);
    sendJson(response, 422, {
      code: 'INVALID_INPUT',
      message: '文件格式无效',
      data: null,
      requestId: 'upload-rejected-id',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'ios-cn',
    getAccessToken: () => 'access-token',
  });
  const progress = [];

  await assert.rejects(
    client.tasks.uploadFile(42, {
      logicalName: 'ppg',
      file: {
        uri: '/tmp/synthetic.csv',
        name: 'synthetic.csv',
        type: 'text/csv',
      },
    }, {
      onProgress: (event) => progress.push(event),
    }),
    (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 422);
      assert.equal(error.code, 'INVALID_INPUT');
      return true;
    },
  );

  assert.ok(progress.some((event) =>
    typeof event.totalBytes === 'number' && event.loadedBytes >= event.totalBytes,
  ));
});

test('面部零时长完整发送，详情及健康记录保留无扰来源和空质量', async (t) => {
  const requests = [];
  const measurement = { captureMethod: 'face', captureMode: 'passive', durationMs: 0 };
  const healthRecord = {
    recordId: '211:heartRate', taskId: 211, metric: 'heartRate', submittedAt: '2026-11-28 08:30:00',
    ...measurement, readings: [{ code: 'hr', value: 80.375, unit: 'beats_per_minute' }],
    quality: null, riskLevel: null, modelId: 17, versionId: 23, version: '1.2.0', algorithmKey: 'rppg.passive.offline.hr.v1',
  };
  const detail = {
    taskId: 211, modelId: 17, modelCode: 'rppg.passive.offline.hr', modelName: '无扰心率',
    versionId: 23, version: '1.2.0', status: 'SUCCEEDED', isExample: false,
    createdAt: '2026-11-28 08:29:00', submittedAt: '2026-11-28 08:30:00',
    startedAt: '2026-11-28 08:30:01', finishedAt: '2026-11-28 08:30:02',
    measurement, qualityFailure: null, result: { hr: 80.375, source: 'passive' },
  };
  const { server, baseUrl } = await startServer(async (request, response) => {
    requests.push({ method: request.method, url: request.url, body: await readRequestBody(request) });
    sendJson(response, 200, { code: 'OK', data: request.url.endsWith('/latest') ? {
      heartRate: healthRecord, bloodPressure: null, respirationRate: null, oxygenSaturation: null, diabetesRisk: null,
    } : detail });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'access' });
  await client.tasks.submit(211, { measurement });
  const task = await client.tasks.getById(211);
  const latest = await client.measurements.latest();
  assert.deepEqual(JSON.parse(requests[0].body), { measurement: { captureMethod: 'face', captureMode: 'passive', durationMs: 0 } });
  assert.deepEqual(task.measurement, measurement);
  assert.deepEqual(latest.heartRate, healthRecord);
});

test('请求局部凭据不被并发全局来源替换，认证接口不附带Access', async (t) => {
  const requests = [];
  const { server, baseUrl } = await startServer(async (request, response) => {
    requests.push({ url: request.url, token: request.headers.authorization });
    await readRequestBody(request);
    sendJson(response, 200, { code: 'OK', data: request.url.endsWith('/login') ? { accessToken: 'new', refreshToken: 'refresh' } : { userId: 7, username: 'member' } });
  });
  t.after(() => closeServer(server));
  const client = createCloudClient({ baseUrl, channel: 'android-cn', getAccessToken: () => 'unrelated-current' });
  await Promise.all([
    client.users.getMe({ accessToken: 'leased-first' }),
    client.users.getMe({ accessToken: 'leased-second' }),
    client.auth.login({ username: 'member', password: 'example-password' }, { accessToken: 'must-not-send' }),
  ]);
  assert.deepEqual(requests.filter((r) => r.url.endsWith('/users/me')).map((r) => r.token).sort(), ['Bearer leased-first', 'Bearer leased-second']);
  assert.equal(requests.find((r) => r.url.endsWith('/login')).token, undefined);
});

test('意见反馈提交仅发送白名单字段并将空白可选字段归一为 null', async (t) => {
  const requests = [];
  const created = {
    feedbackId: 108,
    category: 'suggestion',
    content: '希望增加检测语音开关',
    contact: null,
    appVersion: '1.0.3',
    channel: 'android-cn',
    createdAt: '2026-11-30 12:34:56',
    reply: null,
  };
  const { server, baseUrl } = await startServer(async (request, response) => {
    requests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      body: await readRequestBody(request),
    });
    sendJson(response, 201, {
      code: 'OK',
      message: '成功',
      data: created,
      requestId: 'fb-create-req-1',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'feedback-access-token',
  });
  const payload = {
    category: 'suggestion',
    content: '  希望增加检测语音开关  ',
    contact: '   ',
    appVersion: ' 1.0.3 ',
    userId: 999,
    reply: { content: 'forged' },
  };
  const result = await client.feedbacks.create(payload);

  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].url, '/api/v1/android-cn/feedbacks');
  assert.equal(requests[0].authorization, 'Bearer feedback-access-token');
  assert.deepEqual(JSON.parse(requests[0].body), {
    category: 'suggestion',
    content: '希望增加检测语音开关',
    contact: null,
    appVersion: '1.0.3',
  });
  assert.deepEqual(result, created);
});

test('意见反馈分页保留 reply 为 null、单条官方回复及原始北京时间字符串', async (t) => {
  const requests = [];
  const pageData = {
    items: [
      {
        feedbackId: 109,
        category: 'problem',
        content: '弱光环境下提示偏慢',
        contact: 'member@example.com',
        appVersion: '1.0.3',
        channel: 'android-cn',
        createdAt: '2026-11-30 09:15:00',
        reply: null,
      },
      {
        feedbackId: 108,
        category: 'suggestion',
        content: '希望支持关闭语音提示',
        contact: null,
        appVersion: '1.0.2',
        channel: 'android-cn',
        createdAt: '2026-11-28 20:42:10',
        reply: {
          content: '感谢建议，我们已记录并在后续版本评估。',
          repliedAt: '2026-11-29 10:18:05',
        },
      },
    ],
    total: 12,
    offset: 10,
    limit: 10,
  };
  const { server, baseUrl } = await startServer((request, response) => {
    request.resume();
    requests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
    });
    sendJson(response, 200, {
      code: 'OK',
      message: '成功',
      data: pageData,
      requestId: 'fb-list-req-1',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'feedback-access-token',
  });
  const page = await client.feedbacks.list({ offset: 10, limit: 10 });

  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, '/api/v1/android-cn/feedbacks?offset=10&limit=10');
  assert.equal(requests[0].authorization, 'Bearer feedback-access-token');
  assert.deepEqual(page, pageData);
  assert.equal(page.items[0].reply, null);
  assert.equal(page.items[1].reply.repliedAt, '2026-11-29 10:18:05');
});

test('意见反馈接口失败返回安全结构化错误且不泄露正文或联系方式', async (t) => {
  const { server, baseUrl } = await startServer(async (request, response) => {
    await readRequestBody(request);
    sendJson(response, 422, {
      code: 'INVALID_INPUT',
      message: '输入参数无效',
      data: null,
      requestId: 'fb-err-req-1',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'secret-feedback-token',
  });
  const sensitiveContent = '私密反馈正文-SECRET-BODY';
  const sensitiveContact = 'private-user@example.com';

  await assert.rejects(
    client.feedbacks.create({
      category: 'other',
      content: sensitiveContent,
      contact: sensitiveContact,
      appVersion: '1.0.3',
    }),
    (error) => {
      assert.ok(error instanceof CloudClientError);
      assert.equal(error.kind, 'api');
      assert.equal(error.status, 422);
      assert.equal(error.code, 'INVALID_INPUT');
      assert.equal(error.requestId, 'fb-err-req-1');
      assert.equal('config' in error, false);
      assert.equal('response' in error, false);
      const serialized = JSON.stringify(error) + String(error.message) + String(error.stack);
      assert.equal(serialized.includes(sensitiveContent), false);
      assert.equal(serialized.includes(sensitiveContact), false);
      assert.equal(serialized.includes('secret-feedback-token'), false);
      return true;
    },
  );
});

test('改名与改密仅发送白名单字段且携带 Access 鉴权，getMe 保留 avatarUrl', async (t) => {
  const requests = [];
  const { server, baseUrl } = await startServer(async (request, response) => {
    const body = await readRequestBody(request);
    requests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      body,
    });
    if (request.url.endsWith('/users/me/username')) {
      sendJson(response, 200, {
        code: 'OK',
        message: '成功',
        data: { userId: 7, username: 'renamed-user' },
        requestId: 'rename-req-1',
      });
      return;
    }
    if (request.url.endsWith('/users/me/password')) {
      sendJson(response, 200, {
        code: 'OK',
        message: '成功',
        data: null,
        requestId: 'pwd-req-1',
      });
      return;
    }
    sendJson(response, 200, {
      code: 'OK',
      message: '成功',
      data: { userId: 7, username: 'renamed-user', avatarUrl: '/api/v1/android-cn/users/me/avatar' },
      requestId: 'me-req-1',
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'account-access-token',
  });

  const renamed = await client.users.changeUsername({
    currentPassword: 'old-password-123',
    username: 'renamed-user',
    userId: 999,
  });
  const passwordResult = await client.users.changePassword({
    currentPassword: 'old-password-123',
    newPassword: 'new-password-456',
    extra: 'ignored',
  });
  const me = await client.users.getMe();

  assert.deepEqual(renamed, { userId: 7, username: 'renamed-user' });
  assert.equal(passwordResult, null);
  assert.deepEqual(me, {
    userId: 7,
    username: 'renamed-user',
    avatarUrl: '/api/v1/android-cn/users/me/avatar',
  });

  assert.equal(requests[0].method, 'PATCH');
  assert.equal(requests[0].url, '/api/v1/android-cn/users/me/username');
  assert.equal(requests[0].authorization, 'Bearer account-access-token');
  assert.deepEqual(JSON.parse(requests[0].body), {
    currentPassword: 'old-password-123',
    username: 'renamed-user',
  });

  assert.equal(requests[1].method, 'POST');
  assert.equal(requests[1].url, '/api/v1/android-cn/users/me/password');
  assert.equal(requests[1].authorization, 'Bearer account-access-token');
  assert.deepEqual(JSON.parse(requests[1].body), {
    currentPassword: 'old-password-123',
    newPassword: 'new-password-456',
  });
});

test('改名与改密失败保留状态码、业务码与等待提示且绝不泄露密码', async (t) => {
  const responses = [
    { status: 401, code: 'INVALID_CREDENTIALS', message: '当前密码错误', requestId: 'err-401' },
    { status: 409, code: 'USERNAME_EXISTS', message: '用户名已存在', requestId: 'err-409' },
    { status: 422, code: 'INVALID_INPUT', message: '参数无效', requestId: 'err-422' },
    { status: 429, code: 'RATE_LIMITED', message: '操作过于频繁', requestId: 'err-429', retryAfter: '180' },
  ];
  let index = 0;
  const { server, baseUrl } = await startServer(async (request, response) => {
    await readRequestBody(request);
    const next = responses[index++];
    if (next.retryAfter) {
      response.setHeader('Retry-After', next.retryAfter);
    }
    sendJson(response, next.status, {
      code: next.code,
      message: next.message,
      data: null,
      requestId: next.requestId,
    });
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'secret-security-token',
  });
  const secretCurrent = 'Current-Secret-Pwd-999!';
  const secretNext = 'Next-Secret-Pwd-888!';

  const assertSafeError = (expected) => (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'api');
    assert.equal(error.status, expected.status);
    assert.equal(error.code, expected.code);
    assert.equal(error.requestId, expected.requestId);
    if (expected.retryAfter) {
      assert.equal(error.retryAfter, expected.retryAfter);
    }
    const serialized = JSON.stringify(error) + String(error.message) + String(error.stack);
    assert.equal(serialized.includes(secretCurrent), false);
    assert.equal(serialized.includes(secretNext), false);
    assert.equal(serialized.includes('secret-security-token'), false);
    return true;
  };

  await assert.rejects(
    client.users.changePassword({ currentPassword: secretCurrent, newPassword: secretNext }),
    assertSafeError(responses[0]),
  );
  await assert.rejects(
    client.users.changeUsername({ currentPassword: secretCurrent, username: 'taken-name' }),
    assertSafeError(responses[1]),
  );
  await assert.rejects(
    client.users.changePassword({ currentPassword: secretCurrent, newPassword: secretNext }),
    assertSafeError(responses[2]),
  );
  await assert.rejects(
    client.users.changePassword({ currentPassword: secretCurrent, newPassword: secretNext }),
    assertSafeError(responses[3]),
  );
});

test('私有头像支持 PUT multipart 上传、鉴权 GET 读取（含 404 解析）与 DELETE 删除', async (t) => {
  const NativeFormData = globalThis.FormData;
  const fakeImageBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const capturedFormParts = [];
  globalThis.FormData = class extends NativeFormData {
    append(name, value, filename) {
      capturedFormParts.push({ name, value });
      if (name === 'file' && typeof value === 'object' && value !== null && 'uri' in value) {
        return super.append(name, new Blob([fakeImageBytes], { type: value.type }), value.name);
      }
      return filename === undefined
        ? super.append(name, value)
        : super.append(name, value, filename);
    }
  };
  t.after(() => {
    globalThis.FormData = NativeFormData;
  });

  const requests = [];
  let avatarPresent = false;
  const { server, baseUrl } = await startServer(async (request, response) => {
    const body = await readRequestBody(request);
    requests.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      contentType: request.headers['content-type'],
      body,
    });
    if (request.method === 'PUT' && request.url === '/api/v1/android-cn/users/me/avatar') {
      avatarPresent = true;
      sendJson(response, 200, {
        code: 'OK',
        message: '成功',
        data: { avatarUrl: '/api/v1/android-cn/users/me/avatar' },
        requestId: 'avatar-put-1',
      });
      return;
    }
    if (request.method === 'GET' && request.url === '/api/v1/android-cn/users/me/avatar') {
      if (!avatarPresent) {
        sendJson(response, 404, {
          code: 'NOT_FOUND',
          message: '头像不存在',
          data: null,
          requestId: 'avatar-404-1',
        });
        return;
      }
      response.statusCode = 200;
      response.setHeader('Content-Type', 'image/jpeg');
      response.setHeader('Cache-Control', 'private, no-store');
      response.end(fakeImageBytes);
      return;
    }
    if (request.method === 'DELETE' && request.url === '/api/v1/android-cn/users/me/avatar') {
      avatarPresent = false;
      sendJson(response, 200, {
        code: 'OK',
        message: '成功',
        data: null,
        requestId: 'avatar-del-1',
      });
      return;
    }
    response.statusCode = 404;
    response.end();
  });
  t.after(() => closeServer(server));

  const client = createCloudClient({
    baseUrl,
    channel: 'android-cn',
    getAccessToken: () => 'avatar-access-token',
  });

  const uploaded = await client.users.uploadAvatar({
    uri: '/tmp/avatar.png',
    name: 'avatar.png',
    type: 'image/png',
  });
  assert.deepEqual(uploaded, { avatarUrl: '/api/v1/android-cn/users/me/avatar' });
  assert.equal(capturedFormParts.length, 1);
  assert.equal(capturedFormParts[0].name, 'file');
  assert.equal(capturedFormParts[0].value.uri, 'file:///tmp/avatar.png');
  assert.equal(requests[0].method, 'PUT');
  assert.equal(requests[0].authorization, 'Bearer avatar-access-token');
  assert.ok(String(requests[0].contentType).includes('multipart/form-data'));

  const downloaded = await client.users.getAvatar();
  assert.equal(downloaded.contentType, 'image/jpeg');
  assert.deepEqual(Buffer.from(await downloaded.body.arrayBuffer()), fakeImageBytes);
  assert.equal(requests[1].method, 'GET');
  assert.equal(requests[1].authorization, 'Bearer avatar-access-token');

  const deleted = await client.users.deleteAvatar();
  assert.equal(deleted, null);
  assert.equal(requests[2].method, 'DELETE');
  assert.equal(requests[2].authorization, 'Bearer avatar-access-token');

  await assert.rejects(client.users.getAvatar(), (error) => {
    assert.ok(error instanceof CloudClientError);
    assert.equal(error.kind, 'api');
    assert.equal(error.status, 404);
    assert.equal(error.code, 'NOT_FOUND');
    assert.equal(error.requestId, 'avatar-404-1');
    return true;
  });
});
