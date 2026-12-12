import { hint } from '../integrations/location'
import { sendMessage } from '../messaging'
import type { Section } from '../shared/model'

export default defineContentScript({
  matches: ['https://*.yuketang.cn/*'],
  allFrames: true,
  runAt: 'document_idle',
  async main(ctx) {
    const child = window.top !== window
    if (
      child &&
      (!location.pathname.startsWith('/m/v2/lesson/student/') ||
        window.location.ancestorOrigins[0] !== location.origin)
    )
      return
    let enabled = (await chrome.storage.local.get('enhance')).enhance !== false
    let current: Element | undefined,
      remove: (() => void) | undefined,
      previous = ''
    let timer = 0,
      generation = 0
    const reset = () => {
      generation++
      remove?.()
      remove = undefined
      current = undefined
    }
    async function update() {
      if (!ctx.isValid) return
      const path = location.pathname
      const report = hint(location.href)
      const home =
        path.startsWith('/v2/web/index') &&
        document.querySelector('.el-tabs__item.is-active')?.textContent?.includes('我听的课')
      const selector = child
        ? '.right-btn-wrapper .print-btn'
        : home
          ? '.el-tabs__header'
          : report.lesson
            ? '.lesson-header-left'
            : report.course
              ? '.mainTab__header-inner'
              : ''
      const anchor = enabled && selector ? document.querySelector(selector) : null
      if (!anchor || !anchor.getClientRects().length) {
        reset()
        return
      }
      if (current === anchor && previous === location.href) return
      reset()
      const revision = generation
      previous = location.href
      current = anchor
      const ui = await createShadowRootUi(ctx, {
        name: 'ykt-course-actions',
        position: 'inline',
        anchor,
        append: child ? 'before' : home ? 'after' : 'last',
        onMount(container) {
          const style = document.createElement('style')
          style.textContent = `:host{display:inline-flex;vertical-align:middle;flex:none;position:relative;z-index:2}
     div{display:flex;gap:8px;align-items:center;padding:0 10px}
     button{background:#fff;color:#2368b5;border:1px solid #bacfe6;font:14px/28px "Microsoft YaHei UI",sans-serif;white-space:nowrap;cursor:pointer;border-radius:4px;padding:0 10px}
     button:hover{background:#f0f6fd}button:disabled{opacity:.65;cursor:wait}`
          container.append(style)
          const add = (label: string, section?: Section) => {
            const button = document.createElement('button')
            button.type = 'button'
            button.textContent = label
            button.onclick = async (event) => {
              if (!event.isTrusted) return
              event.stopPropagation()
              button.disabled = true
              try {
                if (section) await sendMessage('openPanel', { section })
                else {
                  button.textContent = '正在读取…'
                  button.textContent = await sendMessage('quick', {})
                }
              } catch (e) {
                button.textContent = '操作失败，重试'
                button.title = e instanceof Error ? e.message : '请检查登录状态'
              } finally {
                button.disabled = false
                ctx.setTimeout(() => {
                  if (!button.disabled) button.textContent = label
                }, 4000)
              }
            }
            container.append(button)
          }
          if (child) add('保存 PDF')
          else if (home) {
            add('批量管理', 'courses')
            add('课程归档', 'archive')
          } else add(report.lesson ? '导出本次课件' : '导出课件', 'files')
        },
      })
      if (revision !== generation || !anchor.isConnected || !ctx.isValid) return
      ui.mount()
      remove = () => ui.remove()
    }
    function schedule() {
      if (timer) return
      timer = ctx.setTimeout(() => {
        timer = 0
        void update()
      }, 100)
    }
    const observer = new MutationObserver(schedule)
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    })
    ctx.addEventListener(window, 'wxt:locationchange', schedule)
    ctx.addEventListener(window, 'resize', schedule)
    function changed(changes: Record<string, chrome.storage.StorageChange>) {
      if (changes.enhance) {
        enabled = changes.enhance.newValue !== false
        schedule()
      }
    }
    chrome.storage.local.onChanged.addListener(changed)
    ctx.onInvalidated(() => {
      observer.disconnect()
      chrome.storage.local.onChanged.removeListener(changed)
      reset()
    })
    schedule()
  },
})
