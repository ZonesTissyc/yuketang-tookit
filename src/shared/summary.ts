import type { Notice } from '../messaging'
import { active, type Phase } from './model'
export function summary(phases: Phase[], skipped: number): Notice | undefined {
  if (phases.some((p) => active.includes(p) || p === 'paused')) return
  const count = (p: Phase) => phases.filter((item) => item === p).length
  const done = count('done'),
    failed = count('failed'),
    cancelled = count('cancelled')
  const text = [
    done && '已下载 ' + done + ' 份',
    failed && '失败 ' + failed + ' 份',
    cancelled && '已取消 ' + cancelled + ' 份',
    skipped && '跳过 ' + skipped + ' 份',
  ]
    .filter(Boolean)
    .join('，')
  return { text, tone: failed && !done ? 'error' : failed || cancelled || !done ? 'warning' : 'success' }
}
