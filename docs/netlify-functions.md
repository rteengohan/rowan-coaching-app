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
- Functions are versioned and immutable per deploy.
- Functions can subscribe to platform events, for example `deploySucceeded`. We use it to mark an approved agent change as "live".

## Scheduled Functions ([docs](https://docs.netlify.com/build/functions/scheduled-functions/))

- They run on schedule **only for published deploys**, not Deploy Previews, and **can't be invoked by URL**. Keep the dispatcher logic in a plain module so tests and a manual "run now" admin endpoint can call it.
- We run every 15 minutes and do all local-time math ourselves from stored IANA zones, so the cron's own time zone doesn't matter.

## Secrets ([env vars](https://docs.netlify.com/build/environment-variables/overview/), [Secrets Controller](https://docs.netlify.com/build/environment-variables/secrets-controller/))

- Give secrets the **Functions** scope and mark them **secret**. Netlify then scans the repo and build output for leaks. Only code running on Netlify sees unmasked values.
- Planned secrets (the owner enters them in Netlify settings): `STRIPE_SECRET_KEY` (test), `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` (fine-grained, this repo only), `RESEND_API_KEY`, video provider key.
- **Supabase (Step 11, see `docs/login-plan.md`):** only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, in the Builds and Functions scopes, **not** marked secret (the publishable key is public by design). Functions forward the caller's own access token, so RLS applies. **There is no Supabase service-role, secret or admin key in Netlify.** *(Superseded: the earlier privileged Supabase key entry was removed, decision D23.)*

## Deploys (class deployment)

- **Production deploys come from `main`.** In the class flow, an approved Agents-console change is committed to `main`, and that commit triggers the production deploy.
- **Deploy Previews are turned off** for this project (decision D21). The setting is in the Netlify UI: *Project configuration › Developer settings › Continuous deployment › Branches and deploy contexts › Configure*, then disable Deploy Previews and Save ([docs](https://docs.netlify.com/deploy/deploy-types/deploy-previews/), retrieved 2026-12-10). The same page notes that Agent Runner runs also create previews, and we don't use Agent Runners. **Not changed yet:** Nell sets it when the project is created, with Rowan's go-ahead.
- **Build gate:** the build command runs tests before building, so a failing test fails the deploy and the previous production deploy stays live.
- **Rollback:** Netlify instant rollback to the previous production deploy.
- **Build hooks** are POST URLs that trigger a build ([docs](https://docs.netlify.com/build/configure-builds/build-hooks/)). Not needed, because Git pushes to `main` trigger deploys.
