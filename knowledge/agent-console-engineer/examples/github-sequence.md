# Worked example: GitHub call sequence for an approved proposal (NOT RUN: needs a token and approval)

```
GET  /repos/rteengohan/rowan-coaching-app/git/ref/heads/main            → base sha (compare to proposal.baseSha; stale → regenerate)
POST /repos/.../git/blobs        {content, encoding:"utf-8"}            (per file)
POST /repos/.../git/trees        {base_tree: base, tree:[{path,mode:"100644",type:"blob",sha}]}
POST /repos/.../git/commits      {message:"agent: <summary> (proposal <id>)", tree, parents:[base]}
POST /repos/.../git/refs         {ref:"refs/heads/agent/<id>", sha: commit}
POST /repos/.../pulls            {head:"agent/<id>", base:"main", title, body:"diff hash <h> · approved for preview by coach"}
… Rowan checks deploy-preview-<n>--<site>.netlify.app, taps Ship …
PUT  /repos/.../pulls/<n>/merge  {sha: head}                             → Netlify production deploy → deploySucceeded → status "live"
```
Single-file alternative: `PUT /repos/.../contents/{path}` with `sha` of the current blob.
