import { it, expect, vi, afterEach } from 'vitest'
import { waitForDownload } from '../../src/services/download'
afterEach(() => vi.unstubAllGlobals())
it('取消后按磁盘下载的最终状态区分已完成和中断', async () => {
  const signal = AbortSignal.abort()
  const search = vi
    .fn()
    .mockResolvedValueOnce([{ state: 'complete' }])
    .mockResolvedValueOnce([{ state: 'interrupted' }])
  vi.stubGlobal('chrome', {
    downloads: { search, cancel: vi.fn().mockRejectedValue(Error('下载已经结束')) },
  })
  await expect(waitForDownload(10, signal)).resolves.toBeUndefined()
  await expect(waitForDownload(11, signal)).rejects.toBe(signal.reason)
})
