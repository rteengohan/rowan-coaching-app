# GitHub Contents API (and friends)

*Checked 2026-12-10 · Sources: [REST: repository contents](https://docs.github.com/rest/repos/contents), [REST: Git references](https://docs.github.com/en/rest/git/refs) (API version 2026-03-10)*

## Single file

`PUT /repos/{owner}/{repo}/contents/{path}` with body `{ message, content (base64), branch, sha? }`

- `sha` is **required when updating** an existing file: it's the blob SHA of the file being replaced. Read it first with `GET /repos/{owner}/{repo}/contents/{path}?ref={branch}`.
- A stale `sha` makes the call fail instead of overwriting someone else's change. We treat that as "re-read and re-propose", never as "force".
- Each call makes **one commit for one file**.

## Multi-file changes: the class flow commits straight to `main`

An approved proposal usually touches several files, so use the Git Data endpoints for **one atomic commit on `main`**:
1. `GET /git/ref/heads/main`, and check it still equals the proposal's `baseSha`.
2. `POST /git/blobs` → `POST /git/trees` (with `base_tree`) → `POST /git/commits` (with `parents: [baseSha]`).
3. `PATCH /repos/{owner}/{repo}/git/refs/heads/main` with `{ "sha": <new commit>, "force": false }`.
   - `force: false` (the default) "make[s] sure the update is a fast-forward update": if `main` moved, GitHub answers **409/422** instead of overwriting. Treat that as "stale: regenerate".

**No pull request and no preview branch** in the class flow (see `docs/agents-console-approval.md`). The approved commit on `main` is the release, and Netlify deploys production from it.

## Credentials

- Use a **fine-grained token scoped to this one repository**, with only **Contents: write** (the refs, commits and contents endpoints need it). No pull-request permission is needed for the class flow. Never grant Workflows: the console refuses `.github/` paths. Store it as a Netlify secret (`GITHUB_TOKEN`). A GitHub App is the stronger long-term option.
- Send the headers `Authorization: Bearer …`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version`.
- This repo is **public**: anything committed is published. The Agents console must refuse to commit paths matching `.env*`, keys or anything under a private-data folder.
