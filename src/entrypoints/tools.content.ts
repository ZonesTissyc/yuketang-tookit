import { installDrawer } from '../components/drawer'
import { hint } from '../integrations/location'
import { sendMessage } from '../messaging'
import { defaultLocation, type Section } from '../shared/model'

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
    const resetDrawer = child ? undefined : installDrawer(ctx)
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
      resetDrawer?.()
      const path = location.pathname
      const report = hint(location.href)
      const home =
        path.startsWith('/v2/web/index') &&
        document.querySelector('.el-tabs__item.is-active')?.textContent?.includes('我听的课')
      const selector = child
        ? '.right-btn-wrapper .print-btn'
        : home
          ? '.index_search_container'
          : report.lesson
            ? '.lesson-header-left'
            : report.course
              ? '.log .radioTab > .el-radio-group'
              : ''
      const anchor =
        enabled && selector
          ? Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
              (e) => e.getClientRects().length,
            )
          : null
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
        inheritStyles: true,
        anchor,
        append: child ? 'before' : report.lesson ? 'last' : 'after',
        onMount(container) {
          const style = document.createElement('style')
          style.textContent = `:host{all:initial;display:inline-flex;vertical-align:top;flex:none;position:relative;z-index:2;margin:0 12px;align-self:center;margin-right:auto}
 body{margin:0} div{display:flex;gap:10px;align-items:center}
 button{position:relative;display:flex;align-items:center;gap:6px;height:32px;box-sizing:border-box;background:#e7efff;color:#2059d6;border:1px solid #b5cbff;font:14px/1 "Microsoft YaHei UI",sans-serif;white-space:nowrap;cursor:pointer;border-radius:5px;padding:0 13px}
 button:hover{background:#d6e5ff;border-color:#719cff}
 button:first-of-type{background:#2865ed;color:white;border-color:#2865ed}
 button:first-of-type:hover{background:#174fd0}
 button:disabled{opacity:.65;cursor:wait}
 small{font-size:12px}small:empty{display:none}small::after{content:"";position:absolute;bottom:0;left:0;height:3px;width:var(--completed);background:#a9dcff}
 svg{height:16px;width:16px}
 @media(max-width:900px){button{padding-inline:7px}div{gap:5px}svg{display:none}}`
          container.append(style)
          const icons: Record<string, string> = {
            courses: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 17h7 M17.5 14v7',
            archive: 'M3 4h18v4H3z M5 8v12h14V8 M10 12h4',
            members:
              'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
            files: 'M12 3v12 M7 10l5 5 5-5 M4 15v5h16v-5',
          }
          const add = (label: string, section?: Section) => {
            const button = document.createElement('button')
            button.type = 'button'
            if (child) button.title = '默认保存到 ' + defaultLocation + ' / 课程名称'
            const text = document.createElement('span')
            text.textContent = label
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
            svg.setAttribute('viewBox', '0 0 24 24')
            svg.setAttribute('aria-hidden', 'true')
            const icon = document.createElementNS(svg.namespaceURI, 'path')
            icon.setAttribute('d', icons[section ?? ''] ?? icons.files!)
            icon.setAttribute('fill', 'none')
            icon.setAttribute('stroke', 'currentColor')
            icon.setAttribute('stroke-width', '2')
            icon.setAttribute('stroke-linejoin', 'round')
            svg.append(icon)
            button.append(svg, text, document.createElement('small'))
            button.onclick = async (event) => {
              if (!event.isTrusted) return
              event.stopPropagation()
              button.disabled = true
              try {
                if (section) await sendMessage('drawer', { section, resume: label === '雨课堂工具助手' })
                else {
                  text.textContent = '正在读取…'
                  text.textContent = await sendMessage('quick', {})
                }
              } catch (e) {
                text.textContent = '操作失败，重试'
                button.title = e instanceof Error ? e.message : '请检查登录状态'
              } finally {
                button.disabled = false
                ctx.setTimeout(() => {
                  if (!button.disabled) {
                    text.textContent = label
                    if (child) button.title = '默认保存到 ' + defaultLocation + ' / 课程名称'
                  }
                }, 4000)
              }
            }
            container.append(button)
          }
          if (child) add('保存 PDF')
          else if (home) {
            add('雨课堂工具助手', 'courses')
            add('批量导出课件', 'courses')
            add('课程归档', 'archive')
          } else if (report.lesson) add('导出本次课件', 'files')
          else {
            add('导出课件', 'files')
            add('查看成员', 'members')
          }
        },
      })
      if (revision !== generation || !anchor.isConnected || !ctx.isValid) return
      const display = anchor.style.display,
        align = anchor.style.verticalAlign
      if (home) {
        anchor.style.display = 'inline-flex'
        anchor.style.verticalAlign = 'top'
        ui.shadowHost.style.marginBottom = getComputedStyle(anchor).marginBottom
      }
      ui.mount()
      remove = () => {
        ui.remove()
        if (home) {
          anchor.style.display = display
          anchor.style.verticalAlign = align
        }
      }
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
