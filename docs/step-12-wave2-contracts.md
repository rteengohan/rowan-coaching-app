# Step 12 Wave 2: contracts

Read `docs/step-12-plan.md` (shared rules) and `docs/step-12-wave1-contracts.md` first. Ines is adding a "Wave 2 store additions" section to that file: `DemoState` gains `weighIns`, `foodEntries`, `payments`, `attendance`, `notifications`, `reminders`, `challengeCheckins`, `checkinSubmissions` and `prefs`, plus a generic `store.upsert(collection, record)`, `store.remove(collection, id)` and `store.setPrefs(patch)`. Demo pages save their data **only** through `useDemo()` and these methods, so a single Reset clears everything.

Conventions:
- Demo pages live under `src/pages/demo/` and are routed at `/demo/<name>`. Real signed-in pages live under `src/pages/app/` (`/app/*`), and the info pages under `src/pages/`.
- Every page is a named export matching its file name. Use the UI kit from `src/ui/index.ts` and the layout classes from `src/styles/*`. Put copy in a page-local `const copy = {...}`, or in your own `src/copy/<area>.ts`; `src/copy/strings.ts` belongs to Wren.
- Ines wires routes and nav after the wave. Each agent lists its routes in its hand-off as `path → Component (file)`.
- Every capability gets a visible `StatusBadge`.

## Auth (Odile)
- `src/auth/supabase.ts`: `export const supabase: SupabaseClient | null`. It is null when `import.meta.env.SUPABASE_URL` or `SUPABASE_PUBLISHABLE_KEY` is empty.
- `src/auth/AuthProvider.tsx`: `export function AuthProvider({children})` and `export function useAuth(): AuthState`, where
  `AuthState = { status: 'unconfigured'|'loading'|'signed_out'|'signed_in'; userId?: string; email?: string; profile?: { isSuperAdmin: boolean; isCoach: boolean; displayName?: string } | null; getAccessToken(): Promise<string | null>; signOut(): Promise<void> }`.
  - The profile is read from `public.profiles` with the user's own token (RLS).
  - The developer flag (`isSuperAdmin`) and the coach flag (`isCoach`) are independent.
- `src/app/RequireAuth.tsx`: `export function RequireAuth(p: { children: ReactNode; requireSuperAdmin?: boolean; requireCoach?: boolean })`. It fails closed in every state except a verified `signed_in` user with the required flag. It never reads the demo role. Its denied view keeps `data-testid="auth-denied"`.
- `netlify/functions/_shared/auth.mts`:
  - `export function makeVerifyUser(deps: { fetch: typeof fetch; supabaseUrl: string; publishableKey: string }): VerifyUser`
  - `export const verifyUser: VerifyUser`, built from `process.env`. It returns null when unconfigured.
  - It forwards the user's bearer token to `${SUPABASE_URL}/auth/v1/user`, then reads `profiles?select=is_super_admin,...&id=eq.<uid>` with the same token.

## Agents console (Arlo)
- Functions are `netlify/functions/agents-list.mts`, `agents-propose.mts`, `agents-approve.mts`, `agents-reject.mts` and `agents-deploy-status.mts`, with paths under `/api/agents/*`.
- Each verifies the user with `verifyUser`, then requires `isSuperAdmin`.
- The UI is `src/pages/AgentsConsole.tsx`, routed at `/agents` behind `<RequireAuth requireSuperAdmin>`. It calls the functions with `Authorization: Bearer <getAccessToken()>`.
- An agent's `model` field (opus / sonnet / haiku) maps to a model ID only through server env vars (`ANTHROPIC_MODEL_OPUS`, `_SONNET`, `_HAIKU`). No model ID is ever committed.
- Paid actions run only when `PAID_ACTIONS_ENABLED === 'true'`, `ANTHROPIC_API_KEY` is set and the mapping exists. Otherwise the function returns a labelled `Needs account` response.

## Food (Basil)
- `netlify/functions/food.mts` at `GET /api/food?barcode=<digits>`. Its response is `{ status: 'found'|'not_found'|'error', product?: NormalizedProduct, source: 'open-food-facts', attribution }`.
- `src/food/*`. The page is `src/pages/demo/Food.tsx` at `/demo/food`. It saves `FoodEntry` records into `foodEntries`.

## Payments (Hollis)
- `src/payments/*`: the plans config (D19) and a ledger state machine. The page is `src/pages/demo/Payments.tsx` at `/demo/payments`. It has a client view (plan, history, "I paid by Zelle" report) and, when the demo view is Coach, a verify view.
- `netlify/functions/checkout.mts` and `stripe-webhook.mts`. Both are disabled unless `STRIPE_SECRET_KEY` starts with `sk_test_` and `PAID_ACTIONS_ENABLED === 'true'`. An `sk_live_` key is always refused.

## Reminders (Tess)
- `src/reminders/*`: a pure dispatcher. Pages are `src/pages/demo/Schedule.tsx` (`/demo/schedule`) and `src/pages/demo/Notifications.tsx` (`/demo/notifications`).
- `netlify/functions/reminders-dispatch.mts` is scheduled, but it previews only and sends nothing. Add its schedule to `netlify.toml` only as a commented block, and note it in the hand-off; Nell owns `netlify.toml`.
