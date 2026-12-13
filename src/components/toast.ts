import type { Notice } from '../messaging'

const queue: Notice[] = []
let showing = false
export function toast(notice: Notice) {
  queue.push(notice)
  if (!showing) next()
}
function next() {
  const item = queue.shift()
  showing = !!item
  if (!item) return
  const host = document.createElement('ykt-notification')
  const root = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = `:host{all:initial;position:fixed;top:32px;left:50%;transform:translateX(-50%);z-index:2147483647;width:max-content;max-width:94vw}
 button{display:flex;align-items:center;gap:10px;min-height:44px;border-radius:5px;background:#effaf5;color:#116342;border:1px solid #a5dec4;padding:10px 18px;box-shadow:0 4px 18px #18355d1a;cursor:pointer;font:14px/22px "Microsoft YaHei UI",sans-serif}
 .warning{background:#fffaed;color:#864900;border-color:#f5d088}.error{background:#fff2f1;color:#a22d25;border-color:#ffbbb5}
 b{border-radius:50%;border:1.5px solid;width:15px;line-height:15px;font-size:12px}`
  const btn = document.createElement('button')
  btn.className = item.tone
  const symbol = document.createElement('b')
  symbol.ariaHidden = 'true'
  symbol.textContent = item.tone === 'success' ? '✓' : '!'
  btn.append(symbol, item.text)
  btn.ariaLabel = item.text + '，点击关闭'
  host.setAttribute('role', 'status')
  root.append(style, btn)
  document.body.append(host)
  const timer = window.setTimeout(dismiss, 2000)
  function dismiss() {
    clearTimeout(timer)
    host.remove()
    next()
  }
  btn.onclick = dismiss
}
