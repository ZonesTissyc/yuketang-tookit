<script setup lang="ts">
import { computed } from 'vue'
import { useUpdates } from './updates'
import { changelog } from '../shared/releases'
const u = useUpdates()
const welcome = computed(() => u.prompt === 'welcome')
const notes = changelog.find((item) => item.version === u.version)
</script>
<template>
  <section v-if="u.prompt" class="release-prompt">
    <strong>{{ welcome ? '欢迎使用雨课堂工具助手' : '已更新至 v' + u.version }}</strong>
    <p v-if="welcome">第一次使用？看看如何保存课件、批量下载和归档课程。</p>
    <ul v-else-if="notes">
      <li v-for="text in notes.changes" :key="text">{{ text }}</li>
    </ul>
    <div>
      <a
        :href="welcome ? '/guide.html' : '/guide.html#updates'"
        target="_blank"
        rel="noopener"
        @click="u.close"
        >{{ welcome ? '查看使用指南' : '查看更新日志' }}</a
      >
      <button class="plain" @click="u.close">我知道了</button>
    </div>
  </section>
</template>
<style scoped>
.release-prompt {
  background: var(--wash);
  padding: 10px 12px 4px;
  border-radius: 6px;
  margin-bottom: 12px;
  font-size: 13px;
  max-height: 32vh;
  overflow: auto;
  flex: none;
}
p,
ul {
  margin: 4px 0;
  color: var(--secondary);
}
ul {
  padding-left: 18px;
}
div {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
a {
  color: var(--ink);
}
</style>
