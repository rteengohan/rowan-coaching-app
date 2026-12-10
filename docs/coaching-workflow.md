# Coaching workflow and acceptance criteria

*Checked 2026-12-10 · Source: the owner's brief (private), paraphrased in [product-spec.md](product-spec.md)*

## Item lifecycle ("Ask Rowan" item)

```
draft (client-only) ──share──▶ sent ──coach opens──▶ in_review
   │                    │                          │
   └─ delete            └─ "save for call" ─▶ queued_for_call
                                                   │
       answered ◀── coach replies early ───────────┤
       needs_client ◀── coach asks follow-up ──────┤
       flagged_for_call ◀── coach flags ───────────┘
                     │
   next call agenda (auto: every shared item not resolved)
                     │
       discussed ──▶ resolved (both sides see it) / action_created
```

- An item has a **client-generated UUID** from the moment of capture. Retries reuse the ID, so uploads and sends never duplicate.
- Visibility is either `private` (draft) or `shared`. Only shared items ever reach the coach or the agenda.
- **Agenda rule:** the next call agenda = every shared item whose status is not `resolved`, plus every action from the previous call that is not done.

## Acceptance criteria — handoff MVP (Given / When / Then)

1. **Capture fast.** Given Today is open, when the client taps *Ask Rowan*, then a capture sheet opens in one tap, and a text or media item can be saved in **≤ 3 taps and under 10 seconds**.
2. **Question optional.** An item with media but no text saves successfully.
3. **Draft safety.** Given a draft with media, when the app is closed or goes offline, then the draft survives and can be previewed, retaken, removed or sent later.
4. **No duplicates.** Given an upload is interrupted, when it is retried (even several times), then exactly one item and one media object exist on the server.
5. **Send choice.** The client must pick *Send now* or *Save for our call*. Both make the item `shared`. *Save for our call* does not ping the coach immediately.
6. **Private stays private.** A `private` draft is never visible in the coach inbox, the agenda or a notification.
7. **Coach inbox.** New shared items appear grouped by client, newest first, with media playable inline.
8. **Coach actions.** The coach can answer, ask a follow-up, flag for call or mark resolved. Each action updates the client view.
9. **Agenda roll-up.** Given unresolved shared items exist, when the next call is opened, then they all appear on its agenda without manual copying.
10. **Recap.** After a call, the coach records attendance (attended / no-show / rescheduled), a short recap and actions. Unfinished actions appear on next week's agenda.
11. **Both sides see state.** The client sees *answered*, *discussed* and *resolved* labels that match the coach view.
12. **Group isolation.** A group member never sees another member's items, logs, weigh-ins, media or billing.
13. **Local time.** Call times show in each viewer's own time zone, with the zone named.
14. **Demo.** In demo mode, all of the above works with fictional data, with no sign-in or camera. *Reset demo* restores the seed state.
