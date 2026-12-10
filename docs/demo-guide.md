# 90-second demo guide

*Author: Dalia, Step 12 Wave 1 · fictional data only · the demo works signed out, with no camera, no card and no Claude credits.*

**The story:** Juniper Vale (a fictional client) is mid-workout. She shares a quick form clip with Coach Rowan. The coach replies, taps **Flag for weekly call** and adds a follow-up. Juniper sees the reply and follow-up on Today, and the flagged item on the call agenda. Everything stays in this browser on this device, and nobody else receives it.

**Say first (5 s):** "The Client/Coach switch is a demo view, not a sign-in. It never grants a real role."

## The script (target: 90 seconds)

| # | About | Screen and tap (`data-testid`) | What you should see |
|---|---|---|---|
| 1 | 0:00 | **Home** → tap **Try a sample week** (`try-sample-week`) | Today opens as Juniper, with her workout, goals, challenge and next call (time zone named) |
| 2 | 0:10 | **Today**, mid-workout: point at the goblet squat | A workout of 5 exercises. One clear button: **Ask Rowan** |
| 3 | 0:15 | Tap **Ask Rowan** (`ask-rowan`) | The capture sheet opens (tap 1 of 3) |
| 4 | 0:20 | Tap **Use sample clip** (`use-sample-clip`) | A sample clip attaches with no camera permission, and its preview plays (tap 2). It is a bodyweight squat, for demo only, not the goblet squat in the plan |
| 5 | 0:30 | Optional: type a question in the note field (`capture-note`) and say which exercise and set it's about, for example "Goblet squat, set 2: do my knees look steady?" | Skippable. A clip with no question saves fine. Questions are not linked to an exercise automatically |
| 6 | 0:40 | Tap **Send now** (`share-send-now`) (tap 3). The alternative is **Save for our call** (`share-save-for-call`); a draft can also be kept with `save-draft` | Say aloud what the review step says: sharing adds it to the demo Coach view in this browser on this device; it is fictional and nobody else receives it. Before sharing, a draft is private even from the coach |
| 7 | 0:45 | Switch to Coach: **Demo view: Client / Coach** → **Coach** (`view-switch-coach`) | The coach view opens |
| 8 | 0:50 | **Inbox**: open the new item (`inbox-item`) | Only the shared item shows. The clip plays inline |
| 9 | 0:55 | Type a reply (`coach-reply-input`), for example "Great depth. Let's look at it together Thursday." Tap **Send** (`coach-reply-send`) | The reply is saved |
| 10 | 1:05 | Tap **Flag for weekly call** (`flag-for-call`) | The item is marked for the next call agenda. Only this tap puts it there; a reply or the client's **Save for our call** does not |
| 11 | 1:10 | Type a follow-up (`followup-input`), for example "Try the squat to a box next week". Tap **Add** (`followup-add`) | An open follow-up appears |
| 12 | 1:15 | Switch to Client (`view-switch-client`) → **Today** | The reply shows under **Replies from Coach Rowan**, next to the question and clip it answers, and the follow-up and flagged item show under **From Coach Rowan** (`today-coach-action`) |
| 13 | 1:25 | Open **Agenda** | The flagged item is on the next call agenda (`agenda-item`), with no copying |

## Reset

Tap **Reset sample week** (`demo-reset`). It restores the fictional seed week and clears what you added in this browser. Run it before every demo so the handoff starts fresh (no shared items, no open follow-ups).

## Plain-language notes for the presenter

- Scope: general fitness and habit support. The app gives no medical, diagnostic or dietetic advice.
- The sample clip is a stand-in: a bodyweight squat, not the prescribed goblet squat. "Record a clip" asks for the camera only when you tap it, and it is not part of this script.
- Call times show in the viewer's own time zone, with the zone named.
- If something looks stuck, tap **Reset sample week**. Your drafts are only on this device.

## What is real vs preview

Labels follow the project rules. These are the planned labels for Step 12; Quinn's results in `tests/RESULTS.md` are what confirm them, so nothing here is claimed as verified yet.

| Capability | What the audience sees | Status label |
|---|---|---|
| Weekly handoff in the public demo (capture, share, inbox, reply, flag, follow-up, agenda) | Works on this device with fictional data, signed out | **Sandbox/Test** |
| Sample clip | A bundled stand-in. No camera, no upload | **Sandbox/Test** |
| Record a real clip with the camera | Opens the camera only on tap | **Needs device test** |
| Install to the Home Screen and offline use | Works in emulation | **Needs device test** |
| Client/Coach switch | A demo view only, never a role | **Sandbox/Test** |
| Sign-in, real client accounts, coach admin | Planned. Protected pages fail closed | **Needs account** |
| Agents console live run (one approval, then commit to `main`) | A read-only fictional proposal in the demo | **Needs owner approval** |
| Card payments | Stripe test mode only, and no real money | **Needs account** |
| Reminders and email | In-app only. No real messages | **Needs account** |
