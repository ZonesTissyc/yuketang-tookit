<script setup lang="ts">
import DrawerHeader from '../../features/DrawerHeader.vue'
import ProjectLinks from '../../features/ProjectLinks.vue'
import ReleasePrompt from '../../features/ReleasePrompt.vue'
import { useUpdates } from '../../features/updates'
import Tasks from '../../features/Tasks.vue'
import Settings from '../../features/Settings.vue'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  BookOpen,
  Files,
  Archive,
  Settings2,
  ArrowDownToLine,
  RefreshCw,
  PanelLeft,
  ExternalLink,
  Users,
  X,
} from 'lucide-vue-next'
import { useStore } from '../../features/store'
import Courses from '../../features/Courses.vue'
import FilesPanel from '../../features/Files.vue'
import Members from '../../features/Members.vue'
import { active } from '../../shared/model'
import { sendMessage } from '../../messaging'
import ArchiveDialog from '../../features/ArchiveDialog.vue'
import { message } from '../../features/store'
const dialog = ref<InstanceType<typeof ArchiveDialog>>()
const archived = ref(false)
const archiveState = ref('')
const route = useRoute(),
  s = useStore()
const sections = [
  { path: '/courses', name: '我的课程', icon: BookOpen },
  { path: '/files', name: '课件管理', icon: Files },
  { path: '/archive', name: '课程归档', icon: Archive },
  { path: '/members', name: '课程成员', icon: Users },
  { path: '/tasks', name: '下载任务', icon: ArrowDownToLine },
  { path: '/settings', name: '设置', icon: Settings2 },
]
const section = computed(() => sections.find((n) => n.path === route.path))
const pending = computed(() => s.tasks.filter((t) => active.includes(t.phase)).length)
const updates = useUpdates()
const collapsed = ref(false)
const origin = computed(() => s.connection?.source.origin)
function refresh() {
  if (route.path === '/tasks') void s.refreshTasks()
  else if (route.path === '/members' && s.memberPick) void s.loadMembers(s.memberPick, true)
  else void reload()
}
async function reload(tabId?: number) {
  await s.load(tabId)
  const { course, lesson } = s.connection?.hint ?? {}
  if (s.drawer) {
    s.direct = !!course
    s.scope = course ? [course] : s.scope.filter((id) => s.courses.some((c) => c.id === id))
    if (course && !s.courses.some((c) => c.id === course)) s.error = '当前课程不在可访问的课程列表中'
    if (s.scope.length && route.path !== '/tasks') await s.scan(s.scope, lesson)
  } else if (route.path === '/files' && course) await s.scan([course], lesson)
}
watch(
  () => route.fullPath,
  () => {
    if (!section.value) return
    s.notice = ''
    if (s.drawer && route.path === '/archive') archived.value = false
    const id = Number(route.query.from)
    if (id || (!s.ready && !s.busy)) void reload(id || undefined)
    else if (
      s.drawer &&
      s.direct &&
      route.path === '/files' &&
      !s.busy &&
      !s.loading &&
      s.scope.some((course) => !s.files[course])
    )
      void s.scan(s.scope)
  },
  { immediate: true },
)
watch(
  () => [route.path, s.connection, s.busy, archived.value],
  async (_, __, onCleanup) => {
    if ((s.drawer && !archived.value) || route.path !== '/archive' || !s.connection || s.busy) return
    let alive = true
    onCleanup(() => {
      alive = false
    })
    archiveState.value = '正在读取归档…'
    try {
      const list = await sendMessage('courses', { source: s.connection.source, archive: true })
      if (alive) {
        s.archived = list
        archiveState.value = ''
      }
    } catch (e) {
      if (alive) archiveState.value = message(e)
    }
  },
  { immediate: true },
)
let timer = 0
function changed(changes: Record<string, chrome.storage.StorageChange>) {
  if (changes.taskRevision && !timer) {
    timer = window.setTimeout(() => {
      timer = 0
      void s.refreshTasks(false)
    }, 120)
  }
}
onMounted(() => {
  void updates.start()
  if (route.path !== '/tasks') void s.refreshTasks()
  chrome.storage.local.onChanged.addListener(changed)
})
onUnmounted(() => {
  updates.stop()
  clearTimeout(timer)
  chrome.storage.local.onChanged.removeListener(changed)
})
</script>
<template>
  <div class="layout" :class="{ collapsed, drawer: s.drawer }">
    <aside v-if="!s.drawer">
      <div class="brand">
        <img src="/icons/icon-32.png" alt="" />
        <strong>雨课堂工具助手</strong>
        <ProjectLinks />
      </div>
      <nav aria-label="主导航">
        <RouterLink
          v-for="n in sections"
          :key="n.path"
          :to="n.path"
          :class="{ 'new-release': n.path === '/settings' && updates.highlight }"
          :title="n.name"
          :aria-label="n.name"
          ><component :is="n.icon" /><span>{{ n.name }}</span
          ><small v-if="n.path === '/tasks' && pending" class="push">{{ pending }}</small></RouterLink
        >
      </nav>
      <a
        class="source"
        :href="origin || 'https://changjiang.yuketang.cn/v2/web/index'"
        target="_blank"
        rel="noopener"
        title="打开雨课堂"
        ><ExternalLink /><span>{{
          origin?.includes('changjiang.') ? '长江雨课堂' : origin ? '雨课堂' : '前往登录'
        }}</span></a
      >
    </aside>
    <main>
      <DrawerHeader v-if="s.drawer" @refresh="refresh" />
      <header v-else>
        <button class="icon menu" aria-label="切换导航" @click="collapsed = !collapsed">
          <PanelLeft />
        </button>
        <h1>{{ section?.name }}</h1>
        <button
          class="icon push"
          aria-label="刷新"
          title="刷新"
          v-if="route.path !== '/settings'"
          :disabled="s.busy || !!s.loading"
          @click="refresh"
        >
          <RefreshCw />
        </button>
      </header>
      <ReleasePrompt v-if="s.drawer && route.path !== '/settings'" />
      <div role="status" class="notice" v-if="s.notice">
        {{ s.notice
        }}<button class="plain push" aria-label="关闭提示" @click="s.notice = ''"><X /></button>
      </div>
      <template v-if="['/courses', '/archive', '/files'].includes(route.path)">
        <div v-if="s.drawer && route.path === '/archive'" class="tools">
          <button :class="{ primary: !archived }" @click="archived = false">在读课程</button>
          <button :class="{ primary: archived }" @click="archived = true">已归档</button>
        </div>
        <div class="empty" v-if="s.busy && !s.connection">正在读取课程…</div>
        <div class="empty" v-else-if="s.error || !s.connection">
          <BookOpen />
          <p>{{ s.error || '正在连接雨课堂…' }}</p>
          <a
            class="button"
            href="https://changjiang.yuketang.cn/v2/web/index"
            target="_blank"
            rel="noopener"
            >打开长江雨课堂<ExternalLink
          /></a>
          <button @click="reload()">重新连接</button>
        </div>
        <Courses v-else-if="route.path === '/courses'" @change="dialog?.show(true)" />
        <Courses
          v-else-if="s.drawer && route.path === '/archive' && !archived"
          managing
          @change="dialog?.show(true)"
        />
        <div class="empty" v-else-if="route.path === '/archive' && archiveState">{{ archiveState }}</div>
        <Courses v-else-if="route.path === '/archive'" archive @change="dialog?.show(false)" />

        <FilesPanel v-else-if="route.path === '/files'" />
      </template>
      <Members v-else-if="route.path === '/members'" />
      <Tasks
        v-else-if="route.path === '/tasks'"
        :key="route.fullPath"
        :ongoing="route.query.ongoing === '1'"
      />
      <Settings v-else-if="route.path === '/settings'" />
      <ArchiveDialog ref="dialog" />
    </main>
  </div>
</template>
