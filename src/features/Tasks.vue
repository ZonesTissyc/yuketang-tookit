<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { FolderOpen, FileText, FileSpreadsheet, RotateCw, X } from 'lucide-vue-next'
import { useStore, message } from './store'
import {
  active,
  defaultLocation,
  matchesSource,
  rosterActive,
  rosterLocation,
  rosterMatches,
  type DownloadRecord,
  type ExportTask,
  type Phase,
  type RosterPhase,
  type RosterTask,
} from '../shared/model'
import { sendMessage } from '../messaging'
const s = useStore()
const props = defineProps<{ ongoing: boolean }>()
const rosterHint = '浏览器下载目录 / ' + rosterLocation.replaceAll('/', ' / ')
const pdfTasks = computed(() => {
  if (!props.ongoing) return s.tasks
  const connection = s.connection
  return connection
    ? s.tasks.filter(
        (t) => active.includes(t.phase) && matchesSource(t, connection.source, connection.hint.course),
      )
    : []
})
const rosterTasks = computed(() => {
  if (!props.ongoing) return s.rosters
  const connection = s.connection
  return connection
    ? s.rosters.filter(
        (t) => rosterActive.includes(t.phase) && rosterMatches(t, connection.source, connection.hint.course),
      )
    : []
})
const course = computed(() => {
  const id = s.connection?.hint.course
  if (!id) return ''
  return (
    s.courses.find((c) => c.id === id)?.name ??
    pdfTasks.value.find((t) => t.file.lesson.course.id === id)?.file.lesson.course.name ??
    rosterTasks.value.find((t) => t.course.id === id)?.course.name ??
    '本课程'
  )
})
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
const rosterNames: Record<RosterPhase, string> = {
  saving: '保存中',
  done: '已保存',
  failed: '保存失败',
}
/** 浏览器里的文件可能被用户移走，完成态优先按实际存在情况显示。 */
function removed(download?: DownloadRecord) {
  if (download?.exists === 'missing') return '文件已移除'
  return download?.exists === 'present' ? '' : '待核对'
}
interface Row {
  id: string
  kind: 'pdf' | 'roster'
  name: string
  course: string
  created: number
  phase: Phase | RosterPhase
  status: string
  error: string
  download?: DownloadRecord
  pages: number
  total: number
  task?: ExportTask
  roster?: RosterTask
}
function pdfRow(t: ExportTask): Row {
  return {
    id: t.id,
    kind: 'pdf',
    name: t.filename.split('/').at(-1) ?? t.filename,
    course: t.file.lesson.course.name,
    created: t.created,
    phase: t.phase,
    status: t.phase === 'done' ? removed(t.download) || names.done : names[t.phase],
    error: t.error,
    download: t.download,
    pages: t.pages,
    total: t.total,
    task: t,
  }
}
function rosterRow(t: RosterTask): Row {
  return {
    id: t.id,
    kind: 'roster',
    name: t.filename.split('/').at(-1) ?? t.filename,
    course: t.course.name,
    created: t.created,
    phase: t.phase,
    status: t.phase === 'done' ? removed(t.download) || rosterNames.done : rosterNames[t.phase],
    error: t.error,
    download: t.download,
    pages: 0,
    total: 0,
    roster: t,
  }
}
const type = ref('all')
const location = computed(() => {
  if (type.value === 'roster') return '成员名单默认保存到 ' + rosterHint + ' / 各课程文件夹'
  if (type.value === 'pdf') return '课件默认保存到 ' + defaultLocation + ' / 各课程文件夹'
  return '课件与名单分别保存到 浏览器下载目录 / 雨课堂(yuketang-tookit) / 课件导出、成员名单 / 各课程文件夹'
})
const typed = computed(() => {
  const rows: Row[] = []
  if (type.value !== 'roster') rows.push(...pdfTasks.value.map(pdfRow))
  if (type.value !== 'pdf') rows.push(...rosterTasks.value.map(rosterRow))
  return rows.sort((a, b) => b.created - a.created)
})
const bucket = (row: Row) =>
  active.includes(row.phase as Phase) || row.phase === 'saving' ? 'active' : row.phase
