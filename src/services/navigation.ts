import { onMessage, sendMessage, type Display } from '../messaging'
import { connect } from '../integrations/client'
import { courses, scan } from '../integrations/api'
import { members } from '../integrations/members'
import { hint, site } from '../integrations/location'
import { active, matchesSource, type Section } from '../shared/model'
import type { installQueue } from './queue'

function display(tabId: number, data: Display) {
  return sendMessage('display', data, { tabId, frameId: 0 })
}
async function open(tab: chrome.tabs.Tab | undefined, section?: Section, ongoing?: boolean) {
  const base = chrome.runtime.getURL('workspace.html')
  const source = site(tab?.url) ? tab : undefined
  const destination =
    section ?? (hint(source?.url ?? '').course ? 'files' : source ? 'courses' : 'tasks')
  const context = hint(source?.url ?? '')
  const route = new URLSearchParams()
  if (ongoing && section === 'tasks') route.set('ongoing', '1')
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
export function navigation({ submit, ongoing }: ReturnType<typeof installQueue>) {
  async function show(tab: chrome.tabs.Tab, data: Display) {
    if (!tab.id) return
    if ('section' in data && (data.resume || data.section === 'files')) {
      const pending = await ongoing()
      if (pending.length) {
        const connection = await connect(tab.id).catch(() => null)
        if (
          connection &&
          !connection.hint.lesson &&
          pending.some(
            (task) =>
              active.includes(task.phase) &&
              matchesSource(task, connection.source, connection.hint.course),
          )
        ) {
          return display(tab.id, { section: 'tasks', ongoing: true })
        }
      }
    }
    return display(tab.id, data)
  }
  chrome.action.onClicked.addListener((tab) => {
    if (tab.id && site(tab.url))
      void show(tab, { resume: true, section: hint(tab.url!).course ? 'files' : 'courses' }).catch(() =>
        open(tab),
      )
    else void open(tab)
  })
  onMessage('ownTab', async ({ sender }) => sender.tab?.id ?? 0)
  onMessage('drawer', async ({ sender, data }) => {
    if (sender.tab?.id) await show(sender.tab, data)
  })
  onMessage('openPanel', ({ data, sender }) => open(sender.tab, data.section, data.ongoing))
  onMessage('connect', ({ data }) => connect(data.tabId))
  onMessage('courses', ({ data }) => courses(data.source, data.archive))
  onMessage('members', ({ data }) => members(data.source, data.course))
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
    await display(tab.id, { section: 'files' })
    return '请选择课件'
  })
}
