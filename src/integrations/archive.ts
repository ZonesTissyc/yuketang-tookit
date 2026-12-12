import type { Change } from '../messaging'
import { courses } from './api'
import { request, verify, problem } from './client'

let changing = false
export async function changeCourses({ source, ids, archive }: Change) {
  if (changing) throw Error('另一项归档操作正在执行')
  changing = true
  try {
    const current = await courses(source, !archive)
    const eligible = new Set(current.map((c) => c.id))
    const results = []
    for (const id of new Set(ids)) {
      if (!eligible.has(id) || !Number.isSafeInteger(Number(id))) {
        results.push({ id, error: '课程状态已变化，请刷新后重新选择' })
        continue
      }
      try {
        await verify(source)
        await request(source, '/v2/api/web/classroom_archive_set', {
          classroom_id: Number(id),
          action: archive ? 1 : 0,
        })
        results.push({ id, error: '' })
      } catch (e) {
        results.push({ id, error: problem(e) })
      }
    }
    // POST 可能已在服务器生效，即使收到超时，也只回读而不重发。
    const target = await courses(source, archive).catch(() => null)
    return results.map((r) => ({
      id: r.id,
      error: target?.some((c) => c.id === r.id) ? '' : r.error || '结果待核对，请刷新课程列表',
    }))
  } finally {
    changing = false
  }
}
