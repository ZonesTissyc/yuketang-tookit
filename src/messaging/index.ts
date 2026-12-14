import { defineExtensionMessaging } from '@webext-core/messaging'
import type {
  Course,
  ExportTask,
  Source,
  LocationHint,
  Presentation,
  Section,
  MemberList,
  RosterTask,
} from '../shared/model'
export interface ScanResult {
  files: Presentation[]
  errors: string[]
}
export interface Connection {
  source: Source
  hint: LocationHint
}
export type Change = { source: Source; ids: string[]; archive: boolean }
export type Notice = { text: string; tone: 'info' | 'success' | 'warning' | 'error'; detail?: string }
export type Display =
  | { section: Section; resume?: boolean; ongoing?: boolean }
  | { notice: Notice }
  | { progress: string }
  | { close: true; auto?: boolean }
  | { pin: boolean }
interface Protocol {
  display(input: Display): Promise<void>
  drawer(input: Display): Promise<void>
  workspaceNotice(input: { tabId: number; notice: Notice }): Promise<void>
  ownTab(input: Record<string, never>): Promise<number>
  connect(input: { tabId?: number }): Promise<Connection>
  openPanel(input: { section: Section; ongoing?: boolean }): Promise<void>
  quick(input: Record<string, never>): Promise<string>
  courses(input: { source: Source; archive: boolean }): Promise<Course[]>
  members(input: { source: Source; course: Course }): Promise<MemberList>
  scan(input: { source: Source; course: Course; lesson?: string }): Promise<ScanResult>
  change(input: Change): Promise<{ id: string; error: string }[]>
  enqueue(input: { source: Source; files: Presentation[]; freshOnly: boolean }): Promise<number>
  tasks(input: { verify: boolean }): Promise<ExportTask[]>
  rosters(input: { verify: boolean }): Promise<RosterTask[]>
  rosterSave(input: {
    source: Source
    course: Course
    count: number
    filename: string
    downloadId: number
  }): Promise<RosterTask>
  rosterControl(input: { action: 'show'; id: string }): Promise<void>
  control(input: {
    action: 'retry' | 'cancel' | 'resume' | 'show'
    ids: string[]
    source?: Source
  }): Promise<void>
}
export const { sendMessage, onMessage } = defineExtensionMessaging<Protocol>()
