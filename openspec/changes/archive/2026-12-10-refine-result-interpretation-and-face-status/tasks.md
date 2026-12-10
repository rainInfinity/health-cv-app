# Tasks

## 1. 原生详细结果指标解读与文案同步（`apps/native`）

- [x] 1.1 在 `apps/native/src/app/i18n/locales/zh-CN.json` 与 `en-US.json` 中修正 `fingertipResults.heartRateReference` 为 `60–100 次/分`（`en-US` 同步），新增指尖评估标签文案、三项动态区间结论句、糖尿病风险 `0` 与 `1 / 2` 结论句以及血压整体与收缩压／舒张压动态结论语义键，运行 `pnpm --filter @health-cv-app/native run test` 验证 i18n 资源完整性测试通过
- [x] 1.2 更新 `apps/native/src/pages/measurement/FingertipResults/FingertipResultInterpretations/`（组件与样式），复用 `historyModel.ts` 的 `HISTORY_NORMAL_RANGES` 与 `classifyHistoryReading` 按原始数值生成评估标签与蓝／青／玫红三色分色、成员失败隐藏标签并拼接动态解读结论（含糖尿病风险区分 `0` 与 `1 / 2`），在 `measurement-results.test.cjs` 与 `measurement-presentation.test.cjs` 中补充边界值、三色、失败隐藏与文案单测并运行通过
- [x] 1.3 更新 `apps/native/src/pages/measurement/BloodPressureResults/BloodPressureResultsScreen.tsx`，按原始双读数复用 `classifyBloodPressure` 与 `HISTORY_NORMAL_RANGES.bloodPressure` 动态拼接整体及收缩压／舒张压解读结论句（成员失败不附带成功结论），在 `measurement-presentation.test.cjs` 中补充渲染单测并运行通过

## 2. 原生主动面部心率状态标签与防折行布局（`apps/native`）

- [x] 2.1 在 `zh-CN.json` 与 `en-US.json` 中将 `pages/face-measurement.noSignal` 由「无有效结果」精简为「无结果」（保留 `noSignalHint` 为「本轮未生成有效心率」），并在 `rppg-sync-results.test.cjs` 中核对 12 种状态标签均不超过 4 字且测试通过
- [x] 2.2 调整 `apps/native/src/pages/measurement/FaceMeasurement/FaceMeasurementScreen.tsx` 右侧状态列固定宽度与状态胶囊单行约束，确保常规竖屏、默认字号下全部 12 种状态标签单行不折行且不挤压心率读数与计时器，运行 `pnpm --filter @health-cv-app/native run typecheck` 验证通过

## 3. Web 设计稿与开发文档同步（`docs/design-demo`、`docs/development`）

- [x] 3.1 更新 `docs/design-demo/fingertip-results.js` 与 `docs/design-demo/styles.css`，为 `.result-assessment` 补齐 `is-low`（浅蓝底深蓝字）与 `is-high`（浅粉底深玫红字）分色并核对成员失败隐藏与 `.face-capture-status` 单行样式约束，确认不改动无关未提交样式
- [x] 3.2 同步更新 `docs/design-demo/README.md`（含修正遗留 `60–80 次/分`）、`docs/development/frontend-development.md` 与 `docs/development/measurement.md` 中的指尖／血压解读约定与面部「无结果」状态说明，核对无误改其他变更内容

## 4. 集成检查与双端实际运行验证

- [x] 4.1 运行全量原生类型检查与单元测试（`pnpm --filter @health-cv-app/native run typecheck && pnpm --filter @health-cv-app/native run test`）以及 `openspec validate refine-result-interpretation-and-face-status`，确认全部通过
- [x] 4.2 在端口 `4173` 的 `design-demo` 中实际打开指尖详细结果（含历史记录跳转出的偏低／正常／偏高分色及部分失败态）、血压详细结果与面部心率检测页，核查视觉分色、结论文案与状态胶囊单行展示
- [x] 4.3 在已启动的 Android 模拟器（`emulator-5554`）上通过开发包验证主动面部心率页状态列排版及详细结果页真实渲染，核对 `git status` 与 `git diff` 未覆盖或撤销 `refine-ui-motion` 无关改动
