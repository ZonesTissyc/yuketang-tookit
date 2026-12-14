import { z } from 'zod'
import { parse, problem, rawRequest, SessionError, verify } from './client'
import type { Course, Member, MemberList, Source } from '../shared/model'

const id = z.union([z.string().min(1), z.number().int()]).transform(String)
// 开放接口的包装与 /v2/api/web/* 不同：没有 errcode，只有 success 和 msg。
const open = z.object({
  success: z.boolean(),
  msg: z.string().nullish(),
  data: z.unknown().optional(),
})
const row = z.object({
  user_id: id,
  name: z.string().nullish(),
  school_number: z.string().nullish(),
  tradition_class_name: z.string().nullish(),
  department_name: z.string().nullish(),
  is_unbind: z.boolean().nullish(),
  avatar_96: z.string().nullish(),
})
// 头像跨域取自微信 CDN，只接受绝对 http(s) 地址，相对路径在扩展页面里无法解析。
function portrait(url: string | null | undefined) {
  const value = (url ?? '').trim()
  return /^https?:\/\//i.test(value) ? value : ''
}
const page = z.object({
  count: z.number().int().nonnegative(),
  num_pages: z.number().int().positive().nullish(),
  results: z.array(row),
})
export const pageSize = 100
export function memberPath(course: string, page: number) {
  const query = new URLSearchParams({
    classroom_id: course,
    role: '5',
    page_size: String(pageSize),
    page: String(page),
    order_field: 'name_pinyin',
    order_type: 'asc',
    appid: 'h5',
    format: 'json',
  })
  return '/api/open/classroom/member/page-students?' + query
}
async function read(s: Source, path: string) {
  const body = parse(open, await rawRequest(s, path))
  if (!body.success) throw Error(body.msg || '名单读取失败')
  return parse(page, body.data)
}
export async function members(s: Source, course: Course): Promise<MemberList> {
  await verify(s)
  const errors: string[] = []
  const raw: Member[] = []
  let total = 0
  let pages = 1
  for (let n = 1; n <= pages; n++) {
    try {
      const data = await read(s, memberPath(course.id, n))
      if (n === 1) {
        total = data.count
        // 单课实测最多 134 人，异常大的页数说明响应不可信，停止翻页。
        pages = Math.min(data.num_pages ?? 1, 50)
      }
      for (const r of data.results)
        raw.push({
          id: r.user_id,
          name: r.name || '未命名',
          number: r.school_number ?? '',
          className: r.tradition_class_name ?? '',
          department: r.department_name ?? '',
          unbound: r.is_unbind === true,
          avatar: portrait(r.avatar_96),
        })
    } catch (e) {
      if (e instanceof SessionError) throw e
      if (n === 1) throw e
      errors.push('第 ' + n + ' 页读取失败：' + problem(e))
    }
  }
  if (raw.length !== total)
    errors.push('名单可能不完整：应有 ' + total + ' 人，实得 ' + raw.length + ' 人')
  const seen = new Set<string>()
  const list = raw.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
  await verify(s)
  return { total, members: list, errors }
}
