# 开发指南

已验证 Node.js 24、pnpm 11、Windows 及 Chromium 159。端到端测试还需要 PATH 中可调用的 OpenSSL。首次安装依赖后，WXT 自动准备类型。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

| 命令 | 用途 |
| --- | --- |
| pnpm typecheck | 准备 WXT 类型并运行 vue-tsc |
| pnpm test | Vitest 单元测试 |
| pnpm exec playwright install chromium | 安装与锁文件匹配的测试浏览器 |
| pnpm test:e2e | 构建并在隔离 Chromium 配置中回归 |
| pnpm build | 生成 .output/chrome-mv3 |
| pnpm build:edge | 生成 .output/edge-mv3 |
| pnpm zip | 在 .output 生成两个浏览器各自的安装包 |

在已安装 Edge 的 Windows 上验证 Edge 构建，可使用单独的 PowerShell 会话运行：

```powershell
pnpm build:edge
$env:YKT_BROWSER = 'msedge'
$env:BUILD_DIR = '.output/edge-mv3'
pnpm exec playwright test
```

自动化测试使用临时配置和本地 HTTPS 图片服务。证书仅供该次测试浏览器会话使用。测试结果默认写入 `test-results/`，下次运行时会重置。需要截图时可设置 `$env:YKT_SCREENSHOTS = '.local/screenshots'`。不要把测试输出写入 `docs/` 或已有下载目录。

历史验收记录及其专用截图保存在 [tests/verification/](../tests/verification/)。`docs/images/` 仅存放 README 和正式文档引用的配图。

## 开发检查

发布新版本时，在 `src/shared/releases.ts` 的更新日志首项填写与 `package.json` 一致的版本和中文摘要。手动安装版识别 GitHub 正式发布的三段数字版本，可带 v 前缀。首次安装测试使用独立 Chromium 配置。端到端测试模拟版本接口，不访问真实账号。未指定 YKT_FIXTURES 时，可用 YKT_SCREENSHOTS 生成 home、save、batch、archive 和 result 五张 PNG，核对后用于 `public/guide/`。

- 业务代码使用严格 TypeScript。新增接口在站点适配层定义运行时校验。
- 所有测试使用隔离配置。真实账号写入需要用户明确授权，并核对写入前后的状态。
- 提交前检查类型、单元测试、端到端测试、构建和 git diff --check。提交信息使用中文。
- 商店更新须沿用原 Edge 条目，不创建重复条目。本地加载的扩展 ID 与商店 ID 可能不同。
