import { z } from 'zod'

export const repository = 'https://github.com/ZonesTissyc/yuketang-tookit'
export const latestRelease = 'https://api.github.com/repos/ZonesTissyc/yuketang-tookit/releases/latest'
export const changelog = [
  {
    version: '1.2.3',
    changes: [
      '移除课件预览页面的“保存 PDF”按钮，统一从课堂报告的“导出本次课件”入口选择课件。',
      '同一课堂有多份课件时，在课件列表和下载选项中显示课件文件名。',
    ],
  },
  {
    version: '1.2.2',
    changes: ['扩展名称更新为“雨课堂工具助手 - 批量导出课件 | 课程归档”，功能与权限保持不变。'],
  },
  {
    version: '1.2.1',
    changes: [
      '修复部分 Chromium 版本下载课件和成员名单时忽略中文目录与文件名，文件落在下载目录根部并变成一段随机编号。',
    ],
  },
  {
    version: '1.2.0',
    changes: [
      '新增查看课程成员：在课程页或管理页查看学生名单，可按姓名、学号、班级、学院搜索。',
      '成员名单可导出为 Excel，包含学生名单与课程信息两个工作表。',
      '下载任务可按课件导出和成员名单分类查看，名单保存完成后顶部提示人数与位置。',
    ],
  },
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
