# Worked example: "Next call" glass card on Today (spec, not executable)

- **Layer:** a glass surface (`glass.tint.dark`, `backdrop-filter: blur(20px)`) over the workout photo. Radius `radius.card`.
- **Content:** "Thu 5:00 PM CT · with Coach Rowan" (text.primary), "2 items on the agenda" (text.secondary), and a **Join** button (accent, 44 px tall).
- **Fallbacks:** under `prefers-reduced-transparency`, or when the contrast check fails, use `glass.solidFallback.dark`. Under `prefers-reduced-motion`, use 0 ms transitions.
- **States:** no call scheduled shows "No call booked yet — Rowan will send a time." Offline shows the last known time with "(offline)".
- **Verified by:** `contrast-check.mjs`, plus axe in QA.
