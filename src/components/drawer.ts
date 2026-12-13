import type { ContentScriptContext } from 'wxt/utils/content-script-context'
import { onMessage } from '../messaging'
import { toast } from './toast'

export function installDrawer(ctx: ContentScriptContext) {
  const host = document.createElement('ykt-assistant')
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `:host{all:initial;box-sizing:border-box;position:fixed;inset:0 0 0 auto;z-index:2147483645;width:min(var(--width,440px),100vw);box-shadow:-6px 0 24px #152e561f;background:white;border-left:1px solid #dce4f4;transition:transform .18s ease;display:block}
 :host(:not([open])){transform:translateX(105%);visibility:hidden}
 iframe{width:100%;height:100%;border:none;display:block}
 div{position:absolute;inset:0 auto 0 -4px;width:8px;cursor:ew-resize;touch-action:none}
 div:hover,div:focus-visible{background:#316dff55}
 @media(prefers-reduced-motion:reduce){:host{transition:none}}`
  const handle = document.createElement('div')
  handle.tabIndex = 0
  handle.setAttribute('role', 'separator')
  handle.setAttribute('aria-orientation', 'vertical')
  handle.ariaLabel = '调整侧栏宽度'
  let frame: HTMLIFrameElement | undefined,
    pinned = false,
    path = '',
    focus: HTMLElement | null = null
  const origin = new URL(chrome.runtime.getURL('/')).origin
  const resize = (width: number) => {
    const value = Math.min(800, Math.max(360, width))
    host.style.setProperty('--width', value + 'px')
    handle.setAttribute('aria-valuenow', String(value))
    return value
  }
  void chrome.storage.local
    .get('drawerWidth')
    .then(({ drawerWidth }) => resize(Number(drawerWidth) || 440))
  handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId)
  handle.onpointermove = (e) => {
    if (handle.hasPointerCapture(e.pointerId)) resize(innerWidth - e.clientX)
  }
  handle.onpointerup = (e) =>
    void chrome.storage.local.set({ drawerWidth: resize(innerWidth - e.clientX) })
  handle.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      void chrome.storage.local.set({
        drawerWidth: resize(host.offsetWidth + (e.key === 'ArrowLeft' ? 24 : -24)),
      })
  }
  function close() {
    if (!host.hasAttribute('open')) return
    host.removeAttribute('open')
    if (document.activeElement === host) focus?.focus({ preventScroll: true })
  }
  function reset() {
    if (path === location.href && host.isConnected) return
    close()
    frame?.remove()
    frame = undefined
    pinned = false
  }
  ctx.addEventListener(
    document,
    'pointerdown',
    (e) => {
      if (
        !pinned &&
        !e.composedPath().includes(host) &&
        !(e.target instanceof Element && e.target.matches('ykt-notification'))
      )
        close()
    },
    true,
  )
  ctx.addEventListener(document, 'keydown', (e) => {
    if (e.key === 'Escape') close()
  })
  ctx.addEventListener(window, 'wxt:locationchange', reset)
  const stop = onMessage('display', async ({ data }) => {
    if ('notice' in data) return toast(data.notice)
    if ('progress' in data) {
      const el = document.querySelector('ykt-course-actions')?.shadowRoot?.querySelector('small')
      if (el) {
        el.textContent = data.progress
        const [done, total] = data.progress.split('/').map(Number)
        el.style.setProperty('--completed', total ? (100 * done!) / total + '%' : '0%')
      }
      return
    }
    if ('pin' in data) {
      pinned = data.pin
      return
    }
    if ('close' in data) {
      if (!data.auto || !pinned) close()
      return
    }
    reset()
    if (!frame) {
      path = location.href
      frame = document.createElement('iframe')
      frame.title = '雨课堂工具助手'
      frame.src =
        chrome.runtime.getURL('workspace.html') +
        '?drawer=' +
        data.section +
        (data.ongoing ? '&ongoing=1' : '')
      root.replaceChildren(style, handle, frame)
      document.body.append(host)
    } else frame.contentWindow?.postMessage(data, origin)
    focus = document.activeElement as HTMLElement
    void host.offsetWidth
    host.setAttribute('open', '')
    frame.focus()
  })
  ctx.onInvalidated(() => {
    stop()
    host.remove()
  })
  return reset
}
