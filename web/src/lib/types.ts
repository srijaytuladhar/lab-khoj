import { CONNECTION_STATUSES, STATUSES } from './shared.mjs'

export { CONNECTION_STATUSES, STATUSES }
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

/** One message in the conversation with a professor: "me" is the applicant. */
export interface Message {
  id: number
  application_id: number
  direction: 'me' | 'them'
  body: string
  sent_at: string
  created_at: string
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

export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number]

export const CONNECTION_STATUS_LABELS: Record<ConnectionStatus, string> = {
  not_sent: 'Not sent',
  sent: 'Sent',
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
}

export interface NewConnection {
  person: string
  company_role?: string
  country?: string
  connection_status?: ConnectionStatus
  date?: string
  linkedin_url?: string
  notes?: string
  message_sent?: boolean
  response_received?: boolean
}

export interface Connection {
  id: number
  sn: number | null
  person: string
  company_role: string | null
  date: string | null
  message_sent: 0 | 1
  connection_status: ConnectionStatus
  country: string | null
  response_received: 0 | 1
  notes: string | null
  linkedin_url: string | null
  created_at: string
  updated_at: string
}
