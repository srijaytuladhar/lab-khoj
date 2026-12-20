---
description: Change an application's status
argument-hint: "<id> <status> [date]"
---
Update status: $ARGUMENTS

Read the arguments as id, status, optional date. Statuses: draft, sent, response_received, rejected, accepted, email_failed, discarded (accept plain wording such as "response received"). Convert the date to YYYY-MM-DD; ask if it is ambiguous.

Run `npm run lk -- update <id> --status <status>`, adding `--date <date>` only if one was given. Report the old and new status in one line.
