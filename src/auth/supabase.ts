import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/*
 * Browser Supabase client (D23). Only the project URL and the publishable key are ever used.
 * No service-role, secret or admin key exists in this app. Null when either value is empty,
 * which is the public-demo state: every auth surface then shows "Needs account" and fails closed.
 */
const url = import.meta.env.SUPABASE_URL;
const key = import.meta.env.SUPABASE_PUBLISHABLE_KEY;

export const supabase: SupabaseClient | null =
  typeof url === "string" && url.length > 0 && typeof key === "string" && key.length > 0
    ? createClient(url, key, {
        auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
      })
    : null;
