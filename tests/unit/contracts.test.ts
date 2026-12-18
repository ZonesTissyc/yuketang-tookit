import { describe, it, expect, vi, afterEach } from 'vitest'
import { hint, site } from '../../src/integrations/location'
import { unpack, verify } from '../../src/integrations/client'
import { parseDocument, scan, courses } from '../../src/integrations/api'
import { toggleRange, selectionInfo } from '../../src/features/selection'
import { segment, pathFor, recordKey, coursewareLabel, type Presentation } from '../../src/shared/model'
import { fetchImage } from '../../src/services/pdf'
const origin = 'https://changjiang.yuketang.cn'
const source = { tabId: 1, origin, account: '9' }
const course = { id: '8', name: '数学', folder: '数学', term: '2026春', teacher: '教师' }
const file: Presentation = {
  lesson: { course, id: '1', time: 0, title: '数列' },
  id: '1000000000000000001',
  count: 2,
  index: 1,
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
describe('选择和文件规则', () => {
  it('全选和取消只作用于筛选结果', () => {
    const result = toggleRange(['a'], ['b', 'c'], true)
    expect(selectionInfo(result, ['a', 'c'])).toEqual({ hidden: 1, all: true, some: false })
    expect(toggleRange(result, ['a', 'c'], false)).toEqual(['b'])
  })
  it('处理空名、保留名、特殊字符和长名', () => {
    expect(segment('..')).toBe('未命名')
    expect(segment('NUL')).toBe('_NUL')
    expect(segment('a:b*c. ')).toBe('a_b_c')
    expect(segment('课'.repeat(140))).toHaveLength(74)
  })
  it('生成相对路径并保留多课件序号', () => {
    expect(pathFor(file, '')).toBe('雨课堂(yuketang-tookit)/课件导出/数学/数列 课件 01.pdf')
  })
  it('多课件优先显示课件名称，缺失或同名时退回序号', () => {
    expect(coursewareLabel({ ...file, name: '数列基础' })).toBe('数列基础')
    expect(coursewareLabel({ ...file, name: '数列' })).toBe('课件 1')
    expect(coursewareLabel(file)).toBe('课件 1')
    expect(coursewareLabel({ ...file, count: 1, name: '数列基础' })).toBe('')
  })
  it('账号、站点和课程隔离，19 位 ID 不丢失精度', () => {
    const key = recordKey(source, file)
    expect(key).toContain(file.id)
    expect(key).not.toBe(recordKey({ ...source, account: '10' }, file))
    expect(key).not.toBe(recordKey({ ...source, origin: 'https://www.yuketang.cn' }, file))
    expect(key).not.toBe(
      recordKey(source, { ...file, lesson: { ...file.lesson, course: { ...course, id: '2' } } }),
    )
  })
})
describe('接口与网页适配', () => {
  it('仅接受 HTTPS 雨课堂站点', () => {
    for (const url of [
      'http://changjiang.yuketang.cn',
      'https://yuketang.cn.invalid',
      'https://xyuketang.cn',
      'file:///tmp',
    ])
      expect(site(url)).toBe('')
  })
  it('正确定位课堂和课程', () => {
    expect(hint(origin + '/v2/web/student-lesson-report/11/22/33')).toEqual({
      course: '11',
      lesson: '22',
    })
    expect(hint(origin + '/v2/web/studentLog/99')).toEqual({ course: '99' })
  })
  it('校验两种业务状态，拒绝空数据和登录页', () => {
    expect(unpack({ code: 0, data: 1 })).toBe(1)
    expect(unpack({ errcode: 0, data: 2 })).toBe(2)
    for (const bad of [null, '<html>', { errcode: 100 }, { code: 403 }, {}])
      expect(() => unpack(bad)).toThrow()
  })
  it('按原始编号排序，允许站点返回非连续页', () => {
    const data = {
      presentation: {},
      slides: [9, 4, 6].map((index) => ({ index, cover: origin + '/slide' })),
    }
    expect(parseDocument(data, '1').slides.map((s) => s.index)).toEqual([4, 6, 9])
  })
  it('重复编号、空图片、非雨课堂域名必须显式失败', () => {
    const slide = { index: 1, cover: origin + '/slide' }
    for (const other of [slide, { index: 2 }, { index: 2, cover: 'https://example.com' }])
      expect(() => parseDocument({ presentation: {}, slides: [slide, other] }, '1')).toThrow('第 2 页')
  })
  function fixture(data: Record<string, unknown>) {
    vi.stubGlobal('chrome', {
      scripting: {
        executeScript: async ({ args }: { args: string[] }) => {
          const path = args[1]!.split('?')[0]!
          return [{ result: { status: 200, json: { code: 0, data: data[path] ?? { user_id: 9 } } } }]
        },
      },
    })
  }
  it('切换账号时停止操作', async () => {
    fixture({ '/v2/api/web/userinfo': { user_id: 10 } })
    await expect(verify(source)).rejects.toThrow('账号已切换')
  })
  it('识别同名课程并区分目录', async () => {
    fixture({ '/v2/api/web/courses/list': { list: [1, 2].map((id) => ({ id, name: '同名' })) } })
    expect((await courses(source)).map((c) => c.folder)).toEqual(['同名 - 1', '同名 - 2'])
  })
  it('一堂多个课件时读取课件名称且重复引用只保留一次', async () => {
    fixture({
      '/v2/api/web/logs/learn/8': {
        activities: [
          { type: 14, courseware_id: '12' },
          { type: 14, courseware_id: '12' },
        ],
      },
      '/api/v3/classroom-report/student/review': {
        timelineList: [{ pres: 'a' }, { presentationId: 'b' }, { presentationId: 'a' }],
      },
      '/api/v3/lesson-summary/student': {
        presentations: [
          { id: 'a', title: '数列基础' },
          { id: 'b', title: '极限入门' },
        ],
      },
    })
    const result = await scan(source, course)
    expect(result.files.map((f) => [f.id, f.count, f.name])).toEqual([
      ['a', 2, '数列基础'],
      ['b', 2, '极限入门'],
    ])
  })
  it('课件名称读取失败时仍返回课件列表', async () => {
    fixture({
      '/v2/api/web/logs/learn/8': { activities: [{ type: 14, courseware_id: '12' }] },
      '/api/v3/classroom-report/student/review': {
        timelineList: [{ pres: 'a' }, { pres: 'b' }],
      },
      '/api/v3/lesson-summary/student': { presentations: 'bad' },
    })
    const result = await scan(source, course)
    expect(result.files.map((f) => [f.id, f.name])).toEqual([
      ['a', undefined],
      ['b', undefined],
    ])
    expect(result.errors).toEqual([])
  })
  it('只有一份课件时不额外读取课堂小结', async () => {
    let calls = 0
    const fixtures: Record<string, unknown> = {
      '/v2/api/web/logs/learn/8': { activities: [{ type: 14, courseware_id: '12' }] },
      '/api/v3/classroom-report/student/review': { timelineList: [{ pres: 'a' }] },
    }
    vi.stubGlobal('chrome', {
      scripting: {
        executeScript: async ({ args }: { args: string[] }) => {
          const path = args[1]!.split('?')[0]!
          if (path.includes('lesson-summary')) calls++
          return [{ result: { status: 200, json: { code: 0, data: fixtures[path] ?? { user_id: 9 } } } }]
        },
      },
    })
    const result = await scan(source, course)
    expect(result.files.map((f) => [f.id, f.count])).toEqual([['a', 1]])
    expect(calls).toBe(0)
  })
  it('暂时错误最多重试三次', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    const result = expect(fetchImage(origin, new AbortController().signal)).rejects.toThrow()
    await vi.runAllTimersAsync()
    await result
    expect(fetch).toHaveBeenCalledTimes(4)
  })
})
