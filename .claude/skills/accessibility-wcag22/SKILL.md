---
name: accessibility-wcag22
description: "Use for any UI work or review: WCAG 2.2 AA requirements, 44 px touch targets, contrast on glass surfaces, and axe checks."
---

# Accessibility (WCAG 2.2 AA)

- **Touch targets:** WCAG 2.2 SC 2.5.8 (AA) requires at least 24×24 CSS px. We design to **44×44 px** (SC 2.5.5 AAA size) for use between sets.
- **Contrast:** 4.5:1 for body text, 3:1 for large text and UI components. Check text on translucent glass against the *worst-case* backdrop.
- Visible focus. Every control has a label. Never use colour alone to carry meaning. Honour `prefers-reduced-motion` and `prefers-reduced-transparency`. Dynamic type must not break the layout.
- Voice notes need a text alternative where feasible (the client's optional note, or a coach summary).
- **Automated checks:** `@axe-core/playwright` with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`, aiming for zero serious or critical violations. Automated checks don't replace manual VoiceOver/TalkBack passes.
- Sources: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html · https://playwright.dev/docs/accessibility-testing (retrieved 2026-12-10)
