import { openDB, type DBSchema } from 'idb'
import type { ExportTask, RosterTask } from '../shared/model'
interface History extends DBSchema {
  tasks: { key: string; value: ExportTask }
  rosters: { key: string; value: RosterTask }
}
export const database = () =>
  openDB<History>('yuketang-tookit', 2, {
    upgrade(db) {
      // v1 只有 tasks，v2 才加入成员名单，逐表判断以兼容两个版本。
      if (!db.objectStoreNames.contains('tasks')) db.createObjectStore('tasks', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('rosters'))
        db.createObjectStore('rosters', { keyPath: 'id' })
    },
  })
