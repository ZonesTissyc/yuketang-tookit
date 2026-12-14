<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { LayoutGrid, Pin, PinOff, ExternalLink, X, Settings, RefreshCw } from 'lucide-vue-next'
import { sendMessage } from '../messaging'
import { useStore } from './store'
import ProjectLinks from './ProjectLinks.vue'
import { useUpdates } from './updates'
const updates = useUpdates()
import type { Section } from '../shared/model'
const s = useStore(),
  route = useRoute(),
  pinned = ref(false)
defineEmits<{ refresh: [] }>()
function pin() {
  pinned.value = !pinned.value
  void sendMessage('drawer', { pin: pinned.value })
}
function expand() {
  void sendMessage('openPanel', {
    section: route.path.slice(1) as Section,
    ongoing: route.query.ongoing === '1',
  })
}
</script>
<template>
  <header>
    <LayoutGrid class="logo" />
    <h1>雨课堂工具助手</h1>
    <ProjectLinks />
    <button
      class="icon push"
      title="刷新"
      aria-label="刷新"
      :disabled="s.busy || !!s.loading"
      @click="$emit('refresh')"
    >
      <RefreshCw />
    </button>
    <button class="icon" :title="pinned ? '取消固定' : '固定侧栏'" :aria-pressed="pinned" @click="pin">
      <PinOff v-if="pinned" /><Pin v-else />
    </button>
    <button class="icon" title="在新标签页打开" @click="expand"><ExternalLink /></button>
    <button class="icon" title="关闭侧栏" @click="sendMessage('drawer', { close: true })"><X /></button>
  </header>
  <nav aria-label="助手导航">
    <RouterLink
      :to="s.direct ? '/files' : '/courses'"
      :class="{ 'router-link-active': route.path === '/files' }"
      >课件导出</RouterLink
    >
    <RouterLink to="/archive">课程归档</RouterLink>
    <RouterLink to="/members">课程成员</RouterLink>
    <RouterLink to="/tasks">下载任务</RouterLink>
    <RouterLink
      to="/settings"
      :class="{ 'new-release': updates.highlight }"
      :title="updates.highlight ? '设置 · 有新版本' : '设置'"
      aria-label="设置"
      ><Settings
    /></RouterLink>
  </nav>
</template>
