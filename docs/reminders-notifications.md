# Scheduled reminders and notifications

*Checked 2026-12-10 · Sources: [Netlify Scheduled Functions](https://docs.netlify.com/build/functions/scheduled-functions/), [Netlify function limits](https://docs.netlify.com/build/functions/configuration/), [Resend test emails](https://resend.com/docs/dashboard/emails/send-test-emails), [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys), [WebKit Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)*

## Reminder kinds

Check-in prompt, upcoming meeting, next action due, payment upcoming, payment late, and a coach digest of who needs a personal follow-up.

## Dispatcher (a Scheduled Function every 15 min, 30 s limit)

1. Select the due reminders in a bounded batch. If there are more, hand off to a Background Function.
2. **Re-check the completion state at send time.** Skip if the check-in is done, the meeting is confirmed or cancelled, the action is done, or the payment is verified. Then the reminder is `cancelled`, not sent.
3. Compute the recipient's **local time** from their IANA zone. Inside **quiet hours** (default 21:00–07:00, user-editable), defer to the end of quiet hours.
4. Respect **channel preferences**: in-app is always on, email is opt-in, and push is opt-in where supported.
5. **Duplicate prevention:** unique key `(recipient, kind, subject_id, due_slot)` in the database, plus a provider idempotency key. Resend dedupes the same key for 24 h.
6. Write the result (sent, skipped and why, failed and retry count) to a log the coach can see.

Scheduled functions don't run on Deploy Previews and can't be called by URL. The dispatcher is a plain module with unit tests, plus a coach-only "run now" endpoint.

## Channels

- **In-app notification center** (built first): a table of notifications with read/unread state and deep links.
- **Email (opt-in):** Resend in test mode first, sending only to `resend.dev` test addresses (for example `delivered@resend.dev`), or preview-only rendering. Real outbound email is off until the owner enables it.
- **Web Push (later):** on iPhone, only for installed Home Screen apps (iOS 16.4+), with permission requested after a user tap. On Android Chrome it works in the browser too.

## Coach follow-up list

Shows clients with a missed check-in for 2 or more days, an overdue payment, unanswered shared items older than 48 h, or a no-show. Each row has a "personal follow-up" action, which is a manual message, never automatic.
