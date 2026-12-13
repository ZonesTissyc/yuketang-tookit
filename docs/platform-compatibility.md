# 平台适配

以长江雨课堂学生端为验证目标。其他 HTTPS 雨课堂子域在路径、接口或登录机制不一致时可能无法使用。扩展要求 Chromium 116 或以上，实测环境见[验收报告](verification-1.1.md)。

| 场景 | 页面结构和行为 |
| --- | --- |
| 首页 | /v2/web/index 的“我听的课”下的 .index_search_container |
| 学习日志 | /v2/web/studentLog/课程 ID 的 .log .radioTab > .el-radio-group |
| 课堂报告 | /v2/web/student-lesson-report/课程 ID/课堂 ID/活动 ID 的课堂标题 |
| 课件预览 | 同域 /m/v2/lesson/student/ 子页面的打印按钮附近 |

网页增强使用独立样式的 Shadow DOM。页面切换或内容延迟出现时重新检查挂载位置。锚点缺失时不向页面其他位置插入按钮。可在设置中关闭网页增强，工具栏入口仍保留。

接入其他平台需确认学生身份、课程标识、登录状态、资源域名、归档回读和教学活动字段。禁止猜测未开放的课件页或使用未授权的资源地址。
