import { render } from '../../services/pdf'
import type { Slide } from '../../shared/model'

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'ykt-pdf') return
  const controller = new AbortController()
  let url = ''
  const heartbeat = setInterval(() => port.postMessage({ type: 'alive' }), 15000)
  port.onDisconnect.addListener(() => {
    controller.abort()
    clearInterval(heartbeat)
    if (url) URL.revokeObjectURL(url)
  })
  port.onMessage.addListener(async ({ slides }: { slides: Slide[] }) => {
    try {
      const blob = await render(slides, controller.signal, (n) =>
        port.postMessage({ type: 'progress', n }),
      )
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      port.postMessage({ type: 'ready', url })
    } catch (e) {
      if (!controller.signal.aborted)
        port.postMessage({ type: 'error', error: e instanceof Error ? e.message : '生成失败' })
    }
  })
})
