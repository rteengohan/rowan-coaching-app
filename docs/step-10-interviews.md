# Step 10 agent interviews: preserved evidence (2026-12-10)

*These are the four interview replies from the Step 10 session, copied verbatim as Rowan supplied them in the Step 11 request. They contain fictional data only and no secrets. **Don't edit the reply text.** Where Step 11 superseded a point, it's recorded below the replies and in `docs/decisions.md` (D23–D28), not by changing the evidence. No screenshots or session links are kept here, by design. Rowan's own notes that came with the replies are kept as blockquotes after each reply, marked as annotations.*

---

## 1. software-architect (Ines)

I'm Ines. There are two paths, and they never cross.

**Client-data path** (no GitHub, no Claude):
1. Phone PWA: the capture gets a UUID and goes into the IndexedDB outbox, which retries when the app opens, when the phone comes back online, or when the client taps Retry.
2. The clip uploads straight to private Supabase Storage (TUS, `media/{client}/{uuid}/`). The row is saved under RLS, and a retry updates it instead of duplicating it.
3. Coach inbox: you see shared items and play clips through signed URLs.
4. Unresolved items roll into the next agenda (a plain module, no AI). Call actions come back to the client as follow-ups.
- Food: Open Food Facts v3 through a caching Netlify Function.

**Code path:** Agents console → Claude proposes a diff (background function) → you approve once → the server rechecks → commit to `main` → Netlify production deploy (Deploy Previews off).

**Folders:** `src/` · `public/` (manifest, service worker) · `netlify/functions/` · `supabase/migrations/` · `tests/` · `docs/`

**Risks:**
- iPhone Safari can evict stored data → prompt clients to install the app; never delete a draft until the server confirms it.
- Duplicate items → UUID updates instead of new rows, plus tests that run each retry twice.
- A bad console commit → path allowlist, the build runs tests first, and rollback.

**Status:** Needs account (no code yet).

**Your decision:** may Claude summarise shared items for the agenda? (a) No AI on client data, or (b) Claude drafts and you edit, which needs client consent and adds API cost.

Files read: knowledge/software-architect/README.md, knowledge/software-architect/docs/platform-constraints.md (2026-12-10), knowledge/software-architect/examples/RESULTS.md, knowledge/software-architect/examples/items-schema.sql, docs/product-spec.md, docs/decisions.md, docs/open-questions.md, docs/agents-console-approval.md, CLAUDE.md

---

## 2. open-food-facts-integrator (Basil)

Hi, Basil here. My live call did not go through, so this answer is built on a stored example.

**My live request (now):** `GET https://world.openfoodfacts.org/api/v3/product/3017620422003.json?fields=code,product_name,brands,quantity,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,no_nutrition_data,nutriments`
UA: `RowanCoachingClassDemo/0.1 (contact: example@example.com)`
Result: blocked by the session egress proxy at 2026-12-10T06:29:58Z: `curl: (56) CONNECT tunnel failed, response 403`, `world.openfoodfacts.org:443 connect_rejected, HTTP 403`. No HTTP status and no fields. I did not retry or route around it. Live verification needs that host allowed for this session.

**Stored example (knowledge folder, `examples/fixtures/3017620422003-v3.6.json`, dated 2026-12-10, captured by an earlier Basil session, not me now):** Nutella. `energy-kcal` manufacturer value 539 per 100 g (`value_computed` 533.3, ignored). `energy-kj` 2252. Manufacturer serving 15 g = 80 kcal.

**75 g:** 539 × 75 / 100 = **404.25 kcal**.

**Others' test:** Rowan's independent check reports 539 kcal/100 g. Not re-run here.

- **Missing kcal:** use kJ ÷ 4.184 (2252 / 4.184 = 538.2), else "unknown". Never 0.
- **Units:** servings need `serving_quantity`, often absent (3017624010701 has none), so ask for grams. ml ≈ g only if the client confirms.
- **Repeated scans:** cache the product, and give each log entry a client UUID so a retry creates one entry.
- **Home-cooked:** no barcode, so manual or recipe entry. Never OFF.
- **Attribution:** "Data: Open Food Facts (ODbL)" with a product link.

