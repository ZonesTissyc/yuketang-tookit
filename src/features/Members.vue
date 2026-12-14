<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { Download, RefreshCw, Users } from 'lucide-vue-next'
import Search from '../components/Search.vue'
import { message, useStore } from './store'
import { saveRoster } from './roster'
import { sendMessage } from '../messaging'
const s = useStore()
const query = ref('')
const choosing = ref(false)
const exporting = ref(false)
// 头像加载失败的成员退回姓氏首字，避免出现破图。
const broken = ref<Record<string, boolean>>({})
const pick = computed(() => s.memberPick)
const course = computed(() => s.courses.find((c) => c.id === pick.value))
const list = computed(() => (pick.value ? s.memberLists[pick.value] : undefined))
const loading = computed(() => !!pick.value && s.memberLoading === pick.value)
const error = computed(() => (pick.value ? (s.memberErrors[pick.value] ?? '') : ''))
const rows = computed(() => {
  const members = list.value?.members ?? []
  const text = query.value.trim().toLowerCase()
  if (!text) return members
  return members.filter((m) =>
    [m.name, m.number, m.className, m.department].join(' ').toLowerCase().includes(text),
  )
})
const count = computed(() => {
  if (!list.value) return ''
  return query.value.trim()
    ? '匹配 ' + rows.value.length + ' / ' + list.value.members.length + ' 人'
    : '共 ' + list.value.total + ' 人'
})
function back() {
  choosing.value = true
  query.value = ''
}
function select(id: string) {
  choosing.value = false
  query.value = ''
  broken.value = {}
  void s.loadMembers(id)
}
async function exportList() {
  if (!course.value || !list.value || exporting.value || !s.connection) return
  exporting.value = true
  try {
    const { id, filename } = await saveRoster(course.value, list.value)
    // 交给后台登记任务并等浏览器写完，完成提示由后台统一弹出。
    await sendMessage('rosterSave', {
      source: s.connection.source,
      course: course.value,
      count: list.value.total,
      filename,
      downloadId: id,
    })
    await s.refreshTasks(false)
  } catch (e) {
    s.notice = message(e)
  } finally {
    exporting.value = false
  }
}
watch(
  () => [s.connection?.hint.course, s.courses.length, s.memberPick] as const,
  () => {
    if (s.memberPick) {
      choosing.value = false
      return
    }
    const hint = s.connection?.hint.course
    if (hint && s.courses.some((c) => c.id === hint)) void s.loadMembers(hint)
    else choosing.value = true
  },
  { immediate: true },
)
</script>
<template>
  <template v-if="!choosing && course">
    <div class="tools">
      <button class="plain" @click="back">‹ 换课程</button>
      <span class="push muted">{{ count }}</span>
      <button
        class="plain"
        :disabled="exporting || !list || !list.members.length"
        @click="exportList"
      >
        <Download />{{ exporting ? '正在保存…' : '导出名单' }}
      </button>
    </div>
    <p class="subject" :title="course.name">
      {{ course.name }}<small class="muted" v-if="course.teacher"> · {{ course.teacher }}</small>
    </p>
    <div class="tools"><Search v-model="query" label="搜索姓名、学号、班级或学院" /></div>
    <p class="notice" v-for="note in list?.errors ?? []" :key="note">{{ note }}</p>
    <div class="empty" v-if="loading">正在读取成员名单…</div>
    <div class="empty" v-else-if="error">
      <p>{{ error }}</p>
      <button :disabled="loading" @click="s.loadMembers(pick, true)">
        <RefreshCw />重试
      </button>
    </div>
    <section class="scroll" v-else>
      <table v-if="rows.length">
        <thead>
          <tr>
            <th>姓名</th>
            <th class="number">学号</th>
            <th class="meta">班级</th>
            <th class="meta">学院</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in rows" :key="m.id">
            <td>
              <div class="who">
                <span class="avatar" aria-hidden="true">
                  <img
                    v-if="m.avatar && !broken[m.id]"
                    :src="m.avatar"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    @error="broken[m.id] = true"
                  />
                  <span v-else>{{ m.name.slice(0, 1) }}</span>
                </span>
                <span class="label"
                  >{{ m.name
                  }}<small class="compact"
                    >{{ m.className
                    }}<template v-if="query.trim() && m.department">
                      · {{ m.department }}</template
                    ></small
                  ></span
                >
              </div>
            </td>
            <td class="number">{{ m.number || '—' }}</td>
            <td class="meta">{{ m.className || '—' }}</td>
            <td class="meta">{{ m.department || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div class="empty" v-else-if="list">
        {{ query.trim() ? '没有匹配的成员' : '该课程暂无学生' }}
      </div>
    </section>
  </template>
  <template v-else>
    <div class="tools">
      <span class="muted">选择课程后查看成员名单</span>
      <span class="push muted">{{ s.courses.length }} 门课程</span>
    </div>
    <section class="scroll">
      <div class="line folder" v-for="c in s.courses" :key="c.id">
        <button class="plain title pick" @click="select(c.id)"
          ><Users /><span>{{ c.name }}</span></button
        >
        <span class="push muted">{{ c.teacher }}</span>
      </div>
      <div class="empty" v-if="!s.courses.length">{{ s.error || '暂无课程' }}</div>
    </section>
  </template>
</template>
<style scoped>
.subject {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #5274ac;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.number {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.who {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.avatar {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  overflow: hidden;
  background: #e7efff;
  color: #2059d6;
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
}
.avatar img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.label {
  min-width: 0;
}
td .compact {
  color: #5274ac;
  /* 窄屏下班级换行到姓名下方，去掉全局为图标预留的缩进。 */
  margin-left: 0;
}
.pick {
  display: inline-flex;
  align-items: flex-start;
  gap: 7px;
  flex: 1;
  min-width: 0;
  text-align: left;
}
.pick svg {
  flex: none;
  margin-top: 2px;
}
.pick span {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
