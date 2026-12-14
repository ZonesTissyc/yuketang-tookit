/**
 * 当前 Chromium 对 blob: 下载不再采用 downloads.download 的 filename 参数，
 * 文件名只能通过 downloads.onDeterminingFilename 建议。建议按临时 URL 存放，
 * 用 session 存储保存，后台在事件到达前被回收也不会丢；一次下载只消费一条。
 */
const prefix = 'downloadName:'
const lifetime = 120_000

interface Pending {
  name: string
  at: number
}
const keyFor = (url: string) => prefix + url
export async function rememberName(url: string, filename: string) {
  await chrome.storage.session.set({ [keyFor(url)]: { name: filename, at: Date.now() } })
}
export async function suggestedName(url: string) {
  const key = keyFor(url)
  const data = await chrome.storage.session.get(key)
  const item = data[key] as Pending | undefined
  if (!item) return ''
  await chrome.storage.session.remove(key)
  return Date.now() - item.at < lifetime ? item.name : ''
}
/** 清理上次运行遗留的过期建议，避免中断的下载长期占用会话存储。 */
async function sweep() {
  const data = await chrome.storage.session.get(null)
  const keys = Object.keys(data).filter((key) => {
    if (!key.startsWith(prefix)) return false
    const item = data[key] as Pending | undefined
    return !item || Date.now() - item.at >= lifetime
  })
  if (keys.length) await chrome.storage.session.remove(keys)
}
export function installNaming() {
  chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
    // 读取建议是异步的，必须返回 true，且每次只调用一次 suggest。
    void suggestedName(item.url).then(
      (name) => suggest(name ? { filename: name, conflictAction: 'uniquify' } : undefined),
      () => suggest(),
    )
    return true
  })
  void sweep().catch(() => {})
}
