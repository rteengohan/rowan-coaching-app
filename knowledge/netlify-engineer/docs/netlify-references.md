# Netlify references

All retrieved **2026-12-10**.

| Fact | Source |
|---|---|
| Sync 60 s · scheduled 30 s · background 15 min · buffered payload 6 MB · background payload 256 KB (not configurable) | https://docs.netlify.com/build/functions/configuration/ |
| Modern function signature `(req: Request, context: Context) => Response`, `export const config = { path }`, platform events like `deploySucceeded` | https://docs.netlify.com/build/functions/overview/ |
| Scheduled functions run only on published deploys and can't be invoked by URL | https://docs.netlify.com/build/functions/scheduled-functions/ |
| Env var scopes (Functions). Mark values secret for secret scanning. | https://docs.netlify.com/build/environment-variables/overview/ · https://docs.netlify.com/build/environment-variables/secrets-controller/ |
| Deploy Previews for PRs at `deploy-preview-<n>--<site>.netlify.app` | https://docs.netlify.com/deploy/deploy-types/deploy-previews/ |
| Build hooks: POST a URL to build a branch | https://docs.netlify.com/build/configure-builds/build-hooks/ |
| API: `POST /api/v1/sites/{site_id}/builds`, deploy endpoints | https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/ |

**Account state (checked 2026-12-10, read-only):** three existing projects belong to other assignments, and none is linked to this repo. Creating this repo's project needs Rowan's go-ahead (open question Q2).
