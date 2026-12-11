# Developer instructions and roadmap (development branch)

Updated 2026-12-11. This file guides every session on the development branch `claude/wizardly-tesla-8l1sbm`. It **supersedes older "publish to main" and release steps** in other docs: work here is development only. Never push to `main`, open PRs, deploy, create accounts, touch live data or credentials, or contact clients unless Rowan explicitly asks in that session. Synthetic examples only; this repo is public.

## Product direction (the owner's intent, kept for every session)
- **No stress, no decision fatigue.** A tired person knows in seconds what to do and what they get.
- **The app supports the coach; it never replaces him.** Human coaching and the client's independence come first.
- **Slow and steady progress over time.** Design for the real week, including missed days: no lost streaks, no shame.
- **Clean, premium, phone-first.** A few purposeful pictures, clear labels, short numbers or simple bars. No dashboard overload, jargon or class language in client screens.
- **Easy to find later.** Everything a client saves is findable by day and by item, with no hunting through texts and calendars.

## Status legend
- **Exists:** in the development branch and tested.
- **Local simulation:** works only in this browser (`localStorage` or IndexedDB), not synced, not encrypted, nothing is sent.
- **Planned:** not built.

## Roadmap, in order

### 1. Meal-to-meeting flow (Exists, local simulation; built 2026-12-11)
Photo or video first, then type (breakfast, lunch, dinner, snack, tracker screenshot), time and thumbnail in the day's list. Multiple snacks. Tracker screenshots are a distinct entry and never add to totals (no double counting); unknown calories stay unknown. Choosing a type and cancelling saves nothing. From a saved meal, a private "What would Rowan do?" question with optional numbers and a later "What I chose", linked to that exact meal and date across reloads. An explicit "Save for my next 1-on-1" puts it on the private call list, with "Back to meal". Nothing is sent; the screen says so.
- Owners: Wren (flow), Jules (voice), Mira (visual), Juno (media), Ines (data shape), Quinn (tests). Dream proposes step-saving improvements; Arden checks consent wording.

### 2. Today with calendar (Exists in part: calendar, workouts, 1-on-1 and group slots, local)
Planned: colour plus label and icon per type (workout, 1-on-1, group); tap a day and start at once; the coach assigns and edits repeating routines for one client during a call (for example Monday upper, Wednesday legs, Friday mixed or timed treadmill); tapping a meeting opens a private Join link (Meet or Zoom, no paid embedded calling); a future weekly group topic; reminders; group kept separate from private check-ins.
- Owners: Wren, Mira, Tess (reminders), Dalia (scope), Juno (meeting links), Ellis (cost).

### 3. Photo-first food and progress (meals exist as local simulation; progress gallery partly exists)
Planned: short narrated video everywhere it helps; tracker screenshots without retyping; optional simple daily calorie and portion math only (no automatic clinical targets); a morning scale photo or scale-app screenshot first with optional lb; a dated progress gallery with an easy start-vs-current comparison. All weight in lb.
- Owners: Juno, Basil (food data), Jules, Mira, Arden (health-claim limits).

### 4. Original workout log (exists in part: per-set lb and reps, set questions, local)
Planned: saved routines, previous performance, sets, rest, effort, failure, supersets, drop sets, notes (crowded gym, substitutions), timed cardio, walks, runs and distance; form photo or clip captured in place at each set with retake, review and save for private discussion; simple movement visuals now, Rowan's own demonstrations later. Any future AI reading of weight or reps is opt-in and confirmed by the client before it is logged.
- Owners: Wren, Mira, Juno, Dalia, Quinn.

### 5. "What would Rowan do?" everywhere (exists for meals and sets, local)
Planned: on any meal, workout, set or day, save the moment, the question and what they ultimately did (for example "1,200 logged of my 1,500, what could I choose with 300 left?"). Timely direct contact is clearly distinct from saving for a call, with no instant-response promise and no AI speaking as Rowan. Both sides see deliberately shared items grouped by client and week; the coach preps 3 to 4 decisions and form clips for the next 1-on-1, replies early or closes the loop with an action and the next workout. Group attendees never see any of it.
- Owners: Jules, Wren, Dalia, Vera (sharing), Arden (scope and wording).

### 6. Next critical milestone: real separate client login (Planned)
A genuine ordinary client account the owner can use daily, alongside coach and developer access. Test with isolated synthetic client and coach accounts and assigned routines; sync one specifically shared question plus one photo across devices, and a reply. Private by default, explicit share and withdraw, secure offline retry, visible status and deletion, retention and backups. Deny anonymous users, other clients, unrelated coaches, admins without a coaching relationship, group members and sibling files; keep the exact-path media policy (`supabase/migrations/20261210000600_coach_media_exact_path.sql`). No real clients until isolation and real-device tests pass. Truthful limits, consent and accessible alternatives. Educational and experience-based only: no diagnoses, prescribed diets, credential claims, or treating online services as exempt. Qualified review before any business launch.
- Owners: Odile (auth, RLS), Vera (isolation tests), Ines (schema), Kai (offline retry), Juno (media), Nell (deploy settings, later), Quinn, Ellis (storage and unit cost), Arden (consent and legal risk; not legal advice).

### 7. Weekly meal prep and flexible planning (Planned)
Planning for travel, celebrations, changed meal routines and observances, without asking for reasons. Reward consistency, returning and planning.
- Owners: Dalia, Jules, Dream.

### Later (Planned, each needs Rowan's approval)
Private opt-in challenges and rewards (a local prototype exists), group calls, coach content, an opt-in community, videos, social sharing and testimonials (each with separate, fresh permission), and payments. Keep cost low and measure coaching value first (Ellis).

## How to work here
- Reuse existing patterns: `src/pilot/Journal.tsx`, `Capture.tsx`, `planner.ts`, `SetQuestion.tsx`. No new dependencies without a reason.
- Every change: typecheck, unit tests, build, focused mobile browser checks with synthetic data, and a peer review from a different specialty (see `CLAUDE.md`).
- Keep private quotes, transcripts, business details, health information, class materials and identities out of this public repo.

## Review record for item 1
- UX and voice: Jules (`fitness-ux-writer`). Privacy: Vera (`security-engineer`). See `tests/RESULTS.md` (2026-12-11) for what each actually found.
