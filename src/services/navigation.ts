import { onMessage } from '../messaging'
import { connect } from '../integrations/client'
import { courses, scan } from '../integrations/api'
import { hint, site } from '../integrations/location'
import type { Section, Presentation, Source } from '../shared/model'

async function open(tab: chrome.tabs.Tab | undefined, section?: Section) {
  const base = chrome.runtime.getURL('workspace.html')
  const source = site(tab?.url) ? tab : undefined
  const destination =
    section ?? (hint(source?.url ?? '').course ? 'files' : source ? 'courses' : 'tasks')
  const context = hint(source?.url ?? '')
  const route = new URLSearchParams()
  if (source?.id) route.set('from', String(source.id))
  if (context.course) route.set('course', context.course)
  if (context.lesson) route.set('lesson', context.lesson)
  const url = base + '#/' + destination + (route.size ? '?' + route : '')
  const existing = (await chrome.tabs.query({ url: base + '*' }))[0]
  if (!existing?.id) {
    await chrome.tabs.create({ url })
    return
  }
  await chrome.tabs.update(existing.id, { url, active: true })
  await chrome.windows.update(existing.windowId, { focused: true })
}
export function navigation(submit: (source: Source, file: Presentation) => Promise<number>) {
  chrome.action.onClicked.addListener((tab) => void open(tab))
  onMessage('openPanel', ({ data, sender }) => open(sender.tab, data.section))
  onMessage('connect', ({ data }) => connect(data.tabId))
  onMessage('courses', ({ data }) => courses(data.source, data.archive))
  onMessage('scan', ({ data }) => scan(data.source, data.course, data.lesson))
  onMessage('quick', async ({ sender }) => {
    const tab = sender.tab
    if (!tab?.id) throw Error('未找到来源页面')
    const { source, hint: where } = await connect(tab.id)
    if (where.course && where.lesson) {
      const course = (await courses(source)).find((c) => c.id === where.course)
      if (course) {
        const { files, errors } = await scan(source, course, where.lesson)
        const now = hint((await chrome.tabs.get(tab.id)).url ?? '')
        if (now.lesson !== where.lesson || now.course !== where.course) throw Error('课堂已切换')
        if (files.length === 1 && !errors.length)
          return (await submit(source, files[0]!)) ? '已加入下载' : '正在下载'
      }
    }
    await open(tab, 'files')
    return '请选择课件'
  })
}