const filter = ref('all')
const list = computed(() =>
  props.ongoing ? typed.value : typed.value.filter((r) => filter.value === 'all' || bucket(r) === filter.value),
)
const done = computed(() => typed.value.filter((r) => r.phase === 'done').length)
const running = computed(() => typed.value.filter((r) => bucket(r) === 'active').length)
const failed = computed(() => pdfTasks.value.filter((t) => t.phase === 'failed'))
const paused = computed(() => pdfTasks.value.filter((t) => t.phase === 'paused'))
const processing = computed(() => pdfTasks.value.filter((t) => active.includes(t.phase)))
async function openFile(id: number) {
  try {
    await chrome.downloads.open(id)
  } catch (e) {
    s.notice = message(e)
  }
}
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
async function locate(row: Row) {
  if (row.task) return action(row.task, 'show')
  if (!row.roster) return
  try {
    await sendMessage('rosterControl', { action: 'show', id: row.roster.id })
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
      <strong>进行中 · {{ running }} 份</strong>
      <RouterLink class="button" to="/tasks">全部任务</RouterLink>
    </template>
    <template v-else>
      <select aria-label="任务类型" v-model="type">
        <option value="all">全部类型</option>
        <option value="pdf">课件导出</option>
        <option value="roster">成员名单</option>
      </select>
      <select aria-label="任务筛选" v-model="filter">
        <option value="all">全部状态</option>
        <option value="active">进行中</option>
        <option value="paused">等待恢复</option>
        <option value="done">已完成</option>
        <option value="failed">失败</option>
        <option value="cancelled">已取消</option>
      </select>
      <span class="muted">{{ done }} / {{ typed.length }} 份已完成</span>
    </template>
    <button class="push" v-if="type !== 'roster' && processing.length" @click="batch(processing, 'cancel')">
      {{ ongoing && course ? '取消本课下载' : '取消全部' }}
    </button>
    <button v-if="type !== 'roster' && failed.length" @click="batch(failed, 'retry')">
      重试失败项 ({{ failed.length }})
    </button>
  </div>
  <div class="notice" v-if="type !== 'roster' && paused.length">
    有 {{ paused.length }} 份课件等待原账号重新连接。
    <button class="push" @click="reconnect">重新连接并恢复</button>
  </div>
  <p class="muted location">{{ location }}</p>
  <section class="scroll" :class="{ ongoing }">
    <article v-for="r in list" :key="r.id" class="line task">
      <component :is="r.kind === 'roster' ? FileSpreadsheet : FileText" />
      <div class="title">
        <strong>{{ r.name }}</strong>
        <small v-if="!ongoing">{{ r.course }} · {{ new Date(r.created).toLocaleString('zh-CN') }}</small>
        <small v-else-if="!course">{{ r.course }}</small>
        <small v-if="r.error" class="error">{{ r.error }}</small>
        <progress v-if="r.total && bucket(r) === 'active'" :value="r.pages" :max="r.total"></progress>
      </div>
      <span class="push status"
        >{{ r.status }}<small v-if="r.total">{{ r.pages }} / {{ r.total }} 页</small></span
      >
      <button
        v-if="r.task && (active.includes(r.task.phase) || r.task.phase === 'paused')"
        class="plain"
        @click="action(r.task, 'cancel')"
      >
        <X />取消
      </button>
      <button v-if="r.task?.phase === 'paused'" @click="action(r.task, 'resume')">恢复</button>
      <button v-if="r.phase === 'done' && r.download?.exists === 'present'" @click="openFile(r.download.id)">
        打开
      </button>
      <button v-if="r.phase === 'done' && r.download?.exists === 'present'" @click="locate(r)">
        <FolderOpen />显示所在文件夹
      </button>
      <button
        v-if="r.task && !active.includes(r.task.phase) && r.task.phase !== 'paused'"
        class="plain"
        @click="action(r.task, 'retry')"
      >
        <RotateCw />{{ r.task.phase === 'done' ? '重新下载' : '重试' }}
      </button>
      <RouterLink v-if="r.roster?.phase === 'failed'" class="button" to="/members"
        ><RotateCw />重新导出</RouterLink
      >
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
