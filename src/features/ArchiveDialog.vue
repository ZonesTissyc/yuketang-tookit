<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
} from 'reka-ui'
import { useStore, message } from './store'
import { sendMessage } from '../messaging'
import type { Course } from '../shared/model'
const s = useStore()
const opened = ref(false),
  working = ref(false),
  rows = ref<Course[]>([]),
  archive = ref(false)
const verb = computed(() => (archive.value ? '归档' : '恢复'))
function show(value: boolean) {
  if (working.value) return
  archive.value = value
  rows.value = (value ? s.courses : s.archived).filter((c) =>
    (value ? (s.drawer ? s.toArchive : s.coursePick) : s.archivePick).includes(c.id),
  )
  if (rows.value.length) opened.value = true
}
defineExpose({ show })
async function confirm() {
  if (!s.connection || working.value) return
  working.value = true
  const source = s.connection.source
  try {
    const results = await sendMessage('change', {
      source,
      ids: rows.value.map((c) => c.id),
      archive: archive.value,
    })
    const failures = results.filter((r) => r.error)
    const msg =
      verb.value +
      '成功 ' +
      (results.length - failures.length) +
      ' 门。' +
      failures
        .map((r) => (rows.value.find((c) => c.id === r.id)?.name ?? r.id) + ' · ' + r.error)
        .join('；')
    opened.value = false
    s.notice = failures.length ? msg : ''
    if (!s.drawer) s.coursePick = []
    s.toArchive = []
    s.archivePick = []
    try {
      const [courses, archived] = await Promise.all(
        [false, true].map((archive) => sendMessage('courses', { source, archive })),
      )
      if (
        s.connection?.source.account === source.account &&
        s.connection?.source.origin === source.origin
      ) {
        s.courses = courses!
        s.coursePick = s.coursePick.filter((id) => s.courses.some((c) => c.id === id))
        s.archived = archived!
        for (const row of rows.value) delete s.files[row.id]
        const keys = new Set(s.all.map(s.key))
        s.selected = s.selected.filter((k) => keys.has(k))
      }
    } catch {
      s.notice += ' 列表更新失败，请刷新。'
    }
  } catch (e) {
    opened.value = false
    s.notice = message(e)
  } finally {
    working.value = false
  }
}
</script>
<template>
  <DialogRoot
    :open="opened"
    @update:open="
      (v) => {
        if (!working) opened = v
      }
    "
    ><DialogPortal
      ><DialogOverlay class="overlay" /><DialogContent class="dialog">
        <DialogTitle>{{ verb }} {{ rows.length }} 门课程？</DialogTitle>
        <DialogDescription>{{
          archive ? '这些课程将移出雨课堂首页，可在课程归档中恢复。' : '这些课程将重新显示在雨课堂首页。'
        }}</DialogDescription>
        <ul>
          <li v-for="r in rows" :key="r.id">{{ r.name }}</li>
        </ul>
        <div class="tools">
          <button class="push" :disabled="working" @click="opened = false">取消</button
          ><button class="primary" :disabled="working" @click="confirm">
            {{ working ? '正在处理…' : '确认' + verb }}
          </button>
        </div>
      </DialogContent></DialogPortal
    ></DialogRoot
  >
</template>
