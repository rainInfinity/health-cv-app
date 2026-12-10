// 在最小原生宿主中消费真实报告组件，检查可见读数、声明、失败操作及空仪表。
const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const path = require('node:path');
const root = path.resolve(__dirname, '../node_modules/.cache/native-test');
const copy = require('../src/app/i18n/locales/zh-CN.json');
let reportState, theme;
const Value = class { interpolate() { return 0; } };
const react = {
  useEffect() {}, useId: () => 'test', useRef: (current) => ({ current }),
  useState: (value) => [typeof value === 'function' ? value() : value, () => {}],
  useMemo: (create) => create(), useCallback: (callback) => callback,
};
const messages = (namespace) => Object.fromEntries(Object.entries(copy[namespace]).map(([key, value]) => [key,
  value.includes('{') ? (params) => value.replace(/\{(\w+)\}/g, (_, name) => params[name]) : value,
]));
const styles = new Proxy({ __esModule: true }, { get: (target, key) => key in target ? target[key] : String(key) });
const host = new Proxy({ __esModule: true, default: 'Svg' }, { get: (target, key) => key in target ? target[key] : String(key) });

function withNativeHost(action) {
  const original = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === 'react') return react;
    if (request === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: 'Fragment' };
    if (request === 'react-native') return { View: 'View', Animated: { Value }, Platform: { Version: 37, select: (options) => options.android }, AppState: { currentState: 'active' }, useWindowDimensions: () => ({ width: 390, height: 844 }), PanResponder: { create: () => ({ panHandlers: {} }) } };
    if (request === 'react-native-svg') return host;
    if (request === 'styled-components/native') return { useTheme: () => theme };
    if (request === '@nanostores/react') return { useStore: (store) => store.get() };
    if (request === '@react-navigation/native') return { useIsFocused: () => true, useNavigation: () => ({ goBack() {}, navigate() {} }), useRoute: () => ({ params: { taskId: 42 } }) };
    if (request.endsWith('/useMeasurementReport') || request === './useMeasurementReport') return { useMeasurementReport: () => reportState };
    if (request === '@/app/i18n') return { defineFeatureMessages: (namespace) => ({ get: () => messages(namespace) }) };
    if (request === '@/app/providers/AppProviders') return { useAppServices: () => ({ auth: { getSessionGeneration: () => 1, isAuthenticatedAt: () => true } }) };
    if (request === '@/app/auth/useAuthState') return { useAuthState: () => ({ status: 'authenticated' }) };
    if (request.endsWith('/styles') || request === './styles') return styles;
    if (request === '@/shared/graphics') return { HealthIndicatorArtwork: original.call(this, path.join(root, 'shared/graphics/illustrations/HealthIndicatorArtwork/HealthIndicatorArtwork.js'), parent, isMain).HealthIndicatorArtwork, ArrowRight: 'ArrowRight', CircleCheck: 'CircleCheck', XinmuLogo: 'Logo' };
    if (request === '@/shared/components/AppText') return { AppText: 'AppText' };
    if (request === '@/shared/components/ActionButton') return { ActionButton: (props) => ({ type: 'ActionButton', props: { ...props, children: props.label } }) };
    if (request === '@/shared/components/PageContainer') return { PageContainer: 'PageContainer' };
    if (request === '@/shared/components/LoadingIndicator') return { LoadingIndicator: 'LoadingIndicator' };
    if (request === '@/shared/components/PulseWaveChart') return { PulseWaveChart: 'PulseWaveChart' };
    if (request.startsWith('@/')) return original.call(this, path.join(root, request.slice(2)), parent, isMain);
    return original.call(this, request, parent, isMain);
  };
  try {
    theme = require(path.join(root, 'shared/theme/theme.js')).lightTheme;
    return action();
  } finally { Module._load = original; }
}
function render(node, nodes = []) {
  if (Array.isArray(node)) { node.forEach((child) => render(child, nodes)); return nodes; }
  if (node == null || typeof node === 'boolean') return nodes;
  if (typeof node !== 'object') { nodes.push({ text: String(node) }); return nodes; }
  if (typeof node.type === 'function') return render(node.type(node.props), nodes);
  nodes.push(node); render(node.props?.children, nodes); return nodes;
}
function component(file, name, props = {}) {
  return render(require(path.join(root, file))[name](props));
}
const text = (nodes) => nodes.filter((node) => node.text).map((node) => node.text).join(' ');
const { adaptMeasurementResult } = require(path.join(root, 'app/measurement/resultAdapter.js'));
function report(allFailed = false, failedKey = null) {
  const failed = { status: 'FAILED', result: null, failureCode: 'INFERENCE.QUALITY_REJECTED', qualityFailure: { reason: 'LOW_SCORE', details: { score: 61.25, threshold: 70 } } };
  return adaptMeasurementResult({ taskId: 42, status: 'SUCCEEDED', modelCode: 'ppg.active.offline.all', isExample: false, submittedAt: '2026-11-23 08:30:00', result: { outcome: allFailed ? 'ALL_FAILED' : 'PARTIALLY_SUCCEEDED', results: {
    hr: { algorithmKey: 'ppg.active.offline.hr.v1', ...(allFailed || failedKey === 'hr' ? failed : { status: 'SUCCEEDED', result: { hr: 79.5, quality: { score: 88, threshold: 70 } } }) },
    br: { algorithmKey: 'ppg.active.offline.br.v1', ...(allFailed || failedKey === 'br' ? failed : { status: 'SUCCEEDED', result: { br: 15.2, quality: { score: 81, threshold: 72 } } }) },
    spo2: { algorithmKey: 'ppg.active.offline.spo2.v1', ...failed },
    diabetes: { algorithmKey: 'ppg.active.offline.diabetes.v1', ...failed },
  } } });
}

