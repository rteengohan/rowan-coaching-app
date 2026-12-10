# Just Keep Rowan Fitness calendar pilot

This local revision builds on bf22055. Calendar and journal data stay on the device. No new account, paid provider, analytics, cloud storage, database migration or live deployment is included. Use fictional records for testing.

## Walkthrough

1. Open the standalone HTML in a regular Chrome window. Pick a workout date to go straight into the exercise log. On a day with multiple events, select the specific event. The date picker can select a workout day without opening a session.
2. Enter the weight in pounds and the reps, then check off a set. Use 0 for bodyweight. Time-based exercises take seconds. Finish, reopen or repeat a workout to see earlier results. Use Add event to schedule a workout or a meeting reminder. Meeting times use the current device's local clock.
3. Under an exercise, use Photo, Record or Upload. When prompted for audio and video, check the live preview before starting the recording. Stop & save keeps it in this browser. In the sample, Try sample media works without a camera. Clips recorded here stop after two minutes. A file may be up to 50 MB for video or 15 MB for a photo.
4. In Meals, enter a daily target if desired. Use the serving calculator, type a calorie value or leave it unknown. Missing values prevent a misleading remaining total. Add a photo or explain a meal on video. The calculator uses entered numbers and does not estimate calories from a photo.
5. In Progress, add a progress photo and a separate scale photo. Choose two dated photo entries to compare. "Ask Rowan" keeps a local list for the next meeting. Only explicitly shared sample questions reach the fictional coach agenda. Photos and clips stay on the device.
6. Choose Sample, then Open my practice calendar for a separate blank training calendar. Resetting practice and resetting the sample calendar are separate operations. Resetting the older sample week does not clear these calendars.

## Accounts

The offline HTML has no login or network access. Practice is for testing on a single trusted device. It is not an account. Browser data is not encrypted by this app, backed up, or synced between devices. Keep original media elsewhere. Clearing browser data will lose these records.

In a configured web build, email and Google sign-in both return to /app. My training starts empty and uses the authenticated user ID to separate browser records. My training > Developer access and Agents console appear only for a verified super admin. /app/access and /agents require that role. No account is upgraded by the sample role selector. For true end-to-end client testing, use a separate standard account with no admin or coach flags in a separate browser profile. Verify a direct visit to both developer addresses is denied. Do not grant the test account a second role.

Before involving real clients, provide secure account-backed persistence and private media access, verify authorization across accounts, agree retention and deletion, and test real iPhone and Android recording, device rotation, playback, interrupted uploads and browser permissions. Browser namespaces alone do not protect records from other people using the same browser profile. The coach routine assignment and question handoff in the sample are local simulations.

## Calls and images

No new video service is connected. For a three-client test, use [Daily Prebuilt](https://docs.daily.co/guides/products/prebuilt) with a private room per meeting, server-issued room-specific participant tokens and short expiration, an invitation check, no recording and an app-side usage ceiling. Check [current pricing](https://www.daily.co/pricing/video-sdk/) before enabling a provider. Three weekly 30-minute one-on-ones plus a weekly 30-minute group of four use 1,200 participant-minutes per four weeks. File storage is separate.

The three illustrative photos are bundled under the [Unsplash License](https://unsplash.com/license). They depict general fitness and food, not the coach or client results. [Barbell](https://images.unsplash.com/photo-1517836357463-d25dfeac3438), [meal](https://images.unsplash.com/photo-1512621776951-a57141f2eefd), and [gym](https://images.unsplash.com/photo-1534438327276-14e5300c3a48).

## Developer handoff

The source archive includes the hidden .claude directory and the Dream specialist. The accompanying binary patch contains the same changes against bf22055. Use one or the other. On a clean branch at that revision, check with `git apply --check "Calendar pilot.patch"` before applying. Run `npm ci`, `npm run typecheck`, `npm run test` and `npm run build`. Do not overwrite newer work. The public project has no private prompts, Supabase credentials or client records in this change set. Existing check-in questions are unchanged.
