<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, BookOpen, Archive, RotateCcw } from 'lucide-vue-next'
import Search from '../components/Search.vue'
import { useStore } from './store'
import { selectionInfo, toggleRange } from './selection'
const props = defineProps<{ archive?: boolean; managing?: boolean }>()
const emit = defineEmits<{ change: [] }>()
const s = useStore(),
  router = useRouter()
const query = ref(''),
  term = ref(''),
  year = ref('')
const courses = computed(() => (props.archive ? s.archived : s.courses))
const terms = computed(() => [...new Set(courses.value.map((c) => c.term).filter(Boolean))])
const years = computed(() =>
  [...new Set(terms.value.map((t) => t.match(/^20\d\d/)?.[0]).filter(Boolean))].sort().reverse(),
)
const pick = computed({
  get: () => (props.archive ? s.archivePick : props.managing ? s.toArchive : s.coursePick),
  set: (v: string[]) => {
    if (props.archive) s.archivePick = v
    else if (props.managing) s.toArchive = v
    else s.coursePick = v
  },
})
const rows = computed(() =>
  courses.value.filter(
    (c) =>
      (!year.value || c.term.startsWith(year.value)) &&
      (!term.value || c.term === term.value) &&
      [c.name, c.teacher, c.term].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()),
  ),
)
const ids = computed(() => rows.value.map((c) => c.id))
const info = computed(() => selectionInfo(pick.value, ids.value))
function browse(keys: string[]) {
  if (s.drawer) {
    s.scope = keys
    s.selected = []
    s.files = {}
    s.errors = {}
  }
  void router.push('/files')
  void s.scan(keys)
}
function restore(id: string) {
  pick.value = [id]
  emit('change')
}
</script>
<template>
  <div class="tools">
    <Search v-model="query" label="搜索课程或教师" /><select
      v-if="years.length"
      aria-label="年份"
      v-model="year"
      @change="term = ''"
    >
      <option value="">全部年份</option>
      <option v-for="y in years" :key="y">{{ y }}</option></select
    ><select aria-label="学期" v-model="term">
      <option value="">全部学期</option>
      <option v-for="t in terms.filter((t) => t.startsWith(year))" :key="t">{{ t }}</option></select
    ><span class="push muted">{{ rows.length }} 门课程</span>
  </div>
  <section class="scroll">
    <table>
      <thead>
        <tr>
          <th class="check">
            <input
              type="checkbox"
              aria-label="全选当前课程"
              :checked="info.all"
              :indeterminate="info.some"
              :disabled="!ids.length"
              @change="pick = toggleRange(pick, ids, !info.all)"
            />
          </th>
          <th>课程名称</th>
          <th class="meta">教师</th>
          <th class="meta">学期</th>
          <th v-if="!managing" class="end">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in rows" :key="c.id" :class="{ chosen: pick.includes(c.id) }">
          <td><input type="checkbox" :aria-label="c.name" :value="c.id" v-model="pick" /></td>
          <td>
            <div class="rowname">
              <BookOpen /><button
                v-if="!archive && !managing"
                class="plain title"
                @click="browse([c.id])"
              >
                {{ c.name }}</button
              ><span v-else>{{ c.name }}</span>
            </div>
            <small class="compact">{{ c.teacher }} {{ c.term }}</small>
          </td>
          <td class="meta">{{ c.teacher || '—' }}</td>
          <td class="meta">{{ c.term || '—' }}</td>
          <td v-if="!managing" class="end">
            <button v-if="!archive" class="plain" @click="browse([c.id])">查看课件<ArrowRight /></button
            ><button v-else class="plain" @click="restore(c.id)"><RotateCcw />恢复</button>
          </td>
        </tr>
      </tbody>
    </table>
    <div class="empty" v-if="!rows.length">
      {{ courses.length ? '没有匹配的课程' : archive ? '还没有已归档课程' : '暂无课程' }}
    </div>
  </section>
  <footer v-if="pick.length">
    <strong>已选 {{ pick.length }} 门</strong
    ><span class="muted" v-if="info.hidden">{{ info.hidden }} 门不在当前结果</span>
    <button class="plain" @click="pick = []">清空</button>
    <button
      v-if="!s.drawer || managing || archive"
      class="push"
      :class="{ primary: s.drawer }"
      @click="emit('change')"
    >
      <Archive />{{ archive ? '恢复' : '归档' }}</button
    ><button v-if="!archive && !managing" class="primary push" @click="browse([...pick])">
      选择课件<ArrowRight />
    </button>
  </footer>
</template>
