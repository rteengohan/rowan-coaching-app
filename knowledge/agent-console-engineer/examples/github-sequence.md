# Worked example: GitHub call sequence for the class flow (NOT RUN: needs a token and Rowan's live approval)

Run by the server-side approval function **after** the rechecks pass (see `approval-guard.mjs`):

```
GET   /repos/rteengohan/rowan-coaching-app/git/ref/heads/main          → head; must equal proposal.baseSha, or block as stale
GET   /repos/.../contents/{path}?ref=main                              → blob sha per file; must equal proposal.expectedBlobs
POST  /repos/.../git/blobs     {content, encoding:"utf-8"}             (per file)
POST  /repos/.../git/trees     {base_tree: baseSha, tree:[{path, mode:"100644", type:"blob", sha}]}
POST  /repos/.../git/commits   {message:"agents: <summary> (proposal <id>, diff <hash8>)", tree, parents:[baseSha]}
PATCH /repos/.../git/refs/heads/main  {sha: <new commit>, force:false}  → 200 ok · 409/422 = main moved, so block as stale (never retry with force)
```
Netlify then builds `main` (tests run first) and deploys production. The `deploySucceeded` event sets the status to "live".
There is **no** branch, **no** pull request and **no** Deploy Preview in the class flow.
