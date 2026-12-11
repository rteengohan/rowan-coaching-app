import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase.ts";

export type AuthProfile = { isSuperAdmin: boolean; isCoach: boolean; displayName?: string };

export type AuthState = {
  status: "unconfigured" | "loading" | "signed_out" | "signed_in";
  userId?: string;
  email?: string;
  profile?: AuthProfile | null;
  getAccessToken(): Promise<string | null>;
  signOut(): Promise<void>;
};

const UNCONFIGURED: AuthState = {
  status: "unconfigured",
  getAccessToken: async () => null,
  signOut: async () => {},
};

const AuthContext = createContext<AuthState>(UNCONFIGURED);

/**
 * `profile`: the role row of exactly `session.user.id`, or null if it couldn't be read.
 * `pending`: a newer user's profile is still loading. Shown as "loading", never with the old role.
 */
type Loaded = { session: Session | null; profile: AuthProfile | null | undefined; pending?: boolean };

/** Reads the caller's OWN profile row under RLS with their own token. Null on any failure. */
async function loadProfile(userId: string): Promise<AuthProfile | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("role,is_super_admin,display_name")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { role?: unknown; is_super_admin?: unknown; display_name?: unknown };
    return {
      isSuperAdmin: row.is_super_admin === true,
      isCoach: row.role === "coach",
      displayName: typeof row.display_name === "string" ? row.display_name : undefined,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Loaded | "loading">("loading");

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;
    // Monotonic sequence: every auth read or event takes the next number when it ARRIVES. Only
    // the newest may write state, so a slow profile, a late initial read or an old event can
    // never overwrite a sign-out, a newer sign-in or a different account.
    let seq = 0;
    let shown: Loaded | "loading" = "loading";
    const show = (next: Loaded | "loading") => {
      shown = next;
      setState(next);
    };
    const current = (my: number) => alive && my === seq;

    const receive = (my: number, session: Session | null) => {
      if (!current(my)) return;
      if (!session) {
        show({ session: null, profile: undefined }); // clear identity at once
        return;
      }
      const prev = shown === "loading" ? null : shown;
      if (prev?.session && prev.session.user.id === session.user.id && !prev.pending) {
        // Same account (token refresh, user update): stay mounted with the current profile (no
        // flash), then revalidate below. A failed read returns null, which clears any privileged
        // flag; the next successful read restores the verified role.
        show({ session, profile: prev.profile });
      } else {
        // New or different account: drop the previous identity and role immediately.
        show({ session, profile: undefined, pending: true });
      }
      // Defer the profile query: never call Supabase from inside the auth callback.
      setTimeout(() => {
        if (!current(my)) return;
        void loadProfile(session.user.id).then((profile) => {
          if (current(my)) show({ session, profile });
        });
      }, 0);
    };

    const first = ++seq;
    client.auth.getSession().then(
      ({ data }) => receive(first, data.session),
      () => {
        if (current(first)) show({ session: null, profile: undefined });
      },
    );
    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      receive(++seq, session); // invalidates every older read or event right now
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }, []);

  /** Rejects when sign-out didn't finish (thrown or SDK-returned error), so callers can stay put. */
  const signOut = useCallback(async (): Promise<void> => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const value = useMemo<AuthState>(() => {
    if (!supabase) return UNCONFIGURED;
    if (state === "loading" || state.pending) return { status: "loading", getAccessToken, signOut };
    if (!state.session) return { status: "signed_out", getAccessToken, signOut };
    return {
      status: "signed_in",
      userId: state.session.user.id,
      email: state.session.user.email,
      profile: state.profile ?? null,
      getAccessToken,
      signOut,
    };
  }, [state, getAccessToken, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
