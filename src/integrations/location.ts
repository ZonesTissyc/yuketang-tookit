import type { LocationHint } from '../shared/model'
export function site(url?: string) {
  try {
    const u = new URL(url || '')
    return u.protocol === 'https:' && /(^|\.)yuketang\.cn$/.test(u.hostname) ? u.origin : ''
  } catch {
    return ''
  }
}
export function hint(url: string): LocationHint {
  if (!site(url)) return {}
  const u = new URL(url)
  const report = u.pathname.match(/\/student-lesson-report\/(\d+)\/(\d+)/)
  if (report) return { course: report[1], lesson: report[2] }
  const id =
    u.pathname.match(/\/(?:classrooms?|courses?|studentLog)\/(\d+)/)?.[1] ||
    u.searchParams.get('classroom_id') ||
    u.searchParams.get('classroomId') ||
    new URLSearchParams(u.hash.split('?')[1]).get('classroom_id')
  return id && /^\d+$/.test(id) ? { course: id } : {}
}