test('指尖部分成功保留完成标题和有效值，质量拒绝仅改失败卡且血氧保留空底轨', () => withNativeHost(() => {
  const current = report();
  const nodes = component('pages/measurement/FingertipResults/FingertipResultSummary/FingertipResultSummary.js', 'FingertipResultSummary', { report: current });
  const content = text(nodes);
  assert.ok(content.includes('检测完成'));
  assert.ok(content.includes('79'));
  assert.ok(content.includes('信号质量过低'));
  assert.equal(content.includes('98'), false);
  assert.equal(nodes.filter((node) => node.type === 'Line' && node.props.stroke === theme.colors.border.default).length, 15);
  assert.equal(nodes.filter((node) => node.text === copy.fingertipResults.summaryDisclaimer).length, 1);
}));

test('HR与BR任一失败只隐藏该项读数，摘要仍展示另一项真实结果', () => withNativeHost(() => {
  for (const [failedKey, visibleValue, hiddenValue] of [['hr', '15', '79'], ['br', '79', '15']]) {
    const current = report(false, failedKey);
    const nodes = component('pages/measurement/FingertipResults/FingertipResultSummary/FingertipResultSummary.js', 'FingertipResultSummary', { report: current });
    const content = text(nodes);
    assert.ok(content.includes('检测完成'));
    assert.ok(content.includes(visibleValue));
    assert.equal(content.includes(hiddenValue), false);
    assert.ok(content.includes('信号质量过低'));
  }
}));

test('失败分类仅提供对应重取或重测，不显示声明和详情操作', () => withNativeHost(() => {
  for (const kind of ['detection', 'query', 'creation']) {
    let called = 0;
    const nodes = component('pages/measurement/MeasurementFailure/MeasurementFailure.js', 'MeasurementFailure', { kind, messages: messages('fingertipResults'), onRetry: () => called++ });
    const actions = nodes.filter((node) => node.type === 'ActionButton');
    assert.equal(actions.length, 1);
    assert.equal(actions[0].props.label, kind === 'query' ? '重新获取结果' : '重新检测');
    actions[0].props.onPress(); assert.equal(called, 1);
    assert.equal(text(nodes).includes('医学诊断'), false);
    assert.equal(text(nodes).includes('查看详细结果'), false);
  }
}));

