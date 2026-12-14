import type { Notice } from '../messaging'
import { active, defaultLocation, rosterLocation, type Phase } from './model'
const locationHint = '默认位置：' + defaultLocation + ' / 课程名称'
const rosterHint = '默认位置：浏览器下载目录 / ' + rosterLocation.replaceAll('/', ' / ')
export function downloadStarted(count: number): Notice {
  return { text: '开始下载 ' + count + ' 份课件', tone: 'info', detail: locationHint }
}
export function rosterSaved(course: string, count: number): Notice {
  return {
    text: '已保存 ' + count + ' 人的成员名单',
    tone: 'success',
    detail: course + ' · ' + rosterHint,
  }
}
export function rosterFailed(error: string): Notice {
  return { text: '成员名单保存失败', tone: 'error', detail: error }
}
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
  return {
    text,
    tone: failed && !done ? 'error' : failed || cancelled || !done ? 'warning' : 'success',
    detail: done ? locationHint : undefined,
  }
}
