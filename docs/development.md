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

自动化测试使用临时配置和本地 HTTPS 图片服务。证书仅供该次测试浏览器会话使用。测试报告输出目录会在下一次运行时重置。用 YKT_SCREENSHOTS 指定额外的界面截图保存目录。不要将测试输出指向已有下载目录。

## 开发检查

- 业务代码使用严格 TypeScript。新增接口在站点适配层定义运行时校验。
- 所有测试使用隔离配置。真实账号写入需要用户明确授权，并核对写入前后的状态。
- 提交前检查类型、单元测试、端到端测试、构建和 git diff --check。提交信息使用中文。
- 商店更新须沿用原 Edge 条目，不创建重复条目。本地加载的扩展 ID 与商店 ID 可能不同。
