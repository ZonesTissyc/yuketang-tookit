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
  /** 同一课堂有多份课件时站点返回的课件名称，用于在列表中区分。 */
  name?: string
}
export interface Slide {
  index: number
  cover: string
}
export interface DocumentData {
  title: string
  slides: Slide[]
}
export interface Member {
  id: string
  name: string
  number: string
  className: string
  department: string
  unbound: boolean
  /** 头像地址，仅用于当场显示：不写入导出文件，也不缓存。 */
  avatar: string
}
export interface MemberList {
  total: number
  members: Member[]
  errors: string[]
}
export interface LocationHint {
  course?: string
  lesson?: string
}
export type Section = 'courses' | 'files' | 'archive' | 'members' | 'tasks' | 'settings'
export type Phase =
  'waiting' | 'reading' | 'images' | 'creating' | 'saving' | 'paused' | 'done' | 'failed' | 'cancelled'
export interface DownloadRecord {
  id: number
  exists: 'present' | 'missing' | 'unknown'
}
/** 成员名单只有一次写文件，失败也没有可恢复的中间态。 */
export type RosterPhase = 'saving' | 'done' | 'failed'
export interface RosterTask {
  kind: 'roster'
  id: string
  source: Source
  course: Course
  count: number
  created: number
  phase: RosterPhase
  filename: string
  error: string
  download?: DownloadRecord
}
export const rosterActive: RosterPhase[] = ['saving']
export function rosterMatches(task: RosterTask, source: Source, course?: string) {
  return (
    task.source.origin === source.origin &&
    task.source.account === source.account &&
    (!course || task.course.id === course)
  )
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
/** 同一课堂多份课件的区分文字；单份课件不需要后缀。 */
export function coursewareLabel(file: Presentation) {
  if (file.count <= 1) return ''
  const name = file.name?.trim()
  return name && name !== file.lesson.title ? name : '课件 ' + file.index
}
export function segment(text: string, max = 74) {
  const clean =
    Array.from(text.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim())
      .slice(0, max)
      .join('')
      .replace(/[. ]+$/, '') || '未命名'
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean) ? '_' + clean : clean
}
export const toolRoot = '雨课堂(yuketang-tookit)'
export const downloadRoot = toolRoot + '/课件导出'
export const rosterLocation = toolRoot + '/成员名单'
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
