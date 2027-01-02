export declare const STATUSES: readonly ['draft', 'sent', 'response_received', 'accepted', 'rejected', 'email_failed', 'on_hold', 'discarded']
export declare const CONNECTION_STATUSES: readonly ['not_sent', 'sent', 'pending', 'accepted', 'declined']
export declare const JOB_STATUSES: readonly ['saved', 'applied', 'response_received', 'interview', 'offer', 'rejected', 'on_hold', 'discarded']
export declare const JOB_SPONSORSHIP: readonly ['stated', 'likely', 'weak', 'unknown']
export declare function jobFolder(id: number, company: string, title: string): string
export declare function applicationFolder(id: number, university: string, professor: string): string
