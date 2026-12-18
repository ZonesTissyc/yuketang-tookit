import { z } from 'zod'
import { parse, problem, request, SessionError, verify } from './client'
import { site } from './location'
import { segment, type Source, type Course, type Presentation, type DocumentData } from '../shared/model'
import type { ScanResult } from '../messaging'

const id = z.union([z.string().min(1), z.number().int()]).transform(String)
const courseSchema = z.object({
  classroom_id: id.optional(),
  id: id.optional(),
  name: z.string().nullish(),
  short_name: z.string().nullish(),
  term: id.nullish(),
  teacher: z.object({ name: z.string().nullish() }).nullish(),
})
export async function courses(s: Source, archive = false): Promise<Course[]> {
  await verify(s)
  const data = await request(
    s,
    archive
      ? '/v2/api/web/classroom_archive?user_id=' + encodeURIComponent(s.account)
      : '/v2/api/web/courses/list?identity=2',
  )
  const list = archive
    ? parse(z.object({ classrooms: z.array(courseSchema) }), data).classrooms
    : parse(z.object({ list: z.array(courseSchema) }), data).list
  const result = list.map((row) => {
    const key = row.classroom_id ?? row.id
    if (!key || !/^\d+$/.test(key)) throw Error('课程标识无效')
    const name = row.name || row.short_name || '课程 ' + key
    return {
      id: key,
      name,
      folder: segment(name),
      teacher: row.teacher?.name ?? '',
      term: name.match(/20\d\d[春夏秋冬]/)?.[0] ?? row.term ?? '',
    }
  })
  const counts = new Map<string, number>()
  for (const c of result)
    counts.set(c.folder.toLowerCase(), (counts.get(c.folder.toLowerCase()) ?? 0) + 1)
  for (const c of result)
    if (counts.get(c.folder.toLowerCase())! > 1) c.folder = segment(c.name, 53) + ' - ' + c.id
  return result
}
const logs = z.object({
  activities: z.array(
    z.object({
      type: z.number(),
      id: id.nullish(),
      courseware_id: id.nullish(),
      title: z.string().nullish(),
      create_time: z.number().nullish(),
    }),
  ),
  has_more: z.boolean().optional(),
})
const review = z.object({
  timelineList: z.array(z.object({ presentationId: id.nullish(), pres: id.nullish() })),
})
const summary = z.object({
  presentations: z
    .array(z.object({ id: id.nullish(), title: z.string().nullish() }))
    .nullish(),
})
export async function scan(s: Source, course: Course, only?: string): Promise<ScanResult> {
  await verify(s)
  const files: Presentation[] = [],
    errors: string[] = [],
    seen = new Set<string>(),
    lessons = new Set<string>()
  for (let page = 0; ; page++) {
    const data = parse(
      logs,
      await request(
        s,
        '/v2/api/web/logs/learn/' +
          encodeURIComponent(course.id) +
          '?actype=-1&page=' +
          page +
          '&offset=20&sort=-1',
      ),
    )
    const previous = lessons.size
    for (const item of data.activities) {
      const key = item.courseware_id
      if (item.type !== 14 || !key || lessons.has(key)) continue
      lessons.add(key)
      if (only && key !== only) continue
      const lesson = { id: key, course, time: item.create_time ?? 0, title: item.title || '课堂 ' + key }
      try {
        const rows = parse(
          review,
          await request(
            s,
            '/api/v3/classroom-report/student/review?lesson_id=' + encodeURIComponent(key),
          ),
        ).timelineList
        const ids = [
          ...new Set(rows.map((r) => r.presentationId || r.pres).filter((p): p is string => !!p)),
        ]
        const names = new Map<string, string>()
        if (ids.length > 1) {
          try {
            const data = parse(
              summary,
              await request(s, '/api/v3/lesson-summary/student?lesson_id=' + encodeURIComponent(key)),
            )
            for (const row of data.presentations ?? []) {
              const title = row.title?.trim()
              if (row.id && title) names.set(row.id, title)
            }
          } catch (e) {
            if (e instanceof SessionError) throw e
            // 课件名称只用于区分列表项，读取失败时退回“课件 N”序号。
          }
        }
        ids.forEach((pid, i) => {
          if (!seen.has(pid)) {
            const name = names.get(pid)
            files.push({
              id: pid,
              lesson,
              index: i + 1,
              count: ids.length,
              ...(name ? { name } : {}),
            })
          }
          seen.add(pid)
        })
      } catch (e) {
        if (e instanceof SessionError) throw e
        errors.push(lesson.title + ' · ' + problem(e))
      }
      if (only) break
    }
    if ((only && lessons.has(only)) || !data.has_more || !data.activities.length) break
    if (page >= 999 || (previous === lessons.size && data.activities.every((a) => a.type === 14))) {
      errors.push('课堂分页异常，部分课件未读取')
      break
    }
  }
  await verify(s)
  return { files, errors }
}
const details = z.object({
  presentation: z.object({ id: id.optional(), title: z.string().nullish() }),
  slides: z.array(z.object({ index: z.number().int(), cover: z.string().nullish() })).min(1),
})
export function parseDocument(data: unknown, pid: string): DocumentData {
  const parsed = parse(details, data)
  if (parsed.presentation.id && parsed.presentation.id !== pid) throw Error('课件标识不匹配')
  // 雨课堂可能只开放部分幻灯片，合法页码可以跳号。仅校验实际返回的页。
  const slides = parsed.slides
    .sort((a, b) => a.index - b.index)
    .map((row, i, rows) => {
      if ((i > 0 && row.index === rows[i - 1]!.index) || !row.cover || !site(row.cover))
        throw Error('第 ' + (i + 1) + ' 页缺失或来源异常')
      return { index: row.index, cover: row.cover }
    })
  return { title: parsed.presentation.title ?? '', slides }
}
export async function documentData(s: Source, file: Presentation) {
  await verify(s)
  const query = new URLSearchParams({ lesson_id: file.lesson.id, presentation_id: file.id })
  return parseDocument(await request(s, '/api/v3/lesson-summary/student/presentation?' + query), file.id)
}
