import { defineExtensionMessaging } from '@webext-core/messaging'
import type { Course, ExportTask, Source, LocationHint, Presentation, Section } from '../shared/model'
export interface ScanResult {
  files: Presentation[]
  errors: string[]
}
export interface Connection {
  source: Source
  hint: LocationHint
}
export type Change = { source: Source; ids: string[]; archive: boolean }
interface Protocol {
  connect(input: { tabId?: number }): Promise<Connection>
  openPanel(input: { section: Section }): Promise<void>
  quick(input: { title?: string }): Promise<string>
  courses(input: { source: Source; archive: boolean }): Promise<Course[]>
  scan(input: { source: Source; course: Course; lesson?: string }): Promise<ScanResult>
  change(input: Change): Promise<{ id: string; error: string }[]>
  enqueue(input: { source: Source; files: Presentation[]; freshOnly: boolean }): Promise<number>
  tasks(input: { verify: boolean }): Promise<ExportTask[]>
  control(input: {
    action: 'retry' | 'cancel' | 'resume' | 'show' | 'open'
    id: string
    source?: Source
  }): Promise<void>
}
export const { sendMessage, onMessage } = defineExtensionMessaging<Protocol>()