test('两种详细报告首次只有顶栏和加载，获取失败不泄露旧报告或声明', () => withNativeHost(() => {
  for (const type of ['Fingertip', 'BloodPressure']) {
    const file = `pages/measurement/${type}Results/${type}ResultsScreen.js`;
    const name = `${type}ResultsScreen`;
    reportState = { task: undefined, report: null, error: false, refresh() {} };
    const initial = component(file, name);
    assert.ok(text(initial).includes('详细结果'));
    assert.equal(initial.filter((node) => node.type === 'LoadingIndicator').length, 1);
    assert.equal(text(initial).includes('医学诊断'), false);
    reportState = { report: report(), error: true, refresh() {} };
    const failure = component(file, name);
    assert.ok(text(failure).includes('结果获取失败'));
    assert.equal(text(failure).includes('79'), false);
    assert.equal(text(failure).includes('医学诊断'), false);
  }
}));

test('有效指尖部分报告只保留一次声明，失败项解读不附成功建议', () => withNativeHost(() => {
  reportState = { task: undefined, report: report(), error: false, refresh() {} };
  const nodes = component('pages/measurement/FingertipResults/FingertipResultsScreen.js', 'FingertipResultsScreen');
  assert.equal(nodes.filter((node) => node.text === copy.fingertipResults.disclaimer).length, 1);
  assert.equal(text(nodes).includes(copy.fingertipResults.oxygenSaturationAdvice), false);
  assert.equal(text(nodes).includes(copy.fingertipResults.riskGuidance), false);
}));

test('风险在简要面板和详细总览卡分两行，指标解读保持完整单行等级', () => withNativeHost(() => {
  for (const [level, stacked, inline] of [[0, '较低\n风险', '较低风险'], [1, '中\n风险', '中风险'], [2, '较高\n风险', '较高风险']]) {
    const current = report();
    current.metrics.diabetesRisk = { ...current.metrics.diabetesRisk, status: 'succeeded', riskLevel: level, readings: [{ code: 'diabetes_probability', value: .3, unit: 'ratio' }], quality: null, failureReason: undefined };
    const summary = component('pages/measurement/FingertipResults/FingertipResultSummary/FingertipResultSummary.js', 'FingertipResultSummary', { report: current });
    reportState = { task: undefined, report: current, error: false, refresh() {} };
    const detail = component('pages/measurement/FingertipResults/FingertipResultsScreen.js', 'FingertipResultsScreen');
    assert.ok(summary.some((node) => node.text === stacked));
    assert.ok(detail.some((node) => node.type === 'RiskReading' && node.props.children === stacked && node.props.numberOfLines === 2));
    assert.ok(detail.some((node) => node.type === 'AppText' && node.props.children === inline && node.props.numberOfLines === 1));
  }
}));

test('波形首次加载与缺文件仅替换原画布，范围不伪造且没有重试操作', () => withNativeHost(() => {
  const base = { taskId: 42, status: 'SUCCEEDED', isExample: false, modelCode: 'ppg.active.offline.hr' };
  for (const available of [true, false]) {
    const task = { ...base, result: { output_files: available ? { processed_ppg: 'opaque' } : {} } };
    const nodes = component('pages/measurement/ReportWaveform/ReportWaveform.js', 'ReportWaveform', { task, kind: 'ppg', title: '脉搏波', labels: messages('fingertipResults') });
    assert.ok(text(nodes).includes(available ? '正在获取波形' : '波形暂时无法获取'));
    assert.equal(nodes.filter((node) => node.text === '--').length, 2);
    assert.equal(nodes.filter((node) => node.type === 'ActionButton').length, 0);
  }
}));

