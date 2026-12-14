import { database } from '../storage/tasks'
import { onMessage } from '../messaging'
import { deliver, receipt } from './receipt'
import { lookup, waitForDownload } from './download'
import { problem } from '../integrations/client'
import { rosterFailed, rosterSaved } from '../shared/summary'
import type { RosterTask } from '../shared/model'

const notify = () => chrome.storage.local.set({ taskRevision: crypto.randomUUID() })

/**
 * 成员名单的 xlsx 由页面现场生成（成员数据不落存储），这里只跟踪浏览器写入结果，
 * 补上「下载任务」记录与完成提示。与课件队列分表存放，互不影响恢复逻辑。
 */
export function installRoster() {
  const db = database()
  const jobs: RosterTask[] = []
  const ready = db.then(async (d) => {
    jobs.push(...(await d.getAll('rosters')).sort((a, b) => a.created - b.created))
  })
  async function save(t: RosterTask) {
    await (await db).put('rosters', t)
    await notify()
  }
  onMessage('rosters', async ({ data }) => {
    await ready
    if (data.verify)
      for (const t of jobs)
        if (t.download && t.phase !== 'saving') {
          const found = await lookup(t.download.id)
          if (found.exists !== t.download.exists) {
            t.download = found
            // 只回写不广播，避免验证过程再触发一轮刷新。
            await (await db).put('rosters', t)
          }
        }
    return jobs.map((t) => ({ ...t }))
  })
  onMessage('rosterSave', async ({ data, sender }) => {
    await ready
    const target = receipt(sender, data.source.tabId)
    const task: RosterTask = {
      kind: 'roster',
      id: crypto.randomUUID(),
      source: data.source,
      course: data.course,
      count: data.count,
      created: Date.now(),
      phase: 'saving',
      filename: data.filename,
      error: '',
      download: { id: data.downloadId, exists: 'unknown' },
    }
    jobs.push(task)
    await save(task)
    try {
      // 名单没有取消入口，用永不触发的信号等浏览器写完。
      await waitForDownload(data.downloadId, new AbortController().signal)
      task.phase = 'done'
      task.download = await lookup(data.downloadId)
      await save(task)
      await deliver(target, rosterSaved(data.course.name, data.count))
    } catch (e) {
      task.phase = 'failed'
      task.error = problem(e)
      await save(task)
      await deliver(target, rosterFailed(task.error))
    }
    return { ...task }
  })
  onMessage('rosterControl', async ({ data }) => {
    await ready
    const task = jobs.find((t) => t.id === data.id)
    if (!task?.download) throw Error('下载记录不存在')
    await chrome.downloads.show(task.download.id)
  })
}
