/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { capturePendingGuestImport } from "@/lib/guest-import";
import { clearActiveStorageScope, clearStorageScope, setActiveStorageScope } from "@/lib/identity-storage";

export type AuthAvailability = "starting" | "cloud" | "local-only";

interface AuthResult {
  ok: boolean;
  message?: string;
  verificationRequired?: boolean;
}

interface AuthContextValue {
  availability: AuthAvailability;
  session: Session | null;
  userId: string | null;
  isAnonymous: boolean;
  isPermanent: boolean;
  busy: boolean;
  error: string | null;
  signUpWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signInWithPassword: (email: string, password: string) => Promise<AuthResult>;
  continueWithGoogle: () => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
  deleteAccount: () => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
  clearError: () => void;
}

const unavailable = async (): Promise<AuthResult> => ({ ok: false, message: "Accounts are unavailable right now. You can keep saving on this device." });

const AuthContext = createContext<AuthContextValue>({
  availability: "local-only",
  session: null,
  userId: null,
  isAnonymous: true,
  isPermanent: false,
  busy: false,
  error: null,
  signUpWithEmail: unavailable,
  signInWithPassword: unavailable,
  continueWithGoogle: unavailable,
  sendPasswordReset: unavailable,
  updatePassword: unavailable,
  deleteAccount: unavailable,
  signOut: unavailable,
  clearError: () => undefined,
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
  try { return await anonymousInitialization; } finally { anonymousInitialization = null; }
}

function messageFor(error: unknown): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    if (/invalid login credentials/i.test(error.message)) return "That email or password did not match. Please try again.";
    if (/already registered|already exists|identity.*exists/i.test(error.message)) return "That email already has an account. Try logging in instead.";
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [availability, setAvailability] = useState<AuthAvailability>(isSupabaseConfigured ? "starting" : "local-only");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applySession = useCallback((nextSession: Session | null, migrateLegacy = false) => {
    if (nextSession) setActiveStorageScope(`user:${nextSession.user.id}`, { migrateLegacy });
    setSession(nextSession);
    setAvailability(nextSession ? "cloud" : isSupabaseConfigured ? "starting" : "local-only");
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let active = true;
    void initializeAnonymousSession(client)
      .then((nextSession) => { if (active) applySession(nextSession, Boolean(nextSession?.user.is_anonymous)); })
      .catch((caught) => {
        if (!active) return;
        setAvailability("local-only");
        setError(messageFor(caught));
      });

    const { data } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        clearActiveStorageScope();
        setSession(null);
        setAvailability("starting");
        void client.auth.signInAnonymously().then(({ data: anonymous, error: signInError }) => {
          if (!active) return;
          if (signInError || !anonymous.session) {
            setAvailability("local-only");
            setError(messageFor(signInError));
          }
          else applySession(anonymous.session, false);
        }).catch((caught) => {
          if (!active) return;
          setAvailability("local-only");
          setError(messageFor(caught));
        });
        return;
      }
      if (nextSession) applySession(nextSession, Boolean(nextSession.user.is_anonymous));
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [applySession]);

  const run = useCallback(async (operation: () => Promise<AuthResult>): Promise<AuthResult> => {
    setBusy(true);
    setError(null);
    try {
      const result = await operation();
      if (!result.ok) setError(result.message ?? "Something went wrong.");
      return result;
    } catch (caught) {
      const message = messageFor(caught);
      setError(message);
      return { ok: false, message };
    } finally {
      setBusy(false);
    }
  }, []);

  const rememberGuest = useCallback(() => {
    if (session?.user.is_anonymous) capturePendingGuestImport(session.user.id);
  }, [session]);

  const signUpWithEmail = useCallback((email: string, password: string) => run(async () => {
    if (!supabase) return unavailable();
    rememberGuest();
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/tracker` },
    });
    if (authError) throw authError;
    return { ok: true, verificationRequired: !data.session, message: !data.session ? "Check your email to confirm your account." : undefined };
  }), [rememberGuest, run]);

  const signInWithPassword = useCallback((email: string, password: string) => run(async () => {
    if (!supabase) return unavailable();
    rememberGuest();
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) throw authError;
    return { ok: true };
  }), [rememberGuest, run]);

  const continueWithGoogle = useCallback(() => run(async () => {
    if (!supabase) return unavailable();
    rememberGuest();
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/tracker` },
    });
    if (authError) throw authError;
    return { ok: true };
  }), [rememberGuest, run]);

  const sendPasswordReset = useCallback((email: string) => run(async () => {
    if (!supabase) return unavailable();
    const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?mode=recovery&next=/settings`,
    });
    if (authError) throw authError;
    return { ok: true, message: "Check your email for a password reset link." };
  }), [run]);

  const updatePassword = useCallback((password: string) => run(async () => {
    if (!supabase) return unavailable();
    const { error: authError } = await supabase.auth.updateUser({ password });
    if (authError) throw authError;
    return { ok: true, message: "Your password has been updated." };
  }), [run]);

  const deleteAccount = useCallback(() => run(async () => {
    if (!supabase || !session) return unavailable();
    const deletedScope = `user:${session.user.id}`;
    const { error: deleteError } = await supabase.rpc("delete_current_user_account");
    if (deleteError) throw deleteError;
    clearStorageScope(deletedScope);
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    if (signOutError) throw signOutError;
    return { ok: true, message: "Your account and synced LaunchPad data were deleted." };
  }), [run, session]);

  const signOut = useCallback(() => run(async () => {
    if (!supabase) return unavailable();
    const { error: authError } = await supabase.auth.signOut();
    if (authError) throw authError;
    return { ok: true };
  }), [run]);

  const isAnonymous = !session || session.user.is_anonymous === true;
  const value = useMemo<AuthContextValue>(() => ({
    availability,
    session,
    userId: session?.user.id ?? null,
    isAnonymous,
    isPermanent: Boolean(session && !session.user.is_anonymous),
    busy,
    error,
    signUpWithEmail,
    signInWithPassword,
    continueWithGoogle,
    sendPasswordReset,
    updatePassword,
    deleteAccount,
    signOut,
    clearError: () => setError(null),
  }), [availability, busy, continueWithGoogle, deleteAccount, error, isAnonymous, sendPasswordReset, session, signInWithPassword, signOut, signUpWithEmail, updatePassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() { return useContext(AuthContext); }
