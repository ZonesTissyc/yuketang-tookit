export interface Source {
  tabId: number
  origin: string
  account: string
}
export interface Course {
  id: string
  name: string
  teacher: string
  term: string
  folder: string
}
export interface Lesson {
  id: string
  title: string
  time: number
  course: Course
}
export interface Presentation {
  id: string
  lesson: Lesson
  index: number
  count: number
}
export interface Slide {
  index: number
  cover: string
}
export interface DocumentData {
  title: string
  slides: Slide[]
}
export interface LocationHint {
  course?: string
  lesson?: string
}
export type Section = 'courses' | 'files' | 'archive' | 'tasks' | 'settings'
export type Phase =
  'waiting' | 'reading' | 'images' | 'creating' | 'saving' | 'paused' | 'done' | 'failed' | 'cancelled'
export interface DownloadRecord {
  id: number
  exists: 'present' | 'missing' | 'unknown'
}
export interface ExportTask {
  id: string
  batch: string
  receipt?: { tabId: number; standalone: boolean; skipped: number; sent: boolean }
  key: string
  source: Source
  file: Presentation
  phase: Phase
  created: number
  filename: string
  pages: number
  total: number
  error: string
  download?: DownloadRecord
  pendingUrl?: string
}
export const active: Phase[] = ['waiting', 'reading', 'images', 'creating', 'saving']
export function matchesSource(task: ExportTask, source: Source, course?: string) {
  return (
    task.source.origin === source.origin &&
    task.source.account === source.account &&
    (!course || task.file.lesson.course.id === course)
  )
}
export const recordKey = (source: Source, file: Presentation) =>
  [source.origin, source.account, file.lesson.course.id, file.id].join('|')
export function day(time: number) {
  if (!time) return ''
  const d = new Date(time)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function segment(text: string, max = 74) {
  const clean =
    Array.from(text.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim())
      .slice(0, max)
      .join('')
      .replace(/[. ]+$/, '') || '未命名'
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean) ? '_' + clean : clean
}
export const downloadRoot = '雨课堂(yuketang-tookit)/课件导出'
export const defaultLocation = '浏览器下载目录 / ' + downloadRoot.replaceAll('/', ' / ')
export function courseLocation(files: Presentation[]) {
  const folders = new Set(files.map((file) => segment(file.lesson.course.folder)))
  return (
    downloadRoot.replaceAll('/', ' / ') + ' / ' + (folders.size === 1 ? [...folders][0] : '各课程文件夹')
  )
}
export function pathFor(file: Presentation, title: string) {
  const { lesson, index, count } = file
  const label = [
    day(lesson.time),
    lesson.title,
    count > 1 ? '课件 ' + String(index).padStart(2, '0') : '',
    title !== lesson.title ? title : '',
  ]
    .filter(Boolean)
    .join(' ')
  return downloadRoot + '/' + segment(lesson.course.folder) + '/' + segment(label, 94) + '.pdf'
}
