import { defineStore } from 'pinia'
import { sendMessage, type Connection } from '../messaging'
import { recordKey, type Course, type Presentation, type ExportTask } from '../shared/model'

export const message = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请重试')
export const useStore = defineStore('workspace', {
  state: () => ({
    drawer: false,
    tabId: undefined as number | undefined,
    scope: [] as string[],
    direct: false,
    connection: null as Connection | null,
    courses: [] as Course[],
    archived: [] as Course[],
    coursePick: [] as string[],
    toArchive: [] as string[],
    archivePick: [] as string[],
    selected: [] as string[],
    files: {} as Record<string, Presentation[]>,
    errors: {} as Record<string, string>,
    loading: '' as string,
    tasks: [] as ExportTask[],
    busy: false,
    ready: false,
    error: '',
    notice: '',
    revision: 0,
    scanId: 0,
  }),
  getters: {
    all(state): Presentation[] {
      return Object.values(state.files).flat()
    },
    picked(): Presentation[] {
      return this.all.filter(
        (f) =>
          (!this.drawer || this.scope.includes(f.lesson.course.id)) &&
          this.selected.includes(recordKey(this.connection!.source, f)),
      )
    },
    records(state) {
      return new Map(
        state.tasks.filter((t) => t.phase === 'done').map((t) => [t.key, t.download?.exists]),
      )
    },
  },
  actions: {
    key(f: Presentation) {
      return recordKey(this.connection!.source, f)
    },
    async refreshTasks(verify = true) {
      try {
        this.tasks = await sendMessage('tasks', { verify })
      } catch (e) {
        this.notice = message(e)
      }
    },
    async load(tabId?: number) {
      tabId ??= this.tabId
      const rev = ++this.revision
      this.scanId++
      this.loading = ''
      this.error = ''
      this.notice = ''
      this.busy = true
      try {
        const conn = await sendMessage('connect', { tabId })
        const courses = await sendMessage('courses', { source: conn.source, archive: false })
        if (this.revision !== rev) return
        if (
          this.connection?.source.account !== conn.source.account ||
          this.connection?.source.origin !== conn.source.origin
        ) {
          this.coursePick = []
          this.selected = []
          this.toArchive = []
          this.archivePick = []
          this.archived = []
        }
        this.connection = conn
        this.courses = courses
        this.files = {}
        this.errors = {}
        this.selected = []
        this.toArchive = this.toArchive.filter((id) => courses.some((c) => c.id === id))
        this.coursePick = this.coursePick.filter((id) => courses.some((c) => c.id === id))
      } catch (e) {
        if (this.revision === rev) {
          this.connection = null
          this.error = message(e)
          this.courses = []
          this.files = {}
          this.selected = []
        }
      } finally {
        if (this.revision === rev) {
          this.busy = false
          this.ready = true
        }
      }
    },
    async scan(ids: string[], only?: string) {
      if (!this.connection) return
      if (this.drawer) {
        ids = ids.filter((id) => this.scope.includes(id))
        if (this.direct) only = this.connection.hint.lesson
      }
      const source = this.connection.source
      const revision = ++this.scanId
      for (const id of ids) {
        const course = this.courses.find((c) => c.id === id)
        if (!course) continue
        this.loading = id
        try {
          const { files, errors } = await sendMessage('scan', { source, course, lesson: only })
          if (revision !== this.scanId) return
          this.files[id] = files
          this.errors[id] = errors.join('；')
          const existing = new Set(this.all.map(this.key))
          this.selected = this.selected.filter((k) => existing.has(k))
        } catch (e) {
          if (revision !== this.scanId) return
          this.errors[id] = message(e)
        }
      }
      this.loading = ''
    },
    async submit(freshOnly: boolean) {
      if (!this.connection || this.busy || !this.picked.length) return false
      this.busy = true
      try {
        const n = await sendMessage('enqueue', {
          source: this.connection.source,
          files: this.picked,
          freshOnly,
        })
        this.notice = this.drawer
          ? ''
          : n
            ? '已添加 ' + n + ' 份课件'
            : '没有新增任务。请检查已下载、待核对及进行中的文件。'
        if (n) this.selected = []
        await this.refreshTasks(false)
        return n > 0
      } catch (e) {
        this.notice = message(e)
        return false
      } finally {
        this.busy = false
      }
    },
  },
})
