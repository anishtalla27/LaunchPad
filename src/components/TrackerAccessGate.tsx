import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Cloud, HardDrive, ShieldCheck } from "lucide-react";
import { AuthPanel } from "@/components/ui/auth-panel";
import { useAuth } from "@/context/AuthContext";
import { rawStorageGetItem, rawStorageSetItem } from "@/lib/identity-storage";
import TrackerPage from "@/pages/TrackerPage";
import { BrandLogo } from "@/components/ui/brand-logo";

export const TRACKER_GUEST_ACCESS_KEY = "launchpad_tracker_guest_access_v1";

export default function TrackerAccessGate() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [guestAllowed, setGuestAllowed] = useState(() => rawStorageGetItem(TRACKER_GUEST_ACCESS_KEY) === "1");

  if (auth.availability === "starting") {
    return <main className="flex min-h-[100dvh] items-center justify-center bg-aqua md:min-h-screen"><p className="rounded-2xl bg-white px-5 py-4 font-bold text-ink shadow-card" role="status">Loading your saved work…</p></main>;
  }
  if (auth.availability === "local-only" || auth.isPermanent || guestAllowed) return <TrackerPage />;

  return (
    <main id="main-content" className="min-h-[100dvh] bg-gradient-to-b from-white via-[#f4fbfc] to-aqua px-4 py-8 md:min-h-screen">
      <div className="mx-auto max-w-4xl">
        <button type="button" onClick={() => navigate(-1)} className="mb-5 min-h-11 rounded-xl border-2 border-muted-line bg-white px-4 text-sm font-bold text-ink hover:bg-aqua">Back</button>
        <section className="grid overflow-hidden rounded-4xl border-2 border-sky-soft bg-white shadow-card md:grid-cols-[1.05fr_.95fr]">
          <div className="bg-navy p-7 text-white sm:p-10">
            <BrandLogo tone="light" className="h-14 w-auto" />
            <p className="mt-7 text-xs font-extrabold uppercase tracking-[0.18em] text-sky">Track My Business</p>
            <h1 className="mt-2 font-display text-4xl font-bold leading-tight">Keep your progress safe</h1>
            <p className="mt-4 leading-relaxed text-white/80">An account lets you open your products, sales, inventory, and goals on another device. It is completely optional.</p>
            <div className="mt-7 space-y-3 text-sm font-semibold">
              <p className="flex gap-3"><Cloud className="h-5 w-5 text-sky" />Sync your business across devices</p>
              <p className="flex gap-3"><HardDrive className="h-5 w-5 text-coral" />Keep saving locally without an account</p>
              <p className="flex gap-3"><ShieldCheck className="h-5 w-5 text-sky" />Your records stay private to your Supabase user</p>
            </div>
          </div>
          <div className="p-7 sm:p-10">
            <h2 className="font-display text-2xl font-bold text-ink">Save across devices</h2>
            <p className="mb-5 mt-1 text-sm text-muted">Log in or create an account.</p>
            <AuthPanel />
            <button type="button" onClick={() => { rawStorageSetItem(TRACKER_GUEST_ACCESS_KEY, "1"); setGuestAllowed(true); }} className="mt-5 min-h-11 w-full rounded-xl bg-aqua px-4 font-extrabold text-ink hover:bg-sky-soft">
              Continue without an account
            </button>
            <p className="mt-2 text-center text-xs text-muted">This choice is remembered on this device. You can sign in later from Settings.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
