---
name: offline-first-outbox
description: "Use for PWA offline behavior: IndexedDB outbox, drafts that survive app close, resumable upload retry and iOS storage caveats."
---

# Offline-first outbox

- **Outbox record:** `{id(uuid), kind, payload, blobs[], state: draft|queued|uploading|sent|failed, attempts, lastError}` in IndexedDB.
- **States:** draft → (share) queued → uploading → sent. A failure returns to queued, with a backoff.
- **Retry triggers:** app open, the `online` event, and the user's *Retry* tap. Background Sync is a Chromium-only bonus.
- **iPhone:** an installed Home Screen web app is exempt from WebKit's 7-day storage cap, but a Safari tab is not. Encourage installing.
- Safari and the installed app have **separate storage**.
- Never delete a draft until the server confirms. Show the user the state honestly ("Waiting for signal", "Sent").
