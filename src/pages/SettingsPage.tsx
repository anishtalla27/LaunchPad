import { useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Cloud, HardDrive } from "lucide-react";
import { AuthPanel } from "@/components/ui/auth-panel";
import { AccountDeletionDialog } from "@/components/ui/account-deletion-dialog";
import { LegalFooter } from "@/components/ui/legal-footer";
import { useAuth } from "@/context/AuthContext";
import { SaveStatus } from "@/components/ui/save-status";
import { clearAllLaunchpadDeviceData } from "@/lib/identity-storage";
import logo from "../../logo.png";

type SettingsReturnState = {
  returnTo?: string;
  returnLabel?: string;
};

function settingsReturnTarget(state: unknown) {
  const { returnTo, returnLabel } = (state ?? {}) as SettingsReturnState;
  const isSafeInternalPath = typeof returnTo === "string" && returnTo.startsWith("/") && !returnTo.startsWith("//");
  return {
    path: isSafeInternalPath ? returnTo : "/",
    label: typeof returnLabel === "string" && returnLabel.trim() ? returnLabel : "home",
  };
}

export default function SettingsPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const recovery = params.get("mode") === "recovery";
  const returnTarget = settingsReturnTarget(location.state);
  const identityProviders = auth.session?.user.identities?.map((item) => item.provider) ?? [];
  const providers = identityProviders.join(", ") || (auth.isAnonymous ? "Guest" : "Unknown");
  const hasEmailIdentity = identityProviders.includes("email");

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await auth.updatePassword(newPassword);
    setNotice(result.message ?? null);
    if (result.ok) setNewPassword("");
  };

  const deleteData = async () => {
    if (auth.session) {
      const result = await auth.deleteAccount();
      if (!result.ok) {
        setNotice(result.message ?? "Account deletion could not be completed. Please try again.");
        return;
      }
    } else {
      clearAllLaunchpadDeviceData();
    }
    setShowDeleteDialog(false);
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-[#f4fbfc] to-aqua">
      <header className="flex items-center justify-between border-b border-sky-soft bg-white px-4 py-3">
        <button onClick={() => navigate(returnTarget.path)} className="min-h-11 rounded-xl border-2 border-muted-line px-4 text-sm font-bold">Back to {returnTarget.label}</button>
        <img src={logo} alt="LaunchPad logo" className="h-12 w-auto" />
        <SaveStatus />
      </header>
      <main id="main-content" className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="font-display text-4xl font-bold text-ink">Account settings</h1>
        <p className="mt-1 text-muted">Choose how your LaunchPad work is saved.</p>

        <section className="mt-6 rounded-3xl border-2 border-sky-soft bg-white p-6 shadow-card">
          {auth.isPermanent ? <>
            <div className="flex items-start gap-3"><Cloud className="mt-1 h-6 w-6 text-sky-deep" /><div><h2 className="text-xl font-extrabold text-ink">Synced account</h2><p className="text-sm text-muted">{auth.session?.user.email}</p><p className="mt-1 text-xs font-semibold text-muted">Sign-in method: {providers}</p></div></div>
            {hasEmailIdentity ? <>
              <form onSubmit={changePassword} className="mt-6 border-t border-muted-line pt-5">
                <label className="text-sm font-bold text-ink">{recovery ? "Choose a new password" : "Change password"}<input type="password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border-2 border-sky-soft px-3 outline-none focus:border-coral" placeholder="At least 8 characters" /></label>
                <button disabled={auth.busy} className="mt-3 min-h-11 rounded-xl bg-coral-dark px-4 font-bold text-white disabled:opacity-50">Update password</button>
              </form>
              <button type="button" disabled={auth.busy || !auth.session?.user.email} onClick={async () => { const result = await auth.sendPasswordReset(auth.session?.user.email ?? ""); setNotice(result.message ?? null); }} className="mt-3 min-h-11 rounded-xl bg-aqua px-4 text-sm font-bold text-sky-deep disabled:opacity-50">Email me a password reset link</button>
            </> : (
              <div className="mt-6 rounded-2xl border border-sky-soft bg-aqua-faint px-4 py-3 text-sm font-semibold leading-relaxed text-ink">
                {identityProviders.includes("google")
                  ? "This account signs in with Google. Continue with Google when you return; LaunchPad does not add a separate password to this account."
                  : "Use your connected sign-in provider when you return. Password changes are managed by that provider."}
              </div>
            )}
            <button type="button" disabled={auth.busy} onClick={async () => { const result = await auth.signOut(); if (result.ok) navigate("/"); }} className="mt-6 min-h-11 rounded-xl border-2 border-danger px-4 font-bold text-danger hover:bg-red-50">Sign out</button>
          </> : <>
            <div className="mb-5 flex items-start gap-3"><HardDrive className="mt-1 h-6 w-6 text-coral-dark" /><div><h2 className="text-xl font-extrabold text-ink">Saving as a guest</h2><p className="text-sm text-muted">{auth.availability === "local-only" ? "Your work stays in this browser. Cloud accounts are not offered in this release." : "Your work is saved on this device and under a private anonymous Supabase user."}</p></div></div>
            <AuthPanel onSuccess={() => navigate(returnTarget.path)} />
          </>}
          {(notice || auth.error) && <p role="status" className="mt-4 rounded-xl bg-aqua px-3 py-2 text-sm font-semibold">{auth.error ?? notice}</p>}
        </section>

        <section className="mt-6 rounded-3xl border-2 border-danger/25 bg-white p-6 shadow-card">
          <h2 className="text-xl font-extrabold text-ink">Your data</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {auth.session
              ? "Permanently delete this account and every LaunchPad record synced to it. Export anything you want to keep first."
              : "Erase LaunchPad data saved in this browser. This cannot be undone."}
          </p>
          <button type="button" disabled={auth.busy} onClick={() => { setNotice(null); setShowDeleteDialog(true); }} className="mt-4 min-h-11 rounded-xl border-2 border-danger px-4 font-bold text-danger hover:bg-danger-soft disabled:opacity-50">
            {auth.session ? "Delete account and data" : "Erase device data"}
          </button>
        </section>

        <LegalFooter className="py-8" />
      </main>
      {showDeleteDialog && (
        <AccountDeletionDialog
          busy={auth.busy}
          deviceOnly={!auth.session}
          isGuest={auth.isAnonymous}
          onCancel={() => setShowDeleteDialog(false)}
          onConfirm={deleteData}
        />
      )}
    </div>
  );
}
