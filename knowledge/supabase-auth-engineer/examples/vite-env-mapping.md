# Worked example: the browser gets the same two names (no `VITE_` renames)

*Step 11, 2026-12-10. Example only: there is no app code yet. Checked by `vite-env-mapping.check.mjs` (runs offline, no Vite install).*

Vite exposes only variables that start with `envPrefix` (default `VITE_`) on `import.meta.env`. We keep the two canonical names, **`SUPABASE_URL`** and **`SUPABASE_PUBLISHABLE_KEY`**, by mapping **exactly those two** at build time:

```ts
// vite.config.ts (planned)
import { defineConfig } from "vite";
import { browserSupabaseDefines } from "./build/supabase-env";   // same logic as vite-env-mapping.check.mjs

export default defineConfig({
  // envPrefix stays the default. Widening it to "SUPABASE_" would expose every SUPABASE_* variable.
  define: browserSupabaseDefines(process.env),
});
```

```ts
// src/lib/supabase.ts (planned)
import { createClient } from "@supabase/supabase-js";
export const supabase = createClient(import.meta.env.SUPABASE_URL, import.meta.env.SUPABASE_PUBLISHABLE_KEY);
```

`browserSupabaseDefines` returns `{ "import.meta.env.SUPABASE_URL": "...", "import.meta.env.SUPABASE_PUBLISHABLE_KEY": "..." }` and **fails the build** when a value is missing, when the key starts with `sb_secret_`, or when it's a legacy JWT whose role isn't `anon`. Netlify functions read the same two names from `process.env`.

**Netlify:** both variables in the **Builds** and **Functions** scopes, not marked secret (the publishable key is public by design, and marking it secret would make Netlify's scanner flag the bundle).
