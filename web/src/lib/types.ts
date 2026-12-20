import { STATUSES } from './shared.mjs'

export { STATUSES }
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Draft',
  sent: 'Sent',
  email_failed: 'Email Failed',
  response_received: 'Response Received',
  rejected: 'Rejected',
  accepted: 'Accepted',
  discarded: 'Discarded',
}

export interface Application {
  id: number
  university: string
  professor_name: string
  professor_email: string | null
  date: string | null
  status: Status
  department: string | null
  research_area: string | null
  lab_url: string | null
  notes: string | null
  folder: string
  position: number
  created_at: string
  updated_at: string
}

export interface StatusChange {
  id: number
  application_id: number
  from_status: Status | null
  to_status: Status
  changed_at: string
}

export interface NewApplication {
  university: string
  professor_name: string
  professor_email?: string
  date?: string
  department?: string
  research_area?: string
  lab_url?: string
  notes?: string
}

export interface TextFile {
  text: string
  version: string
}
