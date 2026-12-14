import { describe, it, expect } from 'vitest'
import { rosterFailed, rosterSaved, summary } from '../../src/shared/summary'
describe('按提交汇总下载结果', () => {
  it('仍在处理或等待恢复的批次不提示完成', () => {
    expect(summary(['done', 'saving'], 0)).toBeUndefined()
    expect(summary(['failed', 'paused'], 0)).toBeUndefined()
  })
  it('整批只生成一条摘要，区分失败、取消和跳过项', () => {
    expect(summary(['done', 'done', 'cancelled', 'failed'], 1)).toEqual({
      tone: 'warning',
      detail: expect.stringContaining('雨课堂(yuketang-tookit)'),
      text: '已下载 2 份，失败 1 份，已取消 1 份，跳过 1 份',
    })
    expect(summary([], 2)).toEqual({ tone: 'warning', text: '跳过 2 份' })
    expect(summary(['failed'], 0)?.tone).toBe('error')
    expect(summary(['failed', 'cancelled'], 0)?.detail).toBeUndefined()
    expect(summary(['done', 'done'], 0)).toEqual({
      tone: 'success',
      text: '已下载 2 份',
      detail: expect.stringContaining('课件导出'),
    })
  })
  it('名单提示带人数、课程与成员名单目录', () => {
    expect(rosterSaved('生物文本挖掘', 68)).toEqual({
      text: '已保存 68 人的成员名单',
      tone: 'success',
      detail: expect.stringContaining('成员名单'),
    })
    expect(rosterSaved('生物文本挖掘', 68).detail).toContain('生物文本挖掘')
    expect(rosterSaved('生物文本挖掘', 68).detail).not.toContain('课件导出')
    expect(rosterFailed('下载中断')).toEqual({
      text: '成员名单保存失败',
      tone: 'error',
      detail: '下载中断',
    })
  })
})
