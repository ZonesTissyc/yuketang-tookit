import type { Slide, DownloadRecord } from '../shared/model'
import { rememberName } from './naming'

export async function lookup(id: number): Promise<DownloadRecord> {
  const [item] = await chrome.downloads.search({ id })
  return { id, exists: !item ? 'unknown' : item.exists ? 'present' : 'missing' }
}
export async function downloadPdf(url: string, filename: string) {
  // blob: 下载的 filename 参数会被浏览器忽略，先登记建议名再交给下载接口。
  await rememberName(url, filename).catch(() => {})
  return await chrome.downloads.download({ url, filename, saveAs: false, conflictAction: 'uniquify' })
}
export async function waitForDownload(id: number, signal: AbortSignal) {
  while (true) {
    if (signal.aborted) {
      // 浏览器有可能已完成写入，取消请求本身不能证明文件未保存。
      await chrome.downloads.cancel(id).catch(() => {})
      const [final] = await chrome.downloads.search({ id })
      if (final?.state === 'complete') return
      signal.throwIfAborted()
    }
    const [item] = await chrome.downloads.search({ id })
    if (!item) throw Error('下载记录不可用，请核对本地文件')
    if (item.state === 'complete') return
    if (item.state === 'interrupted') throw Error('下载中断 ' + (item.error ?? ''))
    await new Promise((resolve) => setTimeout(resolve, 450))
  }
}
export async function withPdf(
  slides: Slide[],
  signal: AbortSignal,
  progress: (n: number) => void,
  save: (url: string) => Promise<void>,
) {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.BLOBS],
      justification: '在本地将课件原图按页合成为 PDF 并提供下载链接',
    })
  }
  const port = chrome.runtime.connect({ name: 'ykt-pdf' })
  try {
    const url = await new Promise<string>((resolve, reject) => {
      const abort = () => reject(Error('已取消'))
      if (signal.aborted) return abort()
      signal.addEventListener('abort', abort, { once: true })
      port.onDisconnect.addListener(() =>
        reject(Error(chrome.runtime.lastError?.message || '后台合成已中断')),
      )
      port.onMessage.addListener((m) => {
        if (m.type === 'error') reject(Error(m.error))
        if (m.type === 'progress') progress(m.n)
        if (m.type === 'ready') resolve(m.url)
      })
      port.postMessage({ slides })
    })
    signal.throwIfAborted()
    await save(url)
  } finally {
    port.disconnect()
    await chrome.offscreen.closeDocument().catch(() => {})
  }
}