**Status:** Sandbox/Test (stored fixture, and the local scripts `normalize-v3.mjs` and `serving-math.mjs` re-run offline, matching RESULTS.md). Live: not verified from this session.

Changed: none (read-only). Decision for Rowan: allow `world.openfoodfacts.org` for a live check, and confirm the public contact for the User-Agent (Q3).

> **Rowan's annotation (not part of the reply):** Note for Step 11: Rowan's brief now overrides two of Basil's points — "ml ≈ g only if the client confirms" is replaced by "no ml→g without supported product-specific mass, density or portion conversion", and the kJ÷4.184 fallback is flagged for owner review, not adopted. Record the independent HTTP 200 / 539 kcal check as a separate source.

---

## 3. security-engineer (Vera)

**Vera (security engineer): who sees what, and how it stays that way**

**Who sees what**
- **Private form video:** only the client who uploaded it and you, as coach. It plays through a short-lived signed URL. Other group members, demo users and agents never see it.
- **One client's payment status:** only that client and you. It changes only through a verified Stripe webhook or your Zelle check.
- **Agents page:** only you, the single super admin. Everyone else gets "not authorized".

**Five safeguards, ranked**
1. Every table and the private bucket enforce access rules in the database. The coach role is set on the server and never comes from the demo switch.
2. Group privacy: being in a group shows the schedule and announcements only. A test proves member X can't read member Y's items.
3. Your approval to commit: the server rechecks your role, the diff fingerprint, allowed paths, file versions, rate limits and a one-commit-only key. It never overwrites newer work. Failing tests stop the production deploy.
4. API spending: Claude is called only from the server, with hourly and daily caps and a limit on each reply's length.
5. Secrets live only in server functions. A scan runs before every commit, and no secrets go to the agent.

**Environment variables (Netlify)**
- Build scope, safe for the browser: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Functions scope, server only, marked secret: `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` (test key), `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` (this repo only, Contents: write)

**Your setup actions:** create the Netlify project and turn Deploy Previews off; create the GitHub token and enter every secret yourself; set your own super-admin role.

**Your decisions:** the Anthropic spend limit and the rate caps.

**Status:** Needs account

Hand-off risks: no project doc sets an Anthropic spending limit or rate-cap numbers; `docs/netlify-functions.md` lists `SUPABASE_URL` but `knowledge/netlify-engineer/examples/env-plan.md` uses `VITE_SUPABASE_URL`; the video provider key has no variable name pending provider choice (Q4). Decisions for Rowan: Anthropic spend limit, approval/proposal rate caps, video provider (Q4).

> **Rowan's annotation (not part of the reply):** Note for Step 11: "private form video: only the client and you" must be tightened to the settled rule — the coach sees it only if the client deliberately shared it. `SUPABASE_SERVICE_ROLE_KEY` and the `VITE_SUPABASE_*`/`ANON_KEY` names are superseded by `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` + user access token.

---

## 4. pwa-mobile-engineer (Kai)

**Kai here. Status: Needs device test.** Nothing below has been run on a real iPhone or Pixel.

**Install**
- iPhone: open the site in Safari, tap Share, then Add to Home Screen. If it's missing, use Edit Actions.
- Android: Chrome shows an install prompt, or we offer our own button through `beforeinstallprompt`.

**Manifest**
- `id`, `name`, `start_url`, `display: standalone`, `description` and `screenshots`.
- Icons at 192, 512 and maskable 512.
- The example manifest passes `check-manifest.mjs` (2026-12-10).

**Service worker**
- It caches the app shell only, and it has a `fetch` handler.
- It never caches private media, API responses or auth. That's my design rule, not a sourced fact.

**Capture**
- Clips and voice memos are saved to an IndexedDB outbox as a draft with a client UUID.
- Retries upsert by that UUID, and uploads resume. `outbox-sim.mjs` sent 1 item after 3 calls, including a lost response.
- Retries run on app open, the `online` event and a Retry tap. iOS Safari has no Background Sync, so I never rely on it.

