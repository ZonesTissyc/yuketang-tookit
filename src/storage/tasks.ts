import { openDB, type DBSchema } from 'idb'
import type { ExportTask } from '../shared/model'
interface History extends DBSchema {
  tasks: { key: string; value: ExportTask }
}
export const database = () =>
  openDB<History>('yuketang-tookit', 1, {
    upgrade(db) {
      db.createObjectStore('tasks', { keyPath: 'id' })
    },
  })
