# 雨课堂工具助手 · yuketang-tookit

在雨课堂网页保存 PDF，按课程整理本地文件，批量归档和恢复旧课。面向 Edge 和 Chrome 的非官方 Manifest V3 扩展。当前版本 **1.0.0**，主要适配长江雨课堂学生端。

![管理页展示课程、教师和学期](docs/images/courses.png)

## 安装

1. 解压对应浏览器的 ZIP，找到含有 `manifest.json` 的目录。自行构建可参考[开发指南](docs/development.md)。
2. 打开 `edge://extensions/` 或 `chrome://extensions/`，启用开发者模式，选择“加载解压缩的扩展”。直接使用构建产物时选择 `.output/edge-mv3` 或 `.output/chrome-mv3`。
3. 刷新已打开的[长江雨课堂](https://changjiang.yuketang.cn/v2/web/index)页面，登录后进入“我听的课”。如果同时安装了旧版，建议测试时仅启用一个版本。

[原 Edge 加载项商店条目](https://microsoftedge.microsoft.com/addons/detail/imbcjaljdpbeegmdckaoefkalokkhfij)保留。本分支的 1.0.0 尚未发布到商店。

## 使用

- 课件预览页点击“保存 PDF”。同一堂课包含多份课件时，先选择要下载的项目。
- 课程页点击“导出课件”。首页点击“批量管理”，选择课程后再选择具体课件。
- 点击工具栏图标进入独立管理页。任务中心支持取消、重试、打开文件和显示所在目录。
- 在“我的课程”选择旧课并确认归档，在“课程归档”中恢复。操作会更改当前账号的首页列表。

文件默认放在浏览器下载目录下的 `雨课堂(yuketang-tookit)/课件导出/课程名称/`。无需选择或授权文件夹。浏览器策略仍可能要求确认下载。开始后可关闭管理页，请保留已登录的雨课堂来源页。

![选择已加载的课件并按日期筛选](docs/images/files.png)

## 范围与隐私

课件按账号有权访问的原图合成 PDF，无法保留幻灯片动画、备注和可编辑对象。只处理你有权保存的内容。扩展不上传课件，不保存登录凭据。旧版目录句柄和进行中的任务不会迁移，已有本地文件保持原样。

[使用和开发文档](docs/README.md) · [验收报告](docs/verification.md) · [MIT 许可证](LICENSE)
