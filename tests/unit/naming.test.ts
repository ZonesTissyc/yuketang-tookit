import { it, expect, vi, afterEach } from 'vitest'
import { installNaming, rememberName, suggestedName } from '../../src/services/naming'

type Suggestion = { filename: string; conflictAction: string } | undefined
type Listener = (item: { url: string }, suggest: (value?: Suggestion) => void) => boolean

function setup() {
  const store = new Map<string, unknown>()
  const listeners: Listener[] = []
  vi.stubGlobal('chrome', {
    storage: {
      session: {
        get: async (key: string | null) =>
          key === null
            ? Object.fromEntries(store)
            : store.has(key)
              ? { [key]: store.get(key) }
              : {},
        set: async (items: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(items)) store.set(key, value)
        },
        remove: async (keys: string | string[]) => {
          for (const key of Array.isArray(keys) ? keys : [keys]) store.delete(key)
        },
      },
    },
    downloads: {
      onDeterminingFilename: { addListener: (listener: Listener) => listeners.push(listener) },
    },
  })
  return { store, listeners }
}
const name = '雨课堂(yuketang-tookit)/成员名单/高等数学 成员名单.xlsx'
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it('按临时地址建议分层中文文件名，且一次下载只建议一次', async () => {
  const { listeners } = setup()
  installNaming()
  const url = 'blob:chrome-extension://test/1'
  await rememberName(url, name)
  const first = vi.fn()
  expect(listeners[0]!({ url }, first)).toBe(true)
  await vi.waitFor(() =>
    expect(first).toHaveBeenCalledWith({ filename: name, conflictAction: 'uniquify' }),
  )
  const second = vi.fn()
  listeners[0]!({ url }, second)
  await vi.waitFor(() => expect(second).toHaveBeenCalledWith(undefined))
  expect(second).toHaveBeenCalledTimes(1)
})
it('未登记或过期的建议回落到浏览器默认命名', async () => {
  const { store } = setup()
  store.set('downloadName:blob:chrome-extension://test/2', {
    name: '旧名.pdf',
    at: Date.now() - 5 * 60_000,
  })
  expect(await suggestedName('blob:chrome-extension://test/2')).toBe('')
  expect(await suggestedName('blob:chrome-extension://test/3')).toBe('')
})
it('启动时清理上次运行遗留的过期建议', async () => {
  const { store } = setup()
  store.set('downloadName:blob:chrome-extension://test/4', {
    name: '旧名.pdf',
    at: Date.now() - 5 * 60_000,
  })
  store.set('downloadName:blob:chrome-extension://test/5', { name: '新名.pdf', at: Date.now() })
  store.set('unrelated', 1)
  installNaming()
  await vi.waitFor(() => expect(store.has('downloadName:blob:chrome-extension://test/4')).toBe(false))
  expect(store.has('downloadName:blob:chrome-extension://test/5')).toBe(true)
  expect(store.has('unrelated')).toBe(true)
})
