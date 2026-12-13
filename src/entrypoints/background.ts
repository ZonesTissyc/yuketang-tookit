import { receipt, deliver } from '../services/receipt'
import { navigation } from '../services/navigation'

import { installQueue } from '../services/queue'
import { onMessage } from '../messaging'
import { changeCourses } from '../integrations/archive'
export default defineBackground(() => {
  navigation(installQueue())
  onMessage('change', async ({ data, sender }) => {
    const verb = data.archive ? '归档' : '恢复'
    const target = receipt(sender, data.source.tabId)
    try {
      const result = await changeCourses(data)
      const failed = result.filter((r) => r.error).length
      await deliver(target, {
        text:
          verb + '成功 ' + (result.length - failed) + ' 门' + (failed ? '，失败 ' + failed + ' 门' : ''),
        tone: !failed ? 'success' : failed === result.length ? 'error' : 'warning',
      })
      return result
    } catch (error) {
      await deliver(target, { text: verb + '失败，请检查课程状态', tone: 'error' })
      throw error
    }
  })
})
