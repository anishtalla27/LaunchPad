import { useState } from "react";
import { LockKeyhole, Mail } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export function AuthPanel({ onSuccess }: { onSuccess?: () => void }) {
  const auth = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const googleAuthEnabled = import.meta.env.VITE_GOOGLE_AUTH_ENABLED === "true";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (mode === "signup" && password.length < 8) {
      setNotice("Use at least 8 characters for your password.");
      return;
    }
    const result = mode === "login"
      ? await auth.signInWithPassword(email, password)
      : await auth.signUpWithEmail(email, password);
    if (result.message) setNotice(result.message);
    if (result.ok && !result.verificationRequired) onSuccess?.();
  };

  const reset = async () => {
    if (!email.trim()) {
      setNotice("Enter your email first, then choose Forgot password.");
      return;
    }
    const result = await auth.sendPasswordReset(email);
    setNotice(result.message ?? null);
  };

  const unavailable = auth.availability === "local-only";
  if (unavailable) {
    return (
      <div className="rounded-2xl border-2 border-sky-soft bg-aqua px-4 py-4 text-sm leading-relaxed text-muted" role="status">
        <p className="font-extrabold text-ink">Device-only saving is on</p>
        <p className="mt-1">Accounts are not offered in this release. Your work stays in this browser until you erase it or clear browser data.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-aqua p-1" role="group" aria-label="Account action">
        {(["login", "signup"] as const).map((item) => (
          <button key={item} type="button" aria-pressed={mode === item} onClick={() => { setMode(item); auth.clearError(); setNotice(null); }} className={`min-h-11 rounded-lg text-sm font-extrabold ${mode === item ? "bg-white text-ink shadow-sm" : "text-muted"}`}>
            {item === "login" ? "Log in" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-bold text-ink">
          Email
          <span className="mt-1 flex items-center gap-2 rounded-xl border-2 border-sky-soft bg-white px-3 focus-within:border-coral">
            <Mail aria-hidden="true" className="h-4 w-4 text-sky-deep" />
            <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 w-full outline-none" placeholder="you@example.com" />
          </span>
        </label>
        <label className="block text-sm font-bold text-ink">
          Password
          <span className="mt-1 flex items-center gap-2 rounded-xl border-2 border-sky-soft bg-white px-3 focus-within:border-coral">
            <LockKeyhole aria-hidden="true" className="h-4 w-4 text-sky-deep" />
            <input type="password" required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="min-h-11 w-full outline-none" placeholder={mode === "signup" ? "At least 8 characters" : "Your password"} />
          </span>
        </label>
        <button disabled={auth.busy || unavailable} className="min-h-11 w-full rounded-xl bg-coral-dark px-4 font-extrabold text-white hover:bg-coral-deeper disabled:cursor-not-allowed disabled:opacity-50">
          {auth.busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>

      {mode === "login" && <button type="button" onClick={reset} disabled={auth.busy || unavailable} className="w-full text-sm font-bold text-sky-deep underline-offset-4 hover:underline">Forgot password?</button>}

      {googleAuthEnabled && <>
        <div className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-muted-soft"><span className="h-px flex-1 bg-muted-line" />or<span className="h-px flex-1 bg-muted-line" /></div>
        <button type="button" disabled={auth.busy || unavailable} onClick={() => void auth.continueWithGoogle()} className="min-h-11 w-full rounded-xl border-2 border-muted-line bg-white px-4 font-extrabold text-ink hover:bg-aqua disabled:cursor-not-allowed disabled:opacity-50">
          Continue with Google
        </button>
      </>}

      {mode === "signup" && <p className="text-xs leading-relaxed text-muted">We’ll email you a confirmation link. Your work keeps saving on this device while you verify your address.</p>}
      {(auth.error || notice) && <p role="alert" className={`rounded-xl px-3 py-2 text-sm font-semibold ${auth.error ? "bg-red-50 text-danger" : "bg-[#F3F8F4] text-success"}`}>{auth.error ?? notice}</p>}
    </div>
  );
}
