import { z } from 'zod'

export const repository = 'https://github.com/ZonesTissyc/yuketang-tookit'
export const latestRelease = 'https://api.github.com/repos/ZonesTissyc/yuketang-tookit/releases/latest'
export const changelog = [
  {
    version: '1.1.0',
    changes: [
      '在雨课堂右侧栏选择课件，跨课程批量保存 PDF。',
      '在课堂报告中直接保存当前课件，下载结果可在任务中查看。',
      '设置页新增图文指南、更新日志和项目入口。',
    ],
  },
  { version: '0.6.0', changes: ['通过工具栏弹窗选择课程、导出课件和管理课程归档。'] },
]

const stable = z.object({
  tag_name: z.string().regex(/^v?\d{1,5}\.\d{1,5}\.\d{1,5}$/),
  draft: z.literal(false),
  prerelease: z.literal(false),
})
export function releaseVersion(data: unknown) {
  return stable.parse(data).tag_name.replace(/^v/, '')
}
export function newer(candidate: string, current: string) {
  const a = candidate.split('.').map(Number)
  const b = current.split('.').map(Number)
  for (let i = 0; i < 4; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0)
    if (diff) return diff > 0
  }
  return false
}

export function updateChannel(type: string, id: string) {
  if (type === 'development')
    return { label: 'GitHub Releases', url: repository + '/releases/latest', manual: true }
  if (id === 'imbcjaljdpbeegmdckaoefkalokkhfij')
    return {
      label: 'Edge 加载项',
      url: 'https://microsoftedge.microsoft.com/addons/detail/' + id,
      manual: false,
    }
  return {
    label: 'Chrome 应用商店',
    url: 'https://chromewebstore.google.com/detail/' + id,
    manual: false,
  }
}
