import { CONNECTION_STATUSES, JOB_SPONSORSHIP, JOB_STATUSES, STATUSES } from './shared.mjs'

export { CONNECTION_STATUSES, JOB_SPONSORSHIP, JOB_STATUSES, STATUSES }
export type Status = (typeof STATUSES)[number]

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Draft',
  sent: 'Sent',
  email_failed: 'Email Failed',
  response_received: 'Response Received',
  rejected: 'Rejected',
  accepted: 'Accepted',
  on_hold: 'Temporarily on hold',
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

/** One logged message: "me" is the applicant. */
export interface LoggedMessage {
  id: number
  direction: 'me' | 'them'
  body: string
  sent_at: string
  created_at: string
}

/** A message in the conversation with a professor. */
export interface Message extends LoggedMessage {
  application_id: number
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

export type JobStatus = (typeof JOB_STATUSES)[number]
export type JobSponsorship = (typeof JOB_SPONSORSHIP)[number]

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  saved: 'Saved',
  applied: 'Applied',
  response_received: 'Response Received',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  on_hold: 'Temporarily on hold',
  discarded: 'Discarded',
}

export const JOB_SPONSORSHIP_LABELS: Record<JobSponsorship, string> = {
  stated: 'Visa stated',
  likely: 'Visa likely',
  weak: 'Visa weak signal',
  unknown: 'Visa unknown',
}

export interface Supervisor {
  id: number
  rank: number | null
  /** Null for a university that was searched and had no good match. */
  professor_name: string | null
  university: string
  country: string
  topic: string | null
  url: string | null
  note: string | null
  created_at: string
}

export interface Job {
  id: number
  title: string
  company: string
  location: string | null
  country: string | null
  url: string | null
  source: string | null
  posted_date: string | null
  status: JobStatus
  sponsorship: JobSponsorship
  visa_note: string | null
  remote: 'remote' | 'hybrid' | 'onsite' | null
  salary: string | null
  level: string | null
  notes: string | null
  applied_date: string | null
  folder: string | null
  match_score: number | null
  created_at: string
  updated_at: string
}

export interface Todo {
  id: number
  title: string
  /** YYYY-MM-DD */
  due_date: string | null
  done: 0 | 1
  created_at: string
  updated_at: string
}
