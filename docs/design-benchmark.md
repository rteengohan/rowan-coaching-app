# Design benchmark and visual overhaul (Mira, 2026-12-10)

Owner: Mira (`fitness-product-designer`). Peer review: Sable (tokens) and Wren (navigation, tap paths). Copy pass: Jules.

The benchmark observations below are **supplied**: the project assistant took them from official public help and product pages (`knowledge/fitness-product-designer/docs/benchmark-sources.md`, dated 2026-12-10). **The agents did not browse any of these pages** for this work. Re-check a link before quoting it. The "Intended decision" column states what we meant to do. The "Implemented" column states only what is in the code on this branch now. Where the two differ, the difference is written out.

Two limits on what is implemented, stated up front:

- **Coach replies are not linked to an exercise.** A captured item (`CaptureItem`) has no exercise id. Coach Rowan's replies show on Today in their own section, "Replies from Coach Rowan", each beside the question and clip it answers. The client is asked to name the exercise and set in their note.
- **The sample clip is a bodyweight squat**, for demo only. It is not the weighted goblet squat in the plan. Captions on Home, in the capture sheet and in the review say so.

## Lessons (supplied), intended decisions and what is implemented

| Product | Link | Observation (supplied) | Intended decision | Implemented now |
|---|---|---|---|---|
| Everfit | https://help.everfit.io/en/articles/5635436-walkthrough-today-screen | Today's work gets priority | Today opens on the workout, not on status | Today opens on a charcoal "current exercise" panel. The progress rings became thin meters above it. |
| Hevy | https://www.hevyapp.com/hevy-tutorial/ | Weight, reps and sets are grouped | Show load, reps and sets as one readable unit | A large "3 × 8-10" with "12 kg · RPE 6" beside it, and one tile per set. Logged sets are filled. |
| Ladder | https://www.joinladder.com/help-center/what-is-ladder | Coaching cues are paired with demonstrations | One coach cue per exercise, paired with a clip | One short "Coach cue" per exercise. On Home it sits in the sample-session preview with the sample clip. That clip is a bodyweight squat, so it does not demonstrate the prescribed goblet squat. |
| TrueCoach | https://help.truecoach.co/en/articles/2580531-client-uploading-a-video-to-a-workout | Clients attach video to an exercise result | A form clip belongs to the exercise it shows | **Not implemented as a link.** Ask Rowan sits inside the current-exercise panel, but an item has no exercise id. The hint asks the client to name the exercise and set in their note. |
| Everfit | https://help.everfit.io/en/articles/4346734-comments-for-completed-workouts | Feedback is connected by exercise | A coach reply shows next to the exercise it answers | **Not implemented as a link.** Replies appear in their own Today section, "Replies from Coach Rowan", each with the question and clip it answers. |
| Trainerize | https://help.trainerize.com/hc/en-us/articles/208688846-How-to-Send-and-View-Individual-Messages | Conversations and media stay together | The same clip appears in capture, inbox and agenda | The same clip frame appears in the capture review, drafts, the Coach inbox and the reply on Today. The agenda shows it only for items the coach flagged for the weekly call. |
| TrainHeroic | https://support.trainheroic.com/hc/en-us/articles/18156561022349-As-an-athlete-how-do-I-post-a-video-to-Session-Comments | Who sees a posted video is an important choice | Say who will see the clip at the moment of sharing | The capture review's three choices are unchanged. A caption under the clip says sharing adds it to the demo Coach view in this browser on this device, that it is fictional, and that nobody else receives it. |

## Before → after (real screens)

1. **Home focal visual.** *Before:* a heading, a lede, a green button, then three white benefit cards and a status card, with no picture of the product. *After:* one charcoal sample-session panel. It holds goblet squat, "3 × 8-10, 12 kg · RPE 6", the bundled sample clip with its poster (a bodyweight squat, captioned as demo only), a three-row set card and the coach cue. Everything comes from the seed workout and `/media/` (no stock art, no invented numbers). There is still exactly one primary button, "Try a sample week".
2. **Home benefits and status.** *Before:* three shadowed cards, then the status labels in a glass card. *After:* three numbered lines under heavy rules, with no card wall. The status labels sit at the bottom in a quiet, flat frame, with a text link to How it works.
3. **Today hierarchy.** *Before:* greeting, two large progress rings, a sticky Ask Rowan block, a flat list of five exercises, then a separate "From Coach Rowan" card. *After:* a date eyebrow and greeting, two thin meters, and then the current exercise as the hero: name, sets × reps, cue, set tiles and set logger, with Ask Rowan in the same panel. Coach Rowan's replies follow in their own section, then the next call, then next steps from Coach Rowan, then the rest of the session.
4. **Set logger.** *Before:* a pill with Undo, the count and Log set, which wrapped into a lopsided bubble on narrow phones. *After:* a three-column row (Undo, count, Log set) at every width, at least 44 px tall. Ask Rowan stays the only filled primary button on Today's panel.
5. **The same clip everywhere.** *Before:* a bare video element in the review and the inbox, and no clip in the agenda. *After:* one `.clip` frame (16:9, poster, caption) in the capture review, inbox, drafts and the reply on Today, and in the agenda (once per item) for items the coach flagged.
6. **Navigation and states.** *Before:* a glass header. Ten demo-section links wrapped onto about four rows on a 320 px phone. Empty, success and error states each looked different. *After:* a charcoal header with an ember brand mark and an accent bar under the active link. The section links are chips in one row that scrolls sideways on phones and wraps from 768 px; the active chip is inverted. Every state follows one rule: empty is a dashed frame, success has a green bar and a tick, failure has a red bar and a "!" badge.

## Identity (built on Sable's tokens)

Chalk background (`#f3f1ec`), charcoal ink panels (`--c-ink`), and one ember accent (`--c-primary`, plus `--c-accent-on-ink` on charcoal). Display type is heavy, and numbers use tabular figures. Every existing custom property name is kept. New tokens are `--c-success`, `--c-ink`, `--c-ink-2`, `--c-ink-line`, `--c-on-ink`, `--c-on-ink-muted`, `--c-accent-on-ink`, `--c-focus-on-ink`, `--fw-black`, `--fs-3xl`, `--fs-stat`, `--ls-tight`, `--ls-caps` and `--font-numeric`. Their contrast pairs are checked in `tests/unit/contrast.test.ts`. Page styles live in `src/styles/overhaul.css`, loaded after `app.css`.

## Not copied

No competitor wording, screenshots, logos, icons, colours, layouts or assets were used. The only media is this repository's own fictional sample clip and poster (`public/media/`). The lessons above are behaviours stated in one line, and each design decision is our own.