**Permissions**
- Camera and mic are asked at the tap, not at launch.
- Ask for persistent storage. iOS can evict storage, and Safari and the Home Screen app keep separate storage.

**Shared phone**
- Use a sign-in code, a short session, and a "Sign out and clear this phone" button.
- Don't store drafts for a signed-out user.

**Most common mistake**
- Recording in a Safari tab, not the installed app, so the drafts sit in storage the app can't see.

**Real-device test**
- On an installed iPhone, record a clip in airplane mode and force-quit the app. Reopen it, restore signal, and check that the server has exactly one copy.

**For Rowan:** Q8 (media retention and client deletion) is open. Shared-phone data policy is a privacy call for you.

Files read: knowledge/pwa-mobile-engineer/README.md, docs/pwa-references.md, examples/RESULTS.md, examples/manifest.webmanifest, examples/outbox-sim.mjs, docs/open-questions.md

> **Rowan's annotation (not part of the reply):** Note: Kai's report did not state whether the example scripts were re-run in the interview or quoted from RESULTS.md; nothing was device-tested.

---

## Superseded by Step 11 (2026-12-10)

The replies above stay as they were. These points were reconciled in Step 11, and the decision log has the full entries.

| Interview point | Step 11 outcome | Where |
|---|---|---|
| Ines: "may Claude summarise shared items?" | **Settled by Rowan's brief: no AI on client data.** Agenda roll-forward is deterministic. | D27, `docs/login-plan.md` §1 |
| Ines: "Coach inbox: you see shared items" | Kept and tightened: only shared items of clients **assigned** to the coach. Super admin alone grants nothing. | D25, `supabase/migrations/20261210000200_items_and_sharing.sql` |
| Ines: "path allowlist" for console commits | Tightened after Rowan's review: an **exact** list of schema-validated public content files (class scope `content/checkin-questions.json`, update only). | D26, `docs/agents-console-approval.md` |
| Vera: "private form video: only the client … and you, as coach" | **Superseded:** the coach sees a clip only if the client deliberately shared that item and the coach is assigned to the client. | D25, `docs/private-storage-plan.md` |
| Vera: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (build scope) | **Superseded:** `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`. The browser gets the same two names through an explicit Vite `define`. | D23 |
| Vera: `SUPABASE_SERVICE_ROLE_KEY` (functions scope) | **Superseded and removed everywhere:** no service-role, secret or admin key. Functions forward the user's own token. | D23, D24 |
| Vera: "set your own super-admin role" | Done only through `supabase/manual/promote-super-admin.sql` in the owner's SQL editor, after checking the verified identity. | D24 |
| Vera: `docs/netlify-functions.md` vs Nell's `env-plan.md` naming conflict | Both now use `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`. | D23 |
| Basil: "ml ≈ g only if the client confirms" | **Superseded by Rowan's brief:** no ml→g without supported product-specific mass, density or a portion conversion. | D28 |
| Basil: "Missing kcal: use kJ ÷ 4.184" | **Not adopted.** Missing energy is unknown, never zero. The kJ÷4.184 fallback and computed-vs-manufacturer choice are flagged for owner review. | D28, Q19 |
| Basil: live request blocked (403 CONNECT, no HTTP status, 2026-12-10T06:29:58Z) | Recorded as **source 1** (blocked, no data). Rowan's independent direct HTTP request to the official v3.6 endpoint returned **HTTP 200, 539 kcal/100 g**, recorded as **source 2**. Both are separate from the stored fixture (source 3). | D28 |
| Basil: User-Agent contact `example@example.com` | Placeholder only. Rowan's option: the public repo URL as the contact. | Q3 |
| Kai: "Use a sign-in code" on shared phones | The Step 11 sign-in is email/password plus Google. A 6-digit code stays optional (old Q12). Shared-phone policy is still Rowan's call. | Q18 |
