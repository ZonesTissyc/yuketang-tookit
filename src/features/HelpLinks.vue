<script setup lang="ts">
import { BookOpen, History, ExternalLink } from 'lucide-vue-next'
import { useUpdates } from './updates'
const u = useUpdates()
</script>
<template>
  <div v-if="u.channel" class="channel">
    <a :href="u.channel.url" target="_blank" rel="noopener noreferrer" @click="u.dismiss">
      {{
        u.highlight
          ? '发现新版本 v' + u.available + '，前往下载'
          : u.channel.manual
            ? '查看 GitHub 发布版本'
            : '由' + u.channel.label + '自动更新'
      }}
      <ExternalLink aria-hidden="true" />
    </a>
    <button v-if="u.highlight" class="plain push" @click="u.dismiss">忽略此版本</button>
  </div>
  <a class="help" href="/guide.html" target="_blank" rel="noopener"
    ><BookOpen />使用指南<ExternalLink class="push"
  /></a>
  <a class="help" href="/guide.html#updates" target="_blank" rel="noopener"
    ><History />更新日志<ExternalLink class="push"
  /></a>
</template>
<style scoped>
.channel,
.channel a,
.help {
  display: flex;
  align-items: center;
  gap: 10px;
}
.channel {
  font-size: 12px;
  color: var(--ink);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
}
.channel a {
  min-height: 32px;
}
.channel button {
  color: var(--secondary);
}
.help {
  min-height: 52px;
  padding: 0 8px 0 4px;
  gap: 14px;
  border-bottom: 1px solid var(--line);
  outline-offset: -2px;
}
.help:hover,
.help:focus-visible {
  background: #e9f1ff;
  color: var(--ink);
}
.push {
  color: var(--secondary);
}
</style>
