# Release Candidate 流程

此流程只生成可下载的候选测试包，不创建 GitHub Release、不发布稳定版本，也不会自动更改版本号。

## 手动构建

1. 打开 GitHub 仓库的 **Actions**。
2. 选择 **Release Candidate**。
3. 点击 **Run workflow**，可填写候选标签。
4. 等待验证和打包步骤完成。
5. 从成功的运行记录下载 `anime-tavern-ui-rc-<run number>` artifact。

## 候选包内容

- npm tarball（`.tgz`）：实际安装包。
- SHA-256 校验文件（`.sha256`）。
- `BUILD-INFO.json`：包版本、manifest 版本、源码提交 SHA、构建运行编号、构建时间和验证步骤。

## 发布门槛

- `npm test` 必须通过。
- `npm run pack:check` 必须通过。
- `package.json` 与 `manifest.json` 版本必须一致。
- 候选包必须经过 TauriTavern 实机安装、启用、聊天交互、切换主题、停用和重新启用回归。
- 未完成实机验收前，不创建正式 V1.0 Release。

候选构建使用 GitHub Actions artifact，保留 30 天。候选包不代表兼容性已获实机确认。
