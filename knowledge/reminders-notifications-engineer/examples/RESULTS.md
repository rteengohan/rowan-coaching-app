# Example results — reminders-notifications-engineer

Run on **2026-12-10** with Node v22.23.5 in the project's cloud container. Output is pasted verbatim.

## `cd knowledge/reminders-notifications-engineer/examples && node dispatch-decision.mjs`: PASS (exit 0)

```
Juniper call reminder: send via in-app + email(test inbox)
Juniper call reminder again: skip: duplicate
Oskar check-in: defer: quiet hours (23:00 local in Europe/Lisbon)
Juniper payment (already verified): cancel: action already complete
Chicago hour at 13:30Z on 2027-03-13 / 03-14: 7 / 8
```

## Not run

| File | Why |
|---|---|
| `email-preview.md` | Preview only; no email provider configured and outbound email isn't enabled. |
