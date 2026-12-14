import { describe, it, expect, vi, afterEach } from 'vitest'
import { members, pageSize } from '../../src/integrations/members'
import { infoTable, rosterPath, rosterSheets, rosterTable, section } from '../../src/features/roster'
import type { Course, Member } from '../../src/shared/model'

const origin = 'https://changjiang.yuketang.cn'
const source = { tabId: 1, origin, account: '9' }
const course: Course = {
  id: '25525876',
  name: '2026秋-[主修课程]生物文本挖掘-0001A(生信2401,生信2402)',
  folder: '生物文本挖掘',
  term: '2026秋',
  teacher: '夏静波',
}
const student = (n: number, extra: Record<string, unknown> = {}) => ({
  user_id: 50215800 + n,
  name: '学生' + n,
  school_number: '20243172102' + String(n).padStart(2, '0'),
  tradition_class_name: '生信2402',
  department_name: '信息学院',
  role: 5,
  is_pro: true,
  is_unbind: false,
  nickname: '',
  avatar_96: 'http://qn-sx.yuketang.cn/x.png',
  ...extra,
})
function fixture(
  pages: Record<string, unknown>,
  answer: (page: string) => { status: number; json?: unknown; detail?: string } = (page) => ({
    status: 200,
    json: { success: true, msg: '', data: pages[page] },
  }),
) {
  const calls: string[] = []
  vi.stubGlobal('chrome', {
    scripting: {
      executeScript: async ({ args }: { args: [string, string, unknown] }) => {
        const path = args[1]
        calls.push(path)
        if (path === '/v2/api/web/userinfo')
          return [{ result: { status: 200, json: { code: 0, data: { user_id: 9 } } } }]
        return [{ result: answer(new URL(path, origin).searchParams.get('page') ?? '1') }]
      },
    },
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

describe('课程成员', () => {
  it('按 100 人一页、学生角色读取', async () => {
    const calls = fixture({ '1': { count: 0, num_pages: 1, results: [] } })
    await members(source, course)
    const path = calls.find((p) => p.includes('page-students'))!
    const query = new URL(path, origin).searchParams
    expect(query.get('classroom_id')).toBe(course.id)
    expect(query.get('role')).toBe('5')
    expect(query.get('page_size')).toBe(String(pageSize))
    expect(query.get('format')).toBe('json')
  })
  it('字段映射与学号前导零', async () => {
    fixture({
      '1': {
        count: 2,
        num_pages: 1,
        results: [student(1, { school_number: '0012' }), student(2, { is_unbind: true })],
      },
    })
    const list = await members(source, course)
    expect(list.total).toBe(2)
    expect(list.errors).toEqual([])
    expect(list.members[0]).toEqual({
      id: String(50215801),
      name: '学生1',
      number: '0012',
      className: '生信2402',
      department: '信息学院',
      unbound: false,
      avatar: 'http://qn-sx.yuketang.cn/x.png',
    })
    expect(list.members[1]!.unbound).toBe(true)
  })
  it('头像只保留绝对地址，其余置空', async () => {
    fixture({
      '1': {
        count: 3,
        num_pages: 1,
        results: [
          student(1, { avatar_96: 'https://thirdwx.qlogo.cn/a/96' }),
          student(2, { avatar_96: '/static/avatar.png' }),
          student(3, { avatar_96: null }),
        ],
      },
    })
    const list = await members(source, course)
    expect(list.members.map((m) => m.avatar)).toEqual([
      'https://thirdwx.qlogo.cn/a/96',
      '',
      '',
    ])
  })
  it('按 num_pages 翻页并合并', async () => {
    const calls = fixture({
      '1': { count: 134, num_pages: 2, results: [student(1)] },
      '2': { count: 134, num_pages: 2, results: [student(2)] },
    })
    const list = await members(source, course)
    expect(list.members).toHaveLength(2)
    expect(calls.filter((p) => p.includes('page-students'))).toHaveLength(2)
  })
  it('业务失败抛出原始提示', async () => {
    fixture({}, () => ({ status: 200, json: { success: false, msg: '参数错误' } }))
    await expect(members(source, course)).rejects.toThrow('参数错误')
  })
  it('非 200 时保留接口 msg', async () => {
    fixture({}, () => ({ status: 500, detail: '系统异常' }))
    await expect(members(source, course)).rejects.toThrow('系统异常')
  })
  it('人数不一致与重复成员都要显式提示', async () => {
    fixture({ '1': { count: 3, num_pages: 1, results: [student(1), student(1)] } })
    const list = await members(source, course)
    expect(list.members).toHaveLength(1)
    expect(list.errors.join()).toContain('名单可能不完整')
  })
})

describe('成员名单导出', () => {
  const member: Member = {
    id: '1',
    name: '学生1',
    number: '0012',
    className: '生信2402',
    department: '信息学院',
    unbound: false,
    avatar: 'https://thirdwx.qlogo.cn/a/96',
  }
  const list = (members: Member[], total = members.length) => ({ total, members, errors: [] })
  const at = new Date(2026, 11, 14, 9, 5).getTime()
  it('名单表保留学号文本，补序号与绑定状态', () => {
    const table = rosterTable(
      list([member, { ...member, id: '2', number: '2024317210187', unbound: true }]),
    )
    expect(table[0]).toEqual(['序号', '姓名', '学号', '班级', '学院', '账号状态'])
    expect(table[1]).toEqual([1, '学生1', '0012', '生信2402', '信息学院', '已绑定'])
    // 前导零必须留在字符串里，导出后仍是文本单元格。
    expect(typeof table[1]![2]).toBe('string')
    expect(table[2]![5]).toBe('未绑定')
    // 头像属于个人资源，不进导出文件。
    expect(JSON.stringify(table)).not.toContain('qlogo')
  })
  it('课程信息表带教学班、人数与导出时间', () => {
    const table = infoTable(course, list([member], 68), at)
    expect(table[0]).toEqual(['项目', '内容'])
    expect(table).toContainEqual(['教学班', '0001A'])
    expect(table).toContainEqual(['学期', '2026秋'])
    expect(table).toContainEqual(['学生人数', 68])
    expect(table).toContainEqual(['导出时间', '2026-12-14 09:05'])
  })
  it('两个工作表带筛选范围与冻结首行', () => {
    const sheets = rosterSheets(course, list([member]), at)
    expect(sheets.map((s) => s.sheet)).toEqual(['学生名单', '课程信息'])
    expect(sheets[0]!.autoFilter).toEqual({
      from: { row: 1, column: 1 },
      to: { row: 2, column: 6 },
    })
    expect(sheets[0]!.stickyRowsCount).toBe(1)
    expect(sheets[0]!.showGridLines).toBe(false)
    expect(sheets[0]!.data![0]![0]).toMatchObject({ value: '序号', backgroundColor: '#C8102E' })
  })
  it('路径落在成员名单目录，按 xlsx 命名', () => {
    expect(rosterPath(course, at)).toBe(
      '雨课堂(yuketang-tookit)/成员名单/生物文本挖掘/2026-12-14 2026秋-[主修课程]生物文本挖掘-0001A(生信2401,生信2402) 成员名单.xlsx',
    )
  })
  it('从课程名解析教学班，缺失时留空', () => {
    expect(section(course.name)).toBe('0001A')
    expect(section('大学物理B')).toBe('')
  })
})
