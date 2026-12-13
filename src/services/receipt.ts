import { sendMessage, type Notice } from '../messaging'
import type { ExportTask } from '../shared/model'
export type Receipt = NonNullable<ExportTask['receipt']>
export function receipt(sender: chrome.runtime.MessageSender, sourceTab: number): Receipt {
  const standalone =
    sender.frameId === 0 && sender.url?.startsWith(chrome.runtime.getURL('workspace.html')) === true
  return { standalone, tabId: sender.tab?.id ?? sourceTab, skipped: 0, sent: false }
}
export async function deliver({ standalone, tabId }: Receipt, notice: Notice) {
  if (standalone) await sendMessage('workspaceNotice', { tabId, notice }).catch(() => {})
  else await sendMessage('display', { notice }, { tabId, frameId: 0 }).catch(() => {})
}
