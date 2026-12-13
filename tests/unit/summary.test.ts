import { describe, it, expect } from 'vitest'
import { summary } from '../../src/shared/summary'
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
})
