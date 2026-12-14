import { z } from 'zod'
import type { Source } from '../shared/model'
import { hint, site } from './location'

export class SessionError extends Error {}
export const problem = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请重试')
const ident = z.union([z.string().regex(/^\d+$/), z.number().int().positive()]).transform(String)
const user = z.object({
  user_id: ident.optional(),
  id: ident.optional(),
  user: z.object({ user_id: ident }).optional(),
})
const envelope = z.object({
  errcode: z.number().optional(),
  code: z.number().optional(),
  data: z.unknown().optional(),
})
export function unpack(value: unknown) {
  const parsed = envelope.safeParse(value)
  if (!parsed.success) throw Error('雨课堂响应格式异常')
  const { errcode, code, data } = parsed.data
  const status = errcode ?? code
  if (status === 401) throw new SessionError('登录失效，请重新登录雨课堂')
  if (status === 403) throw Error('无权访问该内容')
  if (status !== 0) throw Error(status === undefined ? '缺少接口状态码' : '雨课堂返回错误 ' + status)
  return data
}
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)
  if (!result.success)
    throw Error('雨课堂数据结构异常，无法识别 ' + result.error.issues[0]!.path.join('.'))
  return result.data
}

async function call(
  source: Pick<Source, 'tabId' | 'origin'>,
  path: string,
  write: { classroom_id: number; action: number } | undefined,
  raw: boolean,
) {
  if (!site(source.origin) || !path.startsWith('/')) throw new SessionError('来源页面无效')
  const [execution] = await chrome.scripting
    .executeScript({
      target: { tabId: source.tabId },
      world: 'ISOLATED',
      args: [source.origin, path, write ?? null] as const,
      func: async (
        origin: string,
        route: string,
        body: { classroom_id: number; action: number } | null,
      ): Promise<{ status: number; json?: unknown; detail?: string }> => {
        if (location.origin !== origin || new URL(route, origin).origin !== origin)
          return { status: 401 }
        const headers: Record<string, string> = {}
        if (body) {
          const csrf = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1]
          if (csrf) headers['X-CSRFToken'] = decodeURIComponent(csrf)
          headers['Content-Type'] = 'application/json'
        }
        try {
          const response = await fetch(new URL(route, origin), {
            method: body ? 'POST' : 'GET',
            headers,
            credentials: 'include',
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(20000),
          })
          // 开放接口用 msg 说明原因（如「系统异常」），一并带回以免只剩状态码。
          if (!response.ok) {
            const detail = await response
              .json()
              .then((json: unknown) =>
                json && typeof (json as { msg?: unknown }).msg === 'string'
                  ? ((json as { msg: string }).msg)
                  : '',
              )
              .catch(() => '')
            return { status: response.status, detail }
          }
          try {
            const json = await response.json()
            return { status: 200, json }
          } catch {
            return { status: 401 }
          }
        } catch {
          return { status: 0 }
        }
      },
    })
    .catch(() => {
      throw new SessionError('来源页面已关闭或正在切换，请重新连接')
    })
  const result = execution?.result
  if (!result || result.status === 401) throw new SessionError('登录失效，请重新打开已登录的雨课堂页面')
  if (result.status === 403) throw Error('没有访问权限')
  if (result.status !== 200)
    throw Error(
      result.detail ||
        (result.status ? '雨课堂请求失败 ' + result.status : '网络请求失败，请重试'),
    )
  // 开放接口自带 success/msg，没有 errcode，需要拿到完整包装自行判断。
  return raw ? result.json : unpack(result.json)
}
export function request(
  source: Pick<Source, 'tabId' | 'origin'>,
  path: string,
  write?: { classroom_id: number; action: number },
) {
  return call(source, path, write, false)
}
export function rawRequest(source: Pick<Source, 'tabId' | 'origin'>, path: string) {
  return call(source, path, undefined, true)
}
async function account(source: Pick<Source, 'tabId' | 'origin'>) {
  const data = await request(source, '/v2/api/web/userinfo')
  const u = user.safeParse(Array.isArray(data) ? data[0] : data)
  const id = u.success && (u.data.user_id ?? u.data.user?.user_id ?? u.data.id)
  if (!id) throw new SessionError('未识别到已登录的账号')
  return id
}
export async function verify(source: Source) {
  try {
    if ((await account(source)) !== source.account)
      throw new SessionError('账号已切换，请使用原账号继续')
  } catch (e) {
    throw e instanceof SessionError ? e : new SessionError('无法核对账号，请检查网络或重新登录')
  }
}
export async function connect(tabId?: number) {
  const tabs = await chrome.tabs.query({ url: 'https://*.yuketang.cn/*' })
  const tab = tabId ? tabs.find((t) => t.id === tabId) : (tabs.find((t) => t.active) ?? tabs[0])
  if (!tab?.id || !site(tab.url)) throw new SessionError('请先打开并登录雨课堂')
  const base = { tabId: tab.id, origin: site(tab.url) }
  return { source: { ...base, account: await account(base) }, hint: hint(tab.url!) }
}
