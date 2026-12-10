/// <reference types="vite/client" />

// D23: exactly these two values are mapped into the browser by `define` in vite.config.ts.
// Both may be empty strings (public demo, no Supabase project yet).
interface ImportMetaEnv {
  readonly SUPABASE_URL: string;
  readonly SUPABASE_PUBLISHABLE_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
