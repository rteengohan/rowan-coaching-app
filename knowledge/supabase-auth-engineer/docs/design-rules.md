# Design rules (Step 11, settled; from Rowan's brief and the professor's constraints, 2026-12-10)

1. The sign-in design uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` plus the user's own access token. **No Supabase service-role, secret or admin key** in Netlify, the runtime, the client, tests or examples.
2. Server functions act as the user: the user's JWT is forwarded and RLS applies. Anything that seems to need privilege is redesigned (a tightly checked `private` security-definer function, or owner-only manual SQL).
3. A client's unshared draft is private even from the coach. Only a deliberately shared item is visible, and only to the **assigned** coach.
4. Super-admin status alone grants no client data. It gates the Agents console and coach assignments only.
5. Every Agents / chat / Approve request validates the user's token with Supabase and checks `is_super_admin`.
6. Promotion is a one-time manual step in the owner's SQL editor, after checking the specific verified identity.
7. The class flow is unchanged: one super-admin approval, then server rechecks, commit to `main`, and a Netlify production deploy (Deploy Previews off). The GitHub token stays a Netlify Functions secret entered by Rowan.
8. Public class demo: fictional clients and sample clips only. Live billing, email and spending stay off.
