# Spec Delta

## ADDED Requirements

### Requirement: 根导航提供单一权限设置页及关于与协议阅读页
应用 MUST 在单一根导航栈中移除独立 `LanguageInfo` 路由，将 `PermissionSettings` 收敛为无分区参数的单入口无底栏页面，并新增无产品底栏的 `About`、`AboutTerms` 与 `AboutPrivacy` 页面。从「我的」进入 `PermissionSettings` 或 `About` 后返回回到「我的」Tab；从 `About` 进入协议页后返回回到 `About`，不影响既有独立采集资源所有权。

#### Scenario: 权限设置与关于协议导航返回
- **WHEN** 用户从「我的」进入 `PermissionSettings` 或依次进入 `About`、`AboutTerms` 后逐级返回
- **THEN** 所有子页均无产品底栏，逐级返回依次回到 `About` 与「我的」Tab，且不停止正在运行的独立被动服务或传感器
