<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { FolderOpen, FileText, RotateCw, X } from 'lucide-vue-next'
import { useStore, message } from './store'
import { active, type ExportTask, type Phase } from '../shared/model'
import { sendMessage } from '../messaging'
const s = useStore()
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
  [...s.tasks]
    .reverse()
    .filter(
      (t) =>
        filter.value === 'all' ||
        (filter.value === 'active' ? active.includes(t.phase) : filter.value === t.phase),
    ),
)
const failed = computed(() => s.tasks.filter((t) => t.phase === 'failed'))
const paused = computed(() => s.tasks.filter((t) => t.phase === 'paused'))
const processing = computed(() => s.tasks.filter((t) => active.includes(t.phase)))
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
onMounted(() => s.refreshTasks())
</script>
<template>
  <div class="tools">
    <select aria-label="任务筛选" v-model="filter">
      <option value="all">全部任务</option>
      <option value="active">进行中</option>
      <option value="paused">等待恢复</option>
      <option value="done">已下载</option>
      <option value="failed">下载失败</option>
      <option value="cancelled">已取消</option>
    </select>
    <span class="muted">{{ completed }} / {{ s.tasks.length }} 份已下载</span>
    <button class="push" v-if="processing.length" @click="batch(processing, 'cancel')">取消全部</button>
    <button v-if="failed.length" @click="batch(failed, 'retry')">
      重试失败项 ({{ failed.length }})
    </button>
  </div>
  <div class="notice" v-if="paused.length">
    有 {{ paused.length }} 份课件等待原账号重新连接。
    <button class="push" @click="reconnect">重新连接并恢复</button>
  </div>
  <section class="scroll">
    <article v-for="t in list" :key="t.id" class="line task">
      <FileText />
      <div class="title">
        <strong>{{ t.filename.split('/').at(-1) }}</strong>
        <small
          >{{ t.file.lesson.course.name }} · {{ new Date(t.created).toLocaleString('zh-CN') }}</small
        >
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
      <button
        v-if="t.phase === 'done' && t.download?.exists === 'present'"
        title="显示所在目录"
        aria-label="显示所在目录"
        @click="action(t, 'show')"
      >
        <FolderOpen />
      </button>
      <button
        v-if="!active.includes(t.phase) && t.phase !== 'paused'"
        class="plain"
        @click="action(t, 'retry')"
      >
        <RotateCw />{{ t.phase === 'done' ? '重新下载' : '重试' }}
      </button>
    </article>
    <div class="empty" v-if="!list.length">暂无符合条件的下载任务</div>
  </section>
</template>
