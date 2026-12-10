---
name: netlify-functions-limits
description: "Use when writing or reviewing Netlify Functions, scheduled or background functions, env vars or deploy settings: the hard limits and how to design around them."
---

# Netlify Functions limits (retrieved 2026-12-10)

| Kind | Limit |
|---|---|
| Synchronous | 60 s |
| Scheduled | 30 s |
| Background | 15 min |
| Buffered payload | 6 MB |
| Background payload | 256 KB |

None of these limits is configurable. Source: https://docs.netlify.com/build/functions/configuration/

What this means for us:
- Media goes directly to Supabase Storage, never through a function.
- Claude proposals run in a background function.
- Scheduled functions run only on published deploys and can't be invoked by URL.
- Secrets get the Functions scope and are marked secret (secret scanning).
- **Class deployment:** production deploys from `main` only. **Deploy Previews are turned off** (Project configuration › Developer settings › Continuous deployment › Branches and deploy contexts › Configure). The build runs tests before building.
- This repo needs its **own** Netlify project. Never touch the owner's other class projects.
