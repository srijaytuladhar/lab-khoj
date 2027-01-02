# Data

## Database: `data/labkhoj.db`
The schema lives in `scripts/db-init.mjs`.

**applications**: `id`, `university`, `professor_name`, `professor_email`, `date` (ISO `YYYY-MM-DD`), `status`, `department`, `research_area`, `lab_url`, `notes`, `folder` (relative to `data/`), `position` (order within a board column, highest first), `created_at`, `updated_at` (UTC).

**status_history**: `id`, `application_id`, `from_status` (empty on creation), `to_status`, `changed_at` (UTC).

**messages**: `id`, `application_id`, `direction` (`me` = the applicant, `them` = the professor), `body`, `sent_at` (UTC), `created_at`. The user logs them in the app's Conversation tab; read them with `lk messages <id>` before drafting a follow-up.

**jobs**: `id`, `title`, `company`, `location`, `country` (ISO alpha-2), `url` (unique), `source`, `posted_date`, `status`, `sponsorship` (`stated`, `likely`, `weak`, `unknown`), `visa_note` (the evidence), `remote` (`remote`, `hybrid`, `onsite`), `salary`, `level`, `notes`, `applied_date`, `folder`, `match_score` (0-100, Claude's estimate), `created_at`, `updated_at`. Job statuses: `saved`, `applied`, `response_received`, `interview`, `offer`, `rejected`, `on_hold` (temporarily on hold; the app asks for optional remarks, saved to the top of the notes as "On hold <date>: <reason>"), `discarded`. Found with the Apify connector, shown on the Jobs board.

**job_messages**: `id`, `job_id`, `direction` (`me` = the applicant, `them` = the employer or recruiter), `body`, `sent_at` (UTC), `created_at`. The user pastes emails in the job page's Emails tab; read them with `lk job-messages <id>` before drafting a reply.

**todos**: `id`, `title`, `due_date` (ISO `YYYY-MM-DD`), `done` (0/1), `created_at`, `updated_at` (UTC). The user's own list, kept in the app's To-Do page.

**supervisors**: `rank` (1 = best match), `professor_name`, `university`, `country` (ISO alpha-2), `topic`, `url` (the source of the topic), `note` (what still needs checking). A row with no `professor_name` is a university that was searched and had no good match. Shown on the "Cook for me" tab under PhD. These are leads, not applications; use `/new-app` to start one.

**connections**: `person`, `company_role`, `connection_status` (`not_sent`, `sent`, `pending`, `accepted`, `declined`), `date` (the day the request was sent), `country`, `notes`, `linkedin_url`. A database trigger sets `date` to today (local) the first time `connection_status` leaves `not_sent` with no date, so the dashboard can count requests per day. `add-connection` with a status other than `not_sent` does the same.

## Statuses
| Status | Meaning |
|---|---|
| `draft` | Being prepared; nothing sent yet |
| `sent` | Email or application sent; waiting |
| `email_failed` | The email bounced or could not be delivered |
| `response_received` | Professor or university replied; outcome still open |
| `rejected` | Turned down |
| `on_hold` | Temporarily on hold; the app asks for optional remarks, saved to the top of the notes as "On hold <date>: <reason>" |
| `accepted` | Offer made or supervision agreed |
| `discarded` | The user chose not to pursue it |

## CLI (JSON output; errors are `{"error": "..."}` with exit code 1)
```
npm run lk -- list [--status sent]
npm run lk -- show <id>          # record, document list, status history
npm run lk -- add --university "..." --professor "..." [--email] [--date] [--area] [--dept] [--url] [--notes]
npm run lk -- update <id> [--status] [--date] [--email] [--notes] [--university] [--professor] [--area] [--dept] [--url]
npm run lk -- messages <id>      # the conversation log, oldest first (read-only)
npm run lk -- jobs [--status saved]
npm run lk -- add-job --title "..." --company "..." [--location] [--country] [--url] [--source] [--posted] [--status] [--sponsorship] [--visa] [--remote] [--salary] [--level] [--notes]
npm run lk -- update-job <id> [same flags, plus --applied YYYY-MM-DD]
npm run lk -- job-messages <id>  # emails logged on a job, oldest first (read-only)
npm run lk -- delete-job <id>           # the folder moves to data/jobs/_trash/
npm run lk -- import-jobs <file.json>   # array of job rows; rows whose url is already stored are skipped
npm run lk -- supervisors        # possible PhD supervisors (read-only)
npm run lk -- import-supervisors <file.json>   # array of supervisor rows; stored ones are skipped
npm run lk -- delete <id>        # documents move to data/applications/_trash/
```
`add` creates the folder and copies the master `cv.md` and `proposal.md` into it. Passing `--notes ""` clears a field. Run these from the Bash tool; in PowerShell, quote the separator (`npm run lk '--' list`).

## Files
```
data/profile/       profile.md  cv.md  proposal.md  improvement-log.md
data/jobs/<id>-<slug>/   description.md  match.md  cv.md  cover-letter.md  (PDFs and .tex are built when the user clicks Download)
data/applications/<id>-<slug>/
                    professor.md  proposal.md  cv.md  email.md  (first line "Subject: ...")
data/backups/       last 20 copies of the DB, taken before each save from the app
```
To read an application's folder, use the `folder` field from `lk show`. Never guess it.