test('指尖详情按原始值输出评估标签与三色分色，失败隐藏标签，并修正心率参考区间与动态结论', () => withNativeHost(() => {
  const buildFingertip = ({ hr = 72, br = 16, spo2 = 98, riskLevel = 0, failSpo2 = false } = {}) => adaptMeasurementResult({
    taskId: 88, status: 'SUCCEEDED', modelCode: 'ppg.active.offline.all', isExample: false, submittedAt: '2026-11-23 08:30:00',
    result: {
      outcome: failSpo2 ? 'PARTIALLY_SUCCEEDED' : 'ALL_SUCCEEDED',
      results: {
        hr: { algorithmKey: 'ppg.active.offline.hr.v1', status: 'SUCCEEDED', result: { hr, quality: { score: 92, threshold: 70 } } },
        br: { algorithmKey: 'ppg.active.offline.br.v1', status: 'SUCCEEDED', result: { br, quality: { score: 86, threshold: 70 } } },
        spo2: failSpo2
          ? { algorithmKey: 'ppg.active.offline.spo2.v1', status: 'FAILED', result: null, failureCode: 'INFERENCE.QUALITY_REJECTED', qualityFailure: { reason: 'NO_VALID_SIGNAL', details: null } }
          : { algorithmKey: 'ppg.active.offline.spo2.v1', status: 'SUCCEEDED', result: { spo2, quality: { score: 96, threshold: 70 } } },
        diabetes: { algorithmKey: 'ppg.active.offline.diabetes.v1', status: 'SUCCEEDED', result: { prob: 0.25, risk_level: riskLevel, quality: { score: 76, threshold: 70 } } },
      },
    },
  });

  // 正常态 + 心率参考区间 60–100 次/分 + 风险 0
  reportState = { task: undefined, report: buildFingertip({ hr: 72, br: 16, spo2: 98, riskLevel: 0 }), error: false, refresh() {} };
  const normalNodes = component('pages/measurement/FingertipResults/FingertipResultsScreen.js', 'FingertipResultsScreen');
  const normalText = text(normalNodes);
  assert.ok(normalText.includes('60–100 次/分'));
  assert.equal(normalText.includes('60–80 次/分'), false);
  const normalBadges = normalNodes.filter((node) => node.type === 'Assessment');
  assert.deepEqual(normalBadges.map((node) => [node.props.$tone, node.props.children]), [
    ['normal', '静息范围内'],
    ['normal', '静息范围内'],
    ['normal', '参考范围内'],
  ]);
  assert.ok(normalText.includes('心率反映每分钟心脏跳动的次数。本次静息心率处于常见成人参考范围。'));
  assert.ok(normalText.includes('呼吸率反映每分钟呼吸的次数。本次结果处于常见成人静息参考范围。'));
  assert.ok(normalText.includes('血氧饱和度反映血液中血红蛋白与氧结合的比例。本次估计结果处于常见参考范围。'));
  assert.ok(normalText.includes('本次筛查提示较低风险，不表示没有糖尿病，也不是血糖检测结果。'));

  // 原始边界值：hr 100.4 截断后为 100 但应判 high；br 11.9 应判 low；spo2 94.9 应判 low；风险 1 区分文案
  reportState = { task: undefined, report: buildFingertip({ hr: 100.4, br: 11.9, spo2: 94.9, riskLevel: 1 }), error: false, refresh() {} };
  const boundaryNodes = component('pages/measurement/FingertipResults/FingertipResultsScreen.js', 'FingertipResultsScreen');
  const boundaryText = text(boundaryNodes);
  assert.deepEqual(boundaryNodes.filter((node) => node.type === 'Assessment').map((node) => [node.props.$tone, node.props.children]), [
    ['high', '偏高'],
    ['low', '偏低'],
    ['low', '偏低'],
  ]);
  assert.ok(boundaryText.includes('心率反映每分钟心脏跳动的次数。本次心率高于常见成人静息参考范围。'));
  assert.ok(boundaryText.includes('呼吸率反映每分钟呼吸的次数。本次呼吸率低于常见成人静息参考范围。'));
  assert.ok(boundaryText.includes('血氧饱和度反映血液中血红蛋白与氧结合的比例。本次血氧估计结果低于常见参考范围。'));
  assert.ok(boundaryText.includes('本次筛查提示中风险，不表示患有糖尿病，也不是血糖检测结果。'));

  // 成员失败隐藏右上角评估标签（不残留 --），风险 2 文案区分
  reportState = { task: undefined, report: buildFingertip({ hr: 59.8, br: 20, spo2: 98, riskLevel: 2, failSpo2: true }), error: false, refresh() {} };
  const partialNodes = component('pages/measurement/FingertipResults/FingertipResultsScreen.js', 'FingertipResultsScreen');
  const partialText = text(partialNodes);
  const partialBadges = partialNodes.filter((node) => node.type === 'Assessment');
  assert.equal(partialBadges.length, 2);
  assert.deepEqual(partialBadges.map((node) => [node.props.$tone, node.props.children]), [
    ['low', '偏低'],
    ['normal', '静息范围内'],
  ]);
  assert.ok(partialText.includes('心率反映每分钟心脏跳动的次数。本次心率低于常见成人静息参考范围。'));
  assert.ok(partialText.includes('本次筛查提示较高风险，不表示患有糖尿病，也不是血糖检测结果。'));
}));

