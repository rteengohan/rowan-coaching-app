# Implementation brief: coaching workflows (working-branch prototype, 2026-12-10)

Status: **Sandbox/Test** prototype on `claude/wizardly-tesla-8l1sbm`, not live. Everything runs in the fictional on-device sample week (three fictional pilot clients: Juniper Vale, Marlo Quinn, Sasha Okafor). Signed-in accounts keep no client data (unchanged). No paid service, provider, charge or AI is used. Cost and return: Ellis (`tests/RESULTS.md`, Ellis section).

Owners follow `CLAUDE.md`. Mira (visual) and Jules (voice) guide every screen; Quinn closes with tests.

## 1. Coach routines, per-set actuals and set-linked questions
- **Owners:** Dalia (routine scope), Wren (flow), Ines (data model), Jules (copy). Reviewer: Vera for isolation.
- In Coach view, open Routines (`/demo/routines`) to create exercises, sets, reps, weight in pounds or bodyweight, cues, explanations and a sample demonstration. Assign the routine to one client. Today shows that client's plan and records actual reps and weight separately. Clients can edit, undo, review history or attach a question to the set. Earlier metric loads and weigh-ins display in pounds to the nearest tenth. Stored originals stay unchanged until edited.
- **Acceptance:** a routine assigned to another client never shows on Juniper's Today; actual values never overwrite the prescription; Undo removes only that set; the coach inbox shows "About: <exercise>, set N".
- **Blockers for real use:** an approved private backend (Supabase tables under RLS), Needs account.

## 2. Set capture with private auto-save
- **Owners:** Juno (capture), Kai (offline), Odile and Vera (future backend). Reviewer: Kai.
- **Built:** from a set, the client deliberately chooses camera (the OS opens it only on that tap), an existing clip, or the sample. A recorded or chosen clip is **saved privately on this device as soon as it is attached**, before review; the client then shares it explicitly, keeps it as a private draft, or discards it (deletes the draft and its media). Nothing is sent or recorded silently.
- **Future private backend (design only, Needs owner approval):** upload immediately to a private bucket path `{owner uid}/{item uuid}/clip` with the user's own token (D23), resumable with the offline outbox retrying by item UUID; RLS lets only the owner read drafts, and only the assigned coach reads shared items (D25). No sibling-path or cross-client reads.
- **AI:** none. Any future rep or load suggestion must be opt-in, show the evidence, and be confirmed and editable by the client before it is logged. Unseen weight is never inferred or logged silently.

## 3. "What Would Rowan Do?" (Food)
- **Owners:** Basil (food data), Jules (copy), Dalia (scope). Reviewer: Quinn.
- **Built:** on Food, the client types a description and can attach a food photo or screenshot, optionally adds context (a self-entered calorie target, today's logged intake and the remaining amount; entries with unknown calories are counted and shown as unknown, never as zero), previews exactly what will be shared, and then sends it, saves it for the call, or keeps a private draft. It goes to the existing coach inbox; Coach Rowan answers personally; if flagged, it carries its original context into the call agenda.
- **Never:** AI answers, invented nutrition estimates or diet advice.

## 4. Consistency challenge (opt-in)
- **Owners:** Dalia (rules), Tess (days and time zone), Mira and Jules (UI). Ellis advised on the reward (non-cash). Reviewer: Wren.
- **Built:** the client opts in, optionally with an alias and an optional leaderboard. Transparent scoring: 1 point per completed day in the client's own time zone, only for today or earlier (future days are refused). A non-cash reward is earned once at 5 points. The leaderboard shows aliases and points only, never private metrics or media. No pay-to-enter, cash or automatic discounts. Personal check-offs stay separate from the group view.
- **During the week:** questions go through Ask Rowan and Food, replies show on Today, and flagged items reach the call agenda.

## 5. Video calls, payments and packages (safe boundary)
- **Owners:** Juno (video boundary), Hollis (packages, payments), Ellis (cost), Vera (access). Reviewer: Ines.
- **Built:** Sessions (`/demo/sessions`): a private 1:1 or invitation-only group call is requested through a provider interface. No provider is connected, so the app says so plainly and starts nothing; a fake provider in unit tests proves invitation-only rooms and that an unconfigured provider never pretends to connect. Package tracking (sessions included, used, remaining) works without any charge; the coach records a used session. Card payments stay test-mode only and off.
- **Needs:** a video provider account and approval (Ellis: about 1,200 participant-minutes per month for the pilot, inside the supplied included amount but with no automatic cap), real devices.

## Later (not built)
- Social publishing and Rowan's fitness, nutrition and tips feed: propose an opt-in "copy a caption and share it yourself" approach first (no account connection, no auto-posting). Needs Rowan's approval.
