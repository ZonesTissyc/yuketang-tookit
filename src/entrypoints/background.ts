import { navigation } from '../services/navigation'

import { installQueue } from '../services/queue'
export default defineBackground(() => navigation(installQueue()))
