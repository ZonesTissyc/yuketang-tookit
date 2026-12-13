import type { Notice } from '../messaging'

const queue: Notice[] = []
const duration = 4000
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
 .info{background:#eff5ff;color:#194fac;border-color:#b6cffb}
 .warning{background:#fffaed;color:#864900;border-color:#f5d088}.error{background:#fff2f1;color:#a22d25;border-color:#ffbbb5}
 @media (prefers-reduced-motion:no-preference){
   button{animation:pop-in 260ms cubic-bezier(.2,.8,.25,1) both,fade-out 160ms ease-in ${duration - 160}ms forwards}
   @keyframes pop-in{
     from{opacity:0;transform:translateY(-26px) scale(.94)}
     75%{opacity:1;transform:translateY(2px) scale(1.01)}
     to{opacity:1;transform:none}
   }
   @keyframes fade-out{to{opacity:0;transform:translateY(-8px)}}
 }
 small{display:block;font-size:12px;overflow-wrap:anywhere}
 b{flex:none;border-radius:50%;border:1.5px solid;width:15px;line-height:15px;font-size:12px}`
  const btn = document.createElement('button')
  btn.className = item.tone
  const symbol = document.createElement('b')
  symbol.ariaHidden = 'true'
  symbol.textContent = item.tone === 'info' ? '↓' : item.tone === 'success' ? '✓' : '!'
  const message = document.createElement('span')
  message.textContent = item.text
  if (item.detail) {
    const detail = document.createElement('small')
    detail.textContent = item.detail
    message.append(detail)
  }
  btn.append(symbol, message)
  btn.ariaLabel = [item.text, item.detail, '点击关闭'].filter(Boolean).join('，')
  host.setAttribute('role', 'status')
  root.append(style, btn)
  document.body.append(host)
  const timer = window.setTimeout(dismiss, duration)
  function dismiss() {
    clearTimeout(timer)
    host.remove()
    next()
  }
  btn.onclick = dismiss
}
