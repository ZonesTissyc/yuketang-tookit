# 1.1 架构

WXT 构建 Manifest V3，扩展由网页内容脚本、Vue 管理页、后台 Service Worker 与离屏文档组成。

- 内容脚本监听路由和页面结构变化。点击按钮时将操作意图发送给后台。工具栏点击使用相同的导航逻辑，在雨课堂优先唤出右侧栏。侧栏在 Shadow DOM 内嵌入扩展页面，使用内存路由，不修改网站历史。仅向雨课堂开放 workspace.html。
- 管理页使用 Vue Router 和 Pinia 管理筛选、选择、归档确认和任务列表。未登录时仍能查看历史记录和设置。
- 后台通过类型化消息连接页面、读取课程、扫描课堂、提交归档和调度下载。用来源标签及账号约束操作，检查页面登录态后调用同域接口。
- 离屏文档使用单独的运行时端口接收图片清单并传回进度和临时 Blob URL。后台调用浏览器下载接口，等下载完成或中断后断开端口并清理文档。没有打印页或调试器依赖。

## 雨课堂接口

| 用途 | 路径 |
| --- | --- |
| 账号 | GET /v2/api/web/userinfo |
| 课程 | GET /v2/api/web/courses/list?identity=2 |
| 活动 | GET /v2/api/web/logs/learn/{classroomId} |
| 回顾 | GET /api/v3/classroom-report/student/review |
| 课堂小结 | GET /api/v3/lesson-summary/student |
| 课件 | GET /api/v3/lesson-summary/student/presentation |
| 已归档 | GET /v2/api/web/classroom_archive |
| 归档与恢复 | POST /v2/api/web/classroom_archive_set |

接口校验包括 HTTP 状态、业务码和字段结构。首页的 classroom_id 与归档页的 id 统一为字符串。课堂活动 type=14，courseware_id 用于查询课堂回顾。时间线中的 presentationId 或 pres 产生具体课件。同一课堂存在多份课件时，额外读取课堂小结的 presentations 标题作为列表中的课件名称，读取失败只退回序号，不影响扫描。长标识保持字符串精度。

## 下载与恢复

每次提交生成一组任务，每个文件单独记录。首条任务持久化通知目标、跳过数和发送标志。所有文件结束后向发起页面发送一次汇总，重试单独成批。队列顺序处理，每份最多四张图片并发。JPEG、PNG 原图直接嵌入，浏览器支持的其他格式转成 PNG。页面尺寸跟随图片像素比例。

任务保存在 IndexedDB。后台恢复时优先核对已经交给浏览器的下载，其他未完成文件重新读取。完成以 downloads 的 complete 状态为准。暂停和失败保留原因，用户可以取消、恢复或重试。

当前 Chromium 不再对 `blob:` 下载采用下载接口的 filename 参数，直接提交会落到下载目录根部并变成一段 UUID 名。因此每次交给浏览器前先把目标相对路径按临时地址登记到 session 存储，由 `downloads.onDeterminingFilename` 建议文件名与子目录，建议用过即删，避免后台回收后丢失或串名。

成员名单不走课件队列：页面现场生成 xlsx 并交给浏览器，后台只记录课程、人数、文件名和下载结果，写在独立的 `rosters` 仓库，完成后回发一条顶部提示。名单内容不落存储，因此失败项只提供重新导出。
