---
name: local-time-and-reminders
description: "Use for scheduling, call times, reminders, quiet hours and time-zone conflicts: store UTC plus IANA zones and compute local times explicitly."
---

# Local time and reminders

- Store instants in **UTC**, plus an **IANA zone** per user and per meeting (for example `America/New_York`). Display times with the zone named.
- Use `Intl.DateTimeFormat(..., { timeZone })` for display and local-hour checks. Test across DST changes.
- **Quiet hours:** default 21:00–07:00 local, user-editable. Inside them, defer to the end of quiet hours rather than dropping.
- **Stop-on-complete:** re-check the completion state at send time (check-in done, payment verified, meeting confirmed).
- **Dedupe:** unique `(recipient, kind, subject_id, due_slot)`.
- **Conflicts:** flag a meeting that falls outside either participant's 07:00–21:00 local window, or that overlaps another meeting.
- Netlify Scheduled Functions have a 30 s limit, run only on published deploys, and can't be invoked by URL. Keep the logic in a plain module.
