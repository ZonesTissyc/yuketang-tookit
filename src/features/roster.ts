import writeXlsxFile, {
  type CellObject,
  type FileContent,
  type Row,
  type Sheet,
} from 'write-excel-file/browser'
import { day, rosterLocation, segment, type Course, type MemberList } from '../shared/model'
import { rememberName } from '../services/naming'

type Value = string | number
/** 导出表就是二维数据，样式在写文件时才叠加，方便脱离浏览器单测。 */
export type Table = Value[][]

const font = '微软雅黑'
// 表头跟随参考文件：红底 C8102E + 白字加粗居中，行高 26。
const headerStyle = {
  fontWeight: 'bold',
  fontSize: 10,
  fontFamily: font,
  textColor: '#FFFFFF',
  backgroundColor: '#C8102E',
  align: 'center',
  alignVertical: 'center',
  height: 26,
} as const
const bodyStyle = {
  fontSize: 10,
  fontFamily: font,
  alignVertical: 'center',
  borderColor: '#E0E0E0',
  borderStyle: 'thin',
} as const
type Style = typeof headerStyle | typeof bodyStyle

const head = ['序号', '姓名', '学号', '班级', '学院', '账号状态']

export function section(name: string) {
  return name.match(/-(\d+[A-Za-z]?)\([^)]*\)$/)?.[1] ?? ''
}
function stamp(time: number) {
  const d = new Date(time)
  const hm = [d.getHours(), d.getMinutes()].map((v) => String(v).padStart(2, '0')).join(':')
  return day(time) + ' ' + hm
}
export function rosterTable(list: MemberList): Table {
  return [
    head,
    ...list.members.map((m, i) => [
      i + 1,
      m.name,
      // 学号必须保持字符串，13 位数字进 Excel 会被显示成科学计数。
      m.number,
      m.className,
      m.department,
      m.unbound ? '未绑定' : '已绑定',
    ]),
  ]
}
export function infoTable(course: Course, list: MemberList, time: number): Table {
  return [
    ['项目', '内容'],
    ['课程名称', course.name],
    ['教学班', section(course.name)],
    ['学期', course.term],
    ['授课教师', course.teacher],
    ['学生人数', list.total],
    ['导出时间', stamp(time)],
  ]
}
function ink(value: Value, style: Style): CellObject {
  return typeof value === 'number' ? { value, ...style } : { value, ...style }
}
function grid(table: Table): Row[] {
  return table.map((values, y) => values.map((value) => ink(value, y ? bodyStyle : headerStyle)))
}
export function rosterSheets(
  course: Course,
  list: MemberList,
  time = Date.now(),
): Sheet<FileContent>[] {
  const roster = rosterTable(list)
  const info = infoTable(course, list, time)
  return [
    {
      data: grid(roster),
      sheet: '学生名单',
      columns: [6, 12, 18, 16, 20, 10].map((width) => ({ width })),
      // columns 用宽度模式时库无法推断列数，筛选范围必须显式给出。
      autoFilter: { from: { row: 1, column: 1 }, to: { row: roster.length, column: head.length } },
      stickyRowsCount: 1,
      showGridLines: false,
    },
    {
      data: grid(info),
      sheet: '课程信息',
      columns: [{ width: 16 }, { width: 72 }],
      stickyRowsCount: 1,
      showGridLines: false,
    },
  ]
}
export const rosterFolder = rosterLocation
export function rosterPath(course: Course, time = Date.now()) {
  const label = [day(time), course.name, '成员名单'].filter(Boolean).join(' ')
  return rosterFolder + '/' + segment(course.folder) + '/' + segment(label, 94) + '.xlsx'
}
/** 只负责把文件交给浏览器，任务记录与完成提示由后台统一处理。 */
export async function saveRoster(course: Course, list: MemberList) {
  const file = writeXlsxFile(rosterSheets(course, list), {
    fontFamily: font,
    fontSize: 10,
    // 扩展页 CSP 不允许 blob: Worker，必须走主线程同步生成。
    worker: false,
  })
  const url = URL.createObjectURL(await file.toBlob())
  const filename = rosterPath(course)
  try {
    // 与课件一致：blob: 下载要靠建议名才会落到名单目录。
    await rememberName(url, filename).catch(() => {})
    const id = await chrome.downloads.download({
      url,
      filename,
      saveAs: false,
      conflictAction: 'uniquify',
    })
    return { id, filename }
  } finally {
    // 下载开始后再释放，过早回收会让浏览器读不到内容。
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
