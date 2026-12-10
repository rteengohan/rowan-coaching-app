# Netlify Functions, limits and deploys

*Checked 2026-12-10*

## Project status

This repo **has no Netlify project yet**. The account's three existing projects belong to other assignments and must not be reused. Create a new project linked to `rteengohan/rowan-coaching-app` (branch `main`) at the deploy step.

## Limits (not configurable) — [Configuration for functions](https://docs.netlify.com/build/functions/configuration/)

| Setting | Limit |
|---|---|
| Synchronous execution | **60 s** |
| Scheduled execution | **30 s** |
| Background execution | **15 min** |
| Buffered request/response payload | **6 MB** |
| Background request/response payload | **256 KB** |

What this means for us:
- **Media never passes through a function.** Clients upload straight to Supabase Storage with a signed or resumable upload. Functions only mint URLs and record metadata.
- Claude proposal generation for the Agents console runs as a **Background Function** (15 min), which writes its result to the database while the UI polls.
- The reminder dispatcher is a **Scheduled Function** that must finish in 30 s. It processes a bounded batch and hands large batches to a background function.

## Function model ([overview](https://docs.netlify.com/build/functions/overview/))

- A modern function is `export default async (req: Request, context: Context) => Response` plus `export const config = { path, method }`.
- Functions are versioned and immutable per deploy, so Deploy Previews run their own copy.
- Functions can subscribe to platform events, for example `deploySucceeded`. We use it to mark an approved agent change as "live".

## Scheduled Functions ([docs](https://docs.netlify.com/build/functions/scheduled-functions/))

- They run on schedule **only for published deploys**, not Deploy Previews, and **can't be invoked by URL**. Keep the dispatcher logic in a plain module so tests and a manual "run now" admin endpoint can call it.
- We run every 15 minutes and do all local-time math ourselves from stored IANA zones, so the cron's own time zone doesn't matter.

## Secrets ([env vars](https://docs.netlify.com/build/environment-variables/overview/), [Secrets Controller](https://docs.netlify.com/build/environment-variables/secrets-controller/))

- Give secrets the **Functions** scope and mark them **secret**. Netlify then scans the repo and build output for leaks. Only code running on Netlify sees unmasked values.
- Planned secrets (the owner enters them in Netlify settings): `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` (test), `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` (fine-grained, this repo only), `RESEND_API_KEY`, video provider key. Public values (`SUPABASE_URL`, anon/publishable key) can be build-scoped.

## Deploys

- Every PR gets a **Deploy Preview** at `https://deploy-preview-<PR#>--<site>.netlify.app` ([docs](https://docs.netlify.com/deploy/deploy-types/deploy-previews/)).
- **Build hooks** are POST URLs that trigger a build of a chosen branch ([docs](https://docs.netlify.com/build/configure-builds/build-hooks/)). The REST API offers `POST /api/v1/sites/{site_id}/builds` and deploy listing ([API guide](https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/)).
- Production deploys come from `main` through Git, so a merge to `main` *is* the release.
