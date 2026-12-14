import './style.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { sendMessage, onMessage } from '../../messaging'
import { toast } from '../../components/toast'
import { useStore } from '../../features/store'
import { createMemoryHistory, createRouter, createWebHashHistory } from 'vue-router'
const drawer = window !== window.top
const router = createRouter({
  history: drawer ? createMemoryHistory() : createWebHashHistory(),
  routes: [
    { path: '/:section(courses|files|archive|members|tasks|settings)', component: App },
    { path: '/:rest(.*)*', redirect: '/courses' },
  ],
})
async function start() {
  const app = createApp(App).use(createPinia())
  const s = useStore()
  const id = await sendMessage('ownTab', {})
  if (drawer) {
    s.drawer = true
    s.tabId = id
    const navigate = (section: unknown, ongoing = false, resume = false) => {
      if (resume && !router.currentRoute.value.query.ongoing) return
      if (
        typeof section === 'string' &&
        ['courses', 'archive', 'files', 'members', 'tasks', 'settings'].includes(section)
      )
        return router.replace('/' + section + (section === 'tasks' && ongoing ? '?ongoing=1' : ''))
    }
    window.addEventListener('message', (event) => {
      if (event.source === parent && /^https:\/\/([\w-]+\.)*yuketang\.cn$/.test(event.origin))
        navigate(event.data?.section, event.data?.ongoing === true, event.data?.resume === true)
    })
    const params = new URLSearchParams(location.search)
    await navigate(params.get('drawer') || 'courses', params.get('ongoing') === '1')
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role=dialog]'))
        void sendMessage('drawer', { close: true })
    })
  } else {
    onMessage('workspaceNotice', async ({ data }) => {
      if (data.tabId === id) toast(data.notice)
    })
  }
  app.use(router)
  await router.isReady()
  app.mount('#app')
}
void start()
