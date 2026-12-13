<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { FolderOpen, FileText, RotateCw, X } from 'lucide-vue-next'
import { useStore, message } from './store'
import { active, defaultLocation, matchesSource, type ExportTask, type Phase } from '../shared/model'
import { sendMessage } from '../messaging'
const s = useStore()
const props = defineProps<{ ongoing: boolean }>()
const scoped = computed(() => {
  if (!props.ongoing) return s.tasks
  const connection = s.connection
  return connection
    ? s.tasks.filter(
        (t) => active.includes(t.phase) && matchesSource(t, connection.source, connection.hint.course),
      )
    : []
})
const course = computed(() => {
  const id = s.connection?.hint.course
  return id
    ? (scoped.value[0]?.file.lesson.course.name ?? s.courses.find((c) => c.id === id)?.name ?? '本课程')
    : ''
})
async function openFile(id: number) {
  try {
    await chrome.downloads.open(id)
  } catch (e) {
    s.notice = message(e)
  }
}
const names: Record<Phase, string> = {
  waiting: '等待中',
  reading: '读取课件',
  images: '获取图片',
  creating: '生成 PDF',
  saving: '保存文件',
  paused: '等待恢复',
  done: '已下载',
  failed: '下载失败',
  cancelled: '已取消',
}
const filter = ref('all')
const list = computed(() =>
  props.ongoing
    ? scoped.value
    : [...scoped.value]
        .reverse()
        .filter(
          (t) =>
            filter.value === 'all' ||
            (filter.value === 'active' ? active.includes(t.phase) : filter.value === t.phase),
        ),
)
const failed = computed(() => scoped.value.filter((t) => t.phase === 'failed'))
const paused = computed(() => scoped.value.filter((t) => t.phase === 'paused'))
const processing = computed(() => scoped.value.filter((t) => active.includes(t.phase)))
const completed = computed(() => s.tasks.filter((t) => t.phase === 'done').length)
async function action(t: ExportTask | ExportTask[], action: 'show' | 'cancel' | 'retry' | 'resume') {
  try {
    await sendMessage('control', {
      ids: (Array.isArray(t) ? t : [t]).map((item) => item.id),
      action,
      source: s.connection?.source,
    })
    await s.refreshTasks(false)
  } catch (e) {
    s.notice = message(e)
  }
}
async function batch(items: ExportTask[], name: 'cancel' | 'retry' | 'resume') {
  await action(items, name)
}
async function reconnect() {
  await s.load()
  if (!s.connection) {
    s.notice = s.error
    return
  }
  await batch(paused.value, 'resume')
}
onMounted(() => s.refreshTasks(!props.ongoing))
</script>
<template>
  <div class="tools">
    <template v-if="ongoing">
      <strong v-if="course" class="course-name">{{ course }}</strong>
      <strong>进行中 · {{ processing.length }} 份</strong>
      <RouterLink class="button" to="/tasks">全部任务</RouterLink>
    </template>
    <select v-else aria-label="任务筛选" v-model="filter">
      <option value="all">全部任务</option>
      <option value="active">进行中</option>
      <option value="paused">等待恢复</option>
      <option value="done">已下载</option>
      <option value="failed">下载失败</option>
      <option value="cancelled">已取消</option>
    </select>
    <span v-if="!ongoing" class="muted">{{ completed }} / {{ s.tasks.length }} 份已下载</span>
    <button class="push" v-if="processing.length" @click="batch(processing, 'cancel')">
      {{ ongoing && course ? '取消本课下载' : '取消全部' }}
    </button>
    <button v-if="failed.length" @click="batch(failed, 'retry')">
      重试失败项 ({{ failed.length }})
    </button>
  </div>
  <div class="notice" v-if="paused.length">
    有 {{ paused.length }} 份课件等待原账号重新连接。
    <button class="push" @click="reconnect">重新连接并恢复</button>
  </div>
  <p class="muted location">默认保存到 {{ defaultLocation }} / 各课程文件夹</p>
  <section class="scroll" :class="{ ongoing }">
    <article v-for="t in list" :key="t.id" class="line task">
      <FileText />
      <div class="title">
        <strong>{{ t.filename.split('/').at(-1) }}</strong>
        <small v-if="!ongoing"
          >{{ t.file.lesson.course.name }} · {{ new Date(t.created).toLocaleString('zh-CN') }}</small
        >
        <small v-else-if="!course">{{ t.file.lesson.course.name }}</small>
        <small v-if="t.error" class="error">{{ t.error }}</small>
        <progress v-if="active.includes(t.phase) && t.total" :value="t.pages" :max="t.total"></progress>
      </div>
      <span class="push status"
        >{{
          t.phase === 'done' && t.download?.exists !== 'present'
            ? t.download?.exists === 'missing'
              ? '文件已移除'
              : '待核对'
            : names[t.phase]
        }}<small v-if="t.total">{{ t.pages }} / {{ t.total }} 页</small></span
      >
      <button
        v-if="active.includes(t.phase) || t.phase === 'paused'"
        class="plain"
        @click="action(t, 'cancel')"
      >
        <X />取消
      </button>
      <button v-if="t.phase === 'paused'" @click="action(t, 'resume')">恢复</button>
      <button
        v-if="t.phase === 'done' && t.download?.exists === 'present'"
        @click="openFile(t.download.id)"
      >
        打开
      </button>
      <button v-if="t.phase === 'done' && t.download?.exists === 'present'" @click="action(t, 'show')">
        <FolderOpen />显示所在文件夹
      </button>
      <button
        v-if="!active.includes(t.phase) && t.phase !== 'paused'"
        class="plain"
        @click="action(t, 'retry')"
      >
        <RotateCw />{{ t.phase === 'done' ? '重新下载' : '重试' }}
      </button>
    </article>
    <div class="empty" v-if="!list.length">
      {{
        ongoing
          ? s.busy
            ? '正在读取任务…'
            : s.error || '当前没有进行中的下载，可在“全部任务”查看结果。'
          : '暂无符合条件的下载任务'
      }}
    </div>
  </section>
</template>
<style scoped>
.course-name {
  flex-basis: 100%;
  overflow-wrap: anywhere;
}
.location {
  margin-bottom: 8px;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.ongoing .task {
  display: grid;
  grid-template-columns: 16px minmax(0, 1fr) auto auto;
  gap: 8px;
}
.ongoing .task > .title,
.ongoing .status {
  min-width: 0;
}
.ongoing .task button {
  padding-inline: 4px;
}
</style>
