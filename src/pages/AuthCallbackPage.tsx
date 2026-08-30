import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { safeAuthNext } from "@/lib/auth-navigation";
import logo from "../../logo.png";

export default function AuthCallbackPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeAuthNext(params.get("next"));
  const oauthError = params.get("error_description");

  useEffect(() => {
    if (oauthError) return;
    if (auth.isPermanent) {
      const timeout = window.setTimeout(() => navigate(next, { replace: true }), 500);
      return () => window.clearTimeout(timeout);
    }
  }, [auth.isPermanent, navigate, next, oauthError]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-aqua px-4">
      <section className="w-full max-w-md rounded-3xl border-2 border-sky-soft bg-white p-8 text-center shadow-card">
        <img src={logo} alt="LaunchPad logo" className="mx-auto h-14 w-auto" />
        <h1 className="mt-5 font-display text-2xl font-bold text-ink">{oauthError ? "We couldn’t finish signing in" : "Finishing your account…"}</h1>
        <p className="mt-2 text-sm text-muted">{oauthError ?? "Your saved work is being connected safely. This should only take a moment."}</p>
        {oauthError && <button type="button" onClick={() => navigate("/tracker", { replace: true })} className="mt-5 min-h-11 rounded-xl bg-coral-dark px-5 font-bold text-white">Return to Track My Business</button>}
      </section>
    </main>
  );
}
