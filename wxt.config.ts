import { defineConfig } from 'wxt'

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: '雨课堂工具助手 - 批量导出课件 | 课程归档',
    description: '在雨课堂网页保存课件 PDF，批量下载和归档课程。',
    minimum_chrome_version: '116',
    permissions: ['storage', 'scripting', 'downloads', 'downloads.open', 'offscreen', 'alarms'],
    host_permissions: ['https://*.yuketang.cn/*'],
    web_accessible_resources: [{ resources: ['workspace.html'], matches: ['https://*.yuketang.cn/*'] }],
    action: { default_title: '打开雨课堂工具助手' },
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
  },
})
