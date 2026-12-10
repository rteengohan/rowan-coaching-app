---
name: liquid-glass-tokens
description: "Use for visual design: translucent layered surfaces, depth, motion and type tokens, kept legible and accessible."
---

# Glass visual language (Sable's system)

- **Layers:** a background (content or photo) → a glass surface (blur plus a tint) → content. Never put glass on glass more than two levels deep.
- **Tokens:** `surface.glass.tint`, `surface.glass.blur`, `surface.solid` (the fallback), `text.primary`, `text.secondary`, `accent`, `radius.card`, `elevation.*`, `motion.duration.*`.
- **Legibility first:** each glass token pairs with a solid fallback used under `prefers-reduced-transparency`, or when contrast against the worst-case backdrop drops below 4.5:1.
- **Motion:** short and purposeful, with reduced-motion variants.
- Provide both dark and light themes.
- This is an original visual style for this app. Don't copy any company's assets, icons or exact UI.
