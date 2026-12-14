import { receipt, deliver } from '../services/receipt'
import { navigation } from '../services/navigation'

import { installQueue } from '../services/queue'
import { installRoster } from '../services/roster'
import { installNaming } from '../services/naming'
import { onMessage } from '../messaging'
import { changeCourses } from '../integrations/archive'
import { refreshHome } from '../integrations/home'
export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    const version = chrome.runtime.getManifest().version
    if (reason === 'install') {
      void chrome.storage.local.set({ releasePrompt: 'welcome' })
      void chrome.tabs.create({ url: chrome.runtime.getURL('guide.html') })
    } else if (reason === 'update' && previousVersion !== version) {
      void chrome.storage.local.set({ releasePrompt: version })
    }
  })
  navigation(installQueue())
  installNaming()
  installRoster()
  onMessage('change', async ({ data, sender }) => {
    const verb = data.archive ? '归档' : '恢复'
    const target = receipt(sender, data.source.tabId)
    try {
      const result = await changeCourses(data)
      const failed = result.filter((r) => r.error).length
      const refreshFailed = failed < result.length && !(await refreshHome(data.source))
      await deliver(target, {
        text:
          verb + '成功 ' + (result.length - failed) + ' 门' + (failed ? '，失败 ' + failed + ' 门' : ''),
        tone: !failed ? 'success' : failed === result.length ? 'error' : 'warning',
        detail: refreshFailed ? '首页课程列表未更新，请手动刷新首页。' : undefined,
      })
      return result
    } catch (error) {
      await deliver(target, { text: verb + '失败，请检查课程状态', tone: 'error' })
      throw error
    }
  })
})
