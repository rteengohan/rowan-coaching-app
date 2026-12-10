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

type Loaded = { session: Session | null; profile: AuthProfile | null | undefined };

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
    let alive = true;
    const apply = async (session: Session | null): Promise<void> => {
      const profile = session ? await loadProfile(session.user.id) : undefined;
      if (alive) setState({ session, profile });
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer: never call Supabase from inside this callback (avoids a client deadlock).
      setTimeout(() => void apply(session), 0);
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

  const signOut = useCallback(async (): Promise<void> => {
    if (!supabase) return;
    await supabase.auth.signOut();
  }, []);

  const value = useMemo<AuthState>(() => {
    if (!supabase) return UNCONFIGURED;
    if (state === "loading") return { status: "loading", getAccessToken, signOut };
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
