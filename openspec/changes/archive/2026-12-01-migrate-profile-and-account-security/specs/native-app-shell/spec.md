# Spec Delta

## ADDED Requirements

### Requirement: 根导航提供无底栏个人资料三页
应用 MUST 在单一根导航栈中提供无产品底栏的 `Profile`、`ProfileAccount` 与 `ProfileHealth` 三个独立页面。从「我的」进入 `Profile`，再由 `Profile` 分别进入 `ProfileAccount` 或 `ProfileHealth`；编辑页返回回到 `Profile`，`Profile` 返回回到「我的」Tab；账号或密码修改成功后清理会话并跳转至 `Login`。

#### Scenario: 个人资料三级导航与返回
- **WHEN** 已登录用户依次进入 `Profile` 与 `ProfileHealth`，随后逐级返回
- **THEN** 三页均无产品底栏，逐级返回依次回到 `Profile` 与「我的」Tab，不破坏独立采集资源所有权
