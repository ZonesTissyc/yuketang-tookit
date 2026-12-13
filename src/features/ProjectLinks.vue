<script setup lang="ts">
import { ExternalLink } from 'lucide-vue-next'
import { repository } from '../shared/releases'
defineProps<{ rows?: boolean }>()
</script>
<template>
  <span class="project-links" :class="{ rows }">
    <a
      :href="repository"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="rows ? undefined : '在 GitHub 查看项目'"
      title="在 GitHub 查看项目"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 .7a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2.24c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.78 1.2 1.78 1.2 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.74-1.55-2.57-.29-5.27-1.29-5.27-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.47.11-3.05 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.75 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.71 5.38-5.29 5.67.42.36.79 1.06.79 2.14v3.18c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .7Z"
        />
      </svg>
      <template v-if="rows">GitHub 仓库<ExternalLink class="push" aria-hidden="true" /></template>
    </a>
    <a
      href="https://blog.ztcdream.com/"
      target="_blank"
      rel="noopener noreferrer"
      :aria-label="rows ? undefined : '访问作者的个人博客'"
      title="访问作者的个人博客"
    >
      <img src="/icons/blog-avatar.png" width="24" height="24" alt="" />
      <template v-if="rows">作者博客<ExternalLink class="push" aria-hidden="true" /></template>
    </a>
  </span>
</template>
<style scoped>
.project-links {
  display: inline-flex;
  color: var(--secondary);
}
img {
  border-radius: 50%;
}
a {
  display: grid;
  place-items: center;
  width: 28px;
  height: 32px;
  border-radius: 6px;
}
.rows {
  flex-direction: column;
  color: inherit;
}
.rows a {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 52px;
  padding-right: 8px;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  outline-offset: -2px;
}
.rows a:first-child > svg:first-child {
  margin-inline: 4px;
}
.push {
  color: var(--secondary);
}
a:hover,
a:focus-visible {
  color: var(--ink);
  background: #e9f1ff;
}
</style>
