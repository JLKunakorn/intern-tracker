export const STATUSES = ['interested', 'applied', 'interview', 'offer', 'rejected', 'withdrawn'] as const
export type Status = (typeof STATUSES)[number]

export const STATUS_LABEL: Record<Status, string> = {
  interested: 'สนใจ',
  applied: 'สมัครแล้ว',
  interview: 'สัมภาษณ์',
  offer: 'ได้ข้อเสนอ',
  rejected: 'ไม่ผ่าน',
  withdrawn: 'ถอนตัว',
}

export interface StatusChange {
  from: Status | null
  to: Status
  at: string // ISO date-time
}

export interface Application {
  id: string
  company: string
  position: string
  url: string
  appliedAt: string // YYYY-MM-DD, empty if not applied yet
  status: Status
  notes: string
  updatedAt: string // ISO date-time of the last change
  history: StatusChange[]
  /** Company analysis from the AI, kept so the interview coach can use it. */
  analysis?: string
}
