# Worked example: reminder email preview (fictional, not sent)

**To:** delivered@resend.dev (test inbox, standing in for juniper@example.com)
**Subject:** Tomorrow: your call with Coach Rowan, Thu 5:00 PM CT
**Body:**
> Hi Juniper, quick heads-up for tomorrow's call (Thu 5:00 PM Central).
> On the agenda: your squat clip and "rest time between sets".
> [Confirm] · [Ask to reschedule] · You can turn off email reminders in Settings.

**Idempotency key:** `call_24h:mtg-1:2026-12-16T23:00Z`. Nothing is sent to a real address until Rowan enables outbound email.