test('血压详细结果按原始双读数动态拼接整体与收缩压／舒张压区间结论', () => withNativeHost(() => {
  const buildBp = (sbp, dbp) => adaptMeasurementResult({
    taskId: 91, status: 'SUCCEEDED', modelCode: 'ppg_acc.active.offline.all', isExample: false, submittedAt: '2026-11-23 08:30:00',
    result: {
      outcome: 'ALL_SUCCEEDED',
      results: {
        bp: { algorithmKey: 'ppg_acc.active.offline.bp.v1', status: 'SUCCEEDED', result: { sbp, dbp, quality: { score: 82, threshold: 70 } } },
      },
    },
  });

  // 正常边界（原始 139.8/89.8 仍属正常）
  reportState = { task: undefined, report: buildBp(139.8, 89.8), error: false, refresh() {} };
  const normalText = text(component('pages/measurement/BloodPressureResults/BloodPressureResultsScreen.js', 'BloodPressureResultsScreen'));
  assert.ok(normalText.includes('本次估计血压为 139/89 mmHg，处于参考范围内。单次结果不能反映长期血压状况，建议结合多次测量观察变化。'));
  assert.ok(normalText.includes('心脏收缩时，血液对动脉血管壁产生的压力。本次估计收缩压处于参考范围内。'));
  assert.ok(normalText.includes('心脏舒张时，动脉血管内维持的压力。本次估计舒张压处于参考范围内。'));

  // 跨区间（高收缩压 + 低舒张压：整体偏高，分项各按自身区间）
  reportState = { task: undefined, report: buildBp(145.2, 55.4), error: false, refresh() {} };
  const crossText = text(component('pages/measurement/BloodPressureResults/BloodPressureResultsScreen.js', 'BloodPressureResultsScreen'));
  assert.ok(crossText.includes('本次估计血压为 145/55 mmHg，处于偏高区间。单次结果不能反映长期血压状况，建议结合多次测量观察变化。'));
  assert.ok(crossText.includes('心脏收缩时，血液对动脉血管壁产生的压力。本次估计收缩压高于参考范围。'));
  assert.ok(crossText.includes('心脏舒张时，动脉血管内维持的压力。本次估计舒张压低于参考范围。'));

  // 偏低
  reportState = { task: undefined, report: buildBp(86.4, 62.1), error: false, refresh() {} };
  const lowText = text(component('pages/measurement/BloodPressureResults/BloodPressureResultsScreen.js', 'BloodPressureResultsScreen'));
  assert.ok(lowText.includes('本次估计血压为 86/62 mmHg，处于偏低区间。单次结果不能反映长期血压状况，建议结合多次测量观察变化。'));
  assert.ok(lowText.includes('心脏收缩时，血液对动脉血管壁产生的压力。本次估计收缩压低于参考范围。'));
  assert.ok(lowText.includes('心脏舒张时，动脉血管内维持的压力。本次估计舒张压处于参考范围内。'));
}));
