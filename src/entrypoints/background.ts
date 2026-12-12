import { navigation } from '../services/navigation'

import { installQueue } from '../services/queue'
import { onMessage } from '../messaging'
import { changeCourses } from '../integrations/archive'
export default defineBackground(() => {
  navigation(installQueue())
  onMessage('change', ({ data }) => changeCourses(data))
})
