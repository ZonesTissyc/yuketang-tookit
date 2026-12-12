import './style.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { createRouter, createWebHashHistory } from 'vue-router'
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/:section(courses|files|archive|tasks|settings)', component: App },
    { path: '/:rest(.*)*', redirect: '/courses' },
  ],
})
createApp(App).use(createPinia()).use(router).mount('#app')
