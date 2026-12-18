<script setup lang="ts">
import { ref, computed } from 'vue'
import { ChevronRight, ChevronDown, Download, FileText, FolderOpen, RefreshCw } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { useStore } from './store'
import { selectionInfo, toggleRange } from './selection'
import { day, courseLocation, coursewareLabel, type Presentation } from '../shared/model'
import { sendMessage } from '../messaging'
import Search from '../components/Search.vue'
const s = useStore(),
  router = useRouter()
const freshOnly = ref(false)
const query = ref(''),
  from = ref(''),
  to = ref(''),
  folded = ref<string[]>([])
const groups = computed(() =>
  s.courses
    .filter((c) => !s.drawer || s.scope.includes(c.id))
    .map((course) => {
      const id = course.id
      const test = (t: string) => t.toLowerCase().includes(query.value.trim().toLowerCase())
      const match = !s.drawer && test(course.name)
      const files = s.files[id]?.filter((f) => {
        if (freshOnly.value && ['present', 'unknown'].includes(s.records.get(s.key(f)) ?? ''))
          return false
        const date = day(f.lesson.time)
        return (
          (match || test(f.lesson.title) || test(f.name ?? '')) &&
          (!date || ((!from.value || date >= from.value) && (!to.value || date <= to.value)))
        )
      })
      return { course, id, files, match }
    })
    .filter((g) => (s.drawer && !query.value) || g.match || g.files?.length)
    .sort(
      (a, b) =>
        Number(Boolean(b.files || s.loading === b.id || s.errors[b.id])) -
        Number(Boolean(a.files || s.loading === a.id || s.errors[a.id])),
    ),
)
const visible = computed(() =>
  groups.value.flatMap((g) => (folded.value.includes(g.id) ? [] : (g.files?.map(s.key) ?? []))),
)
const info = computed(() => selectionInfo(s.selected, visible.value))
function group(id: string) {
  if (!s.files[id]) {
    void s.scan([id])
    return
  }
  folded.value = toggleRange(folded.value, [id], !folded.value.includes(id))
}
function record(f: Presentation) {
  const status = s.records.get(s.key(f))
  return status === 'present'
    ? '已下载'
    : status === 'missing'
      ? '文件已移除'
      : status === 'unknown'
        ? '待核对'
        : ''
}
async function submit(fresh: boolean) {
  if (await s.submit(fresh)) {
    if (s.drawer) await sendMessage('drawer', { close: true, auto: true })
    else await router.push('/tasks')
  }
}
function stopScan() {
  s.scanId++
  s.loading = ''
}
function scanAll() {
  folded.value = []
  void s.scan(groups.value.map((g) => g.id))
}
</script>
<template>
  <div v-if="s.drawer && !s.direct" class="tools">
    <button class="plain" @click="router.push('/courses')">‹ 重新选课</button>
    <span class="muted">已选 {{ s.scope.length }} 门课程</span>
  </div>
  <div class="tools">
    <Search v-model="query" :label="s.drawer ? '搜索课件' : '搜索课程或已加载课件'" />
    <input aria-label="开始日期" type="date" v-model="from" /><span class="muted">至</span
    ><input aria-label="结束日期" type="date" v-model="to" />
    <button v-if="from || to" class="plain" @click="from = to = ''">清除日期</button>
    <button class="push" v-if="s.loading" @click="stopScan">停止读取</button>
    <button class="push" v-else-if="!s.drawer" :disabled="!groups.length" @click="scanAll">
      读取全部 {{ groups.length }} 门
    </button>
  </div>
  <label v-if="s.drawer" class="fresh"><input type="checkbox" v-model="freshOnly" />仅显示未下载</label>
  <div v-if="from && to && from > to" class="notice">开始日期不能晚于结束日期</div>
  <div class="line head">
    <input
      type="checkbox"
      aria-label="选择当前课件"
      :checked="info.all"
      :indeterminate="info.some"
      :disabled="!visible.length"
      @change="s.selected = toggleRange(s.selected, visible, !info.all)"
    />选择当前 {{ visible.length }} 份课件<span class="push">下载状态</span>
  </div>
  <section class="scroll">
    <template v-for="{ course, id, files } in groups" :key="id">
      <div class="line folder">
        <button class="plain title" :disabled="!!s.loading && !files" @click="group(id)">
          <ChevronDown v-if="files && !folded.includes(id)" /><ChevronRight v-else />{{ course.name }}
        </button>
        <span class="push muted">{{
          s.loading === id ? '读取中…' : files ? files.length + ' 份' : '未读取'
        }}</span>
        <button
          class="icon"
          title="重新读取整门课程"
          aria-label="重新读取整门课程"
          v-if="files || s.errors[id]"
          :disabled="!!s.loading"
          @click="s.scan([id])"
        >
          <RefreshCw />
        </button>
      </div>
      <p class="notice" v-if="s.errors[id]">{{ s.errors[id] }}</p>
      <template v-if="files && !folded.includes(id)">
        <label
          class="line file"
          v-for="file in files"
          :key="s.key(file)"
          :class="{ chosen: s.selected.includes(s.key(file)) }"
        >
          <input type="checkbox" v-model="s.selected" :value="s.key(file)" /><FileText /><span
            >{{ file.lesson.title
            }}<strong v-if="coursewareLabel(file)"> · {{ coursewareLabel(file) }}</strong></span
          ><time class="push">{{ day(file.lesson.time) }}</time
          ><span class="status">{{ record(file) }}</span>
        </label>
        <p class="muted indent" v-if="!files.length && !s.errors[id]">没有符合条件的课件</p>
      </template></template
    >
    <div v-if="!groups.length" class="empty">没有匹配的课程或课件</div>
  </section>
  <footer v-if="s.selected.length">
    <div class="destination muted">
      <FolderOpen aria-hidden="true" />
      <span id="download-location"
        >默认保存到浏览器下载目录 / <br v-if="s.drawer" />{{ courseLocation(s.picked) }}</span
      >
    </div>
    <strong>已选 {{ s.selected.length }} 份</strong
    ><span class="muted" v-if="info.hidden">{{ info.hidden }} 份不在当前结果</span
    ><button class="plain" @click="s.selected = []">清空</button>
    <button
      v-if="!s.drawer"
      class="push"
      aria-describedby="download-location"
      :disabled="s.busy"
      @click="submit(true)"
    >
      仅下载未下载项
    </button>
    <button
      class="primary push"
      aria-describedby="download-location"
      :disabled="s.busy"
      @click="submit(false)"
    >
      <Download />下载 {{ s.picked.length }} 份 PDF
    </button>
  </footer>
</template>
<style scoped>
.destination {
  flex-basis: 100%;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  overflow-wrap: anywhere;
}
.destination svg {
  margin-top: 1px;
}
</style>
