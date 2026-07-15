/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";

export type AuthAvailability = "starting" | "cloud" | "local-only";

interface AuthContextValue {
  availability: AuthAvailability;
  session: Session | null;
  userId: string | null;
}

const AuthContext = createContext<AuthContextValue>({
  availability: "local-only",
  session: null,
  userId: null,
});
let anonymousInitialization: Promise<Session | null> | null = null;

export async function initializeAnonymousSession(client: SupabaseClient): Promise<Session | null> {
  if (anonymousInitialization) return anonymousInitialization;

  anonymousInitialization = (async () => {
    const { data: existing, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (existing.session) return existing.session;

    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    return data.session;
  })();

  try {
    return await anonymousInitialization;
  } finally {
    anonymousInitialization = null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [availability, setAvailability] = useState<AuthAvailability>(
    isSupabaseConfigured ? "starting" : "local-only"
  );

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    void initializeAnonymousSession(supabase)
      .then((nextSession) => {
        if (!active) return;
        setSession(nextSession);
        setAvailability(nextSession ? "cloud" : "local-only");
      })
      .catch(() => {
        if (!active) return;
        setAvailability("local-only");
      });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession) setAvailability("cloud");
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    availability,
    session,
    userId: session?.user.id ?? null,
  }), [availability, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
