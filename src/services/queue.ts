import { database } from '../storage/tasks'
import {
  active,
  pathFor,
  recordKey,
  type ExportTask,
  type Source,
  type Presentation,
} from '../shared/model'
import { documentData } from '../integrations/api'
import { SessionError, problem, verify } from '../integrations/client'
import { downloadPdf, lookup, waitForDownload, withPdf } from './download'
import { downloadStarted, summary } from '../shared/summary'
import { receipt, deliver, type Receipt } from './receipt'
import { onMessage, sendMessage } from '../messaging'

const alarm = 'queue-recovery'
export function installQueue() {
  const jobs: ExportTask[] = []
  const db = database()
  const channel = new Set<string>()
  let current: { id: string; controller: AbortController } | undefined
  let running = false
  const notify = () => chrome.storage.local.set({ taskRevision: crypto.randomUUID() })
  async function save(t: ExportTask, patch: Partial<ExportTask>) {
    Object.assign(t, patch)
    await (await db).put('tasks', t)
    await notify()
  }
  async function settle(batch: string) {
    const items = jobs.filter((t) => t.batch === batch)
    const leader = items.find((t) => t.receipt && !t.receipt.sent)
    const target = leader?.receipt
    if (!leader || !target) return
    const result = summary(
      items.map((t) => t.phase),
      target.skipped,
    )
    if (result) {
      target.sent = true
      await (await db).put('tasks', leader)
      await deliver(target, result)
    }
    if (!target.standalone) {
      const done = items.filter((t) => !active.includes(t.phase) && t.phase !== 'paused').length
      const progress = result ? '' : done + '/' + items.length
      await sendMessage('display', { progress }, { tabId: target.tabId, frameId: 0 }).catch(() => {})
    }
  }
  async function run(t: ExportTask, signal: AbortSignal) {
    try {
      // 先核对上次已经交给浏览器的下载，避免后台重启后写出第二份。
      if (t.phase === 'saving') {
        const id =
          t.download?.id ??
          (t.pendingUrl ? (await chrome.downloads.search({ url: t.pendingUrl }))[0]?.id : undefined)
        if (id === undefined) throw Error('未找到下载记录，请先核对本地文件')
        await waitForDownload(id, signal)
        await save(t, { phase: 'done', download: await lookup(id), pendingUrl: undefined })
        return
      }
      await save(t, { phase: 'reading', pages: 0, total: 0, error: '' })
      const data = await documentData(t.source, t.file)
      signal.throwIfAborted()
      const filename = pathFor(t.file, data.title)
      await save(t, { phase: 'images', total: data.slides.length, filename })
      await withPdf(
        data.slides,
        signal,
        (n) => {
          if (!signal.aborted) {
            t.phase = n < 0 ? 'creating' : 'images'
            if (n >= 0) t.pages = n
            void notify()
          }
        },
        async (url) => {
          await verify(t.source)
          signal.throwIfAborted()
          await save(t, { phase: 'saving', pendingUrl: url })
          signal.throwIfAborted()
          const id = await downloadPdf(url, filename)
          await save(t, { download: { id, exists: 'unknown' } })
          await waitForDownload(id, signal)
          await save(t, { phase: 'done', pendingUrl: undefined, download: await lookup(id) })
        },
      )
    } catch (e) {
      const phase = signal.aborted ? 'cancelled' : e instanceof SessionError ? 'paused' : 'failed'
      await save(t, { phase, error: signal.aborted ? '' : problem(e), pendingUrl: undefined })
      if (phase === 'paused') {
        for (const j of jobs)
          if (j.phase === 'waiting' && j.source.tabId === t.source.tabId)
            await save(j, { phase, error: t.error })
      }
    }
  }
  async function drain() {
    if (running) return
    running = true
    try {
      while (true) {
        const job = jobs.find((t) => active.includes(t.phase))
        if (!job) break
        current = { id: job.id, controller: new AbortController() }
        await run(job, current.controller.signal)
        current = undefined
        await settle(job.batch)
      }
    } finally {
      running = false
      if (!jobs.some((j) => active.includes(j.phase))) await chrome.alarms.clear(alarm)
    }
  }
  function wake() {
    void chrome.alarms.create(alarm, { periodInMinutes: 1 })
    void drain()
  }
  const ready = db.then(async (d) => {
    jobs.push(...(await d.getAll('tasks')).sort((a, b) => a.created - b.created))
    for (const job of jobs.filter((j) => j.receipt && !j.receipt.sent)) await settle(job.batch)
    if (jobs.some((j) => active.includes(j.phase))) wake()
  })
  chrome.runtime.onStartup.addListener(() => void ready.then(drain))
  chrome.alarms.onAlarm.addListener((a) => {
    if (a.name === alarm) void ready.then(drain)
  })
  async function enqueue(
    source: Source,
    files: Presentation[],
    freshOnly: boolean,
    target: Receipt = { tabId: source.tabId, standalone: false, sent: false, skipped: 0 },
  ) {
    await ready
    await verify(source)
    const batch = crypto.randomUUID()
    const added: ExportTask[] = []
    try {
      for (const file of files) {
        const key = recordKey(source, file)
        const prior = jobs.filter((j) => j.key === key && j.phase === 'done' && j.download).at(-1)
        if (freshOnly && prior?.download) {
          const found = await lookup(prior.download.id)
          if (found.exists === 'present') continue
          if (found.exists === 'unknown') continue
        }
        if (channel.has(key) || jobs.some((j) => j.key === key && active.includes(j.phase))) continue
        channel.add(key)
        const t: ExportTask = {
          id: crypto.randomUUID(),
          key,
          batch,
          source,
          file,
          created: Date.now(),
          phase: 'waiting',
          filename: pathFor(file, ''),
          pages: 0,
          total: 0,
          error: '',
        }
        added.push(t)
      }
      target.skipped = files.length - added.length
      if (added.length) {
        added[0]!.receipt = target
        const tx = (await db).transaction('tasks', 'readwrite')
        for (const t of added) void tx.store.put(t)
        await tx.done
        jobs.push(...added)
        await deliver(target, downloadStarted(added.length))
        await notify()
        await settle(batch)
        wake()
      } else if (target.skipped) await deliver(target, summary([], target.skipped)!)
      return added.length
    } finally {
      for (const t of added) channel.delete(t.key)
    }
  }
  onMessage('enqueue', ({ data, sender }) =>
    enqueue(data.source, data.files, data.freshOnly, receipt(sender, data.source.tabId)),
  )
  onMessage('tasks', async ({ data }) => {
    await ready
    if (data.verify)
      for (const j of jobs)
        if (j.phase === 'done' && j.download) {
          const result = await lookup(j.download.id)
          if (j.download.exists !== result.exists) await save(j, { download: result })
        }
    return jobs.map(({ pendingUrl, ...t }) => t)
  })
  onMessage('control', async ({ data, sender }) => {
    await ready
    const items = jobs.filter((j) => data.ids.includes(j.id))
    const first = items[0]
    if (!first) throw Error('任务不存在')
    if (data.action === 'show') {
      if (first.download) await chrome.downloads.show(first.download.id)
      return
    }
    if (data.action === 'cancel') {
      for (const t of items) {
        if (current?.id === t.id) current.controller.abort()
        else if (t.phase === 'waiting' || t.phase === 'paused')
          await save(t, { phase: 'cancelled', error: '' })
      }
      for (const batch of new Set(items.map((t) => t.batch))) await settle(batch)
      return
    }
    const source = data.source ?? first.source
    const target = receipt(sender, source.tabId)
    if (first.phase === 'done') {
      if (recordKey(source, first.file) !== first.key) throw Error('请先连接原站点和原账号')
      await enqueue(source, [first.file], false, target)
      return
    }
    await verify(source)
    const retry = data.action === 'retry'
    const batch = crypto.randomUUID()
    const accepted: ExportTask[] = []
    for (const t of items) {
      if (
        recordKey(source, t.file) !== t.key ||
        jobs.some((j) => j.key === t.key && active.includes(j.phase))
      )
        continue
      if (retry) {
        if (!['cancelled', 'failed'].includes(t.phase)) continue
        if (jobs.some((j) => j.batch === t.batch && j.receipt && !j.receipt.sent))
          throw Error('请等本批下载结束后重试')
      } else if (t.phase !== 'paused') continue
      if (!accepted.some((j) => j.key === t.key)) accepted.push(t)
    }
    if (!accepted.length) throw Error('请检查原账号或进行中的下载')
    target.skipped = items.length - accepted.length
    const tx = (await db).transaction('tasks', 'readwrite')
    for (const t of accepted) {
      if (retry) {
        t.batch = batch
        t.receipt = t === accepted[0] ? target : undefined
      } else {
        const leader = jobs.find((j) => j.batch === t.batch && j.receipt)
        if (leader?.receipt) {
          leader.receipt.tabId = target.tabId
          leader.receipt.standalone = target.standalone
          void tx.store.put(leader)
        }
      }
      Object.assign(t, { source, phase: 'waiting', download: undefined, error: '', pages: 0, total: 0 })
      void tx.store.put(t)
    }
    await tx.done
    await deliver(target, downloadStarted(accepted.length))
    await notify()
    wake()
  })
  return {
    submit: (source: Source, file: Presentation) => enqueue(source, [file], false),
    ongoing: async () => {
      await ready
      return jobs.filter((t) => active.includes(t.phase))
    },
  }
}
