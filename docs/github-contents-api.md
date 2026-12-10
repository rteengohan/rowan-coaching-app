# GitHub Contents API (and friends)

*Checked 2026-12-10 · Source: [REST: repository contents](https://docs.github.com/rest/repos/contents) (API version 2026-03-10)*

## Single file

`PUT /repos/{owner}/{repo}/contents/{path}` with body `{ message, content (base64), branch, sha? }`

- `sha` is **required when updating** an existing file: it's the blob SHA of the file being replaced. Read it first with `GET /repos/{owner}/{repo}/contents/{path}?ref={branch}`.
- A stale `sha` makes the call fail instead of overwriting someone else's change. We treat that as "re-read and re-propose", never as "force".
- Each call makes **one commit for one file**.

## Multi-file changes

An agent proposal usually touches several files, so use the Git Data endpoints for one atomic commit. Create a branch ref from `main`'s SHA (`POST /git/refs`), then build blobs, a tree and a commit, and move the branch ref to the new commit.

Then open a PR (`POST /pulls`). Netlify builds a Deploy Preview for it.

After the owner's final approval: `PUT /pulls/{n}/merge` → `main` → production deploy.

## Credentials

- Use a **fine-grained token scoped to this one repository**, with only Contents and Pull requests read/write. Store it as a Netlify secret (`GITHUB_TOKEN`). A GitHub App is the stronger long-term option.
- Send the headers `Authorization: Bearer …`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version`.
- This repo is **public**: anything committed is published. The Agents console must refuse to commit paths matching `.env*`, keys or anything under a private-data folder.
