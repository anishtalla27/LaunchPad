import { useEffect, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";

interface AccountDeletionDialogProps {
  busy: boolean;
  deviceOnly?: boolean;
  isGuest: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function AccountDeletionDialog({ busy, deviceOnly = false, isGuest, onCancel, onConfirm }: AccountDeletionDialogProps) {
  const [confirmation, setConfirmation] = useState("");
  const dialogRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const busyRef = useRef(busy);
  const canDelete = confirmation.trim().toUpperCase() === "DELETE" && !busy;

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) {
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus.current?.focus?.();
    };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 px-4" role="presentation" onMouseDown={() => { if (!busy) onCancel(); }}>
      <section
        ref={dialogRef}
        aria-describedby="account-delete-description"
        aria-labelledby="account-delete-title"
        aria-modal="true"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-danger/30 bg-white p-5 shadow-lift md:p-6"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-danger-soft text-danger" aria-hidden="true">
            <TriangleAlert className="h-5 w-5" />
          </span>
          <div>
            <h2 id="account-delete-title" className="text-2xl font-extrabold text-ink">
              {deviceOnly ? "Erase device data?" : isGuest ? "Erase guest account?" : "Delete your account?"}
            </h2>
            <p id="account-delete-description" className="mt-2 text-sm leading-relaxed text-muted">
              {deviceOnly
                ? "This permanently erases all LaunchPad data saved in this browser. Export anything you want to keep first."
                : "This permanently deletes this account and all LaunchPad data synced to it. Export anything you want to keep first."}
            </p>
          </div>
        </div>

        <label className="mt-5 block text-sm font-bold text-ink">
          Type DELETE to confirm
          <input
            ref={inputRef}
            autoComplete="off"
            className="mt-2 min-h-11 w-full rounded-xl border-2 border-muted-line px-3 uppercase outline-none focus:border-coral"
            disabled={busy}
            onChange={(event) => setConfirmation(event.target.value)}
            value={confirmation}
          />
        </label>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="min-h-11 rounded-xl border-2 border-muted-line bg-white px-4 text-sm font-bold text-ink hover:bg-aqua disabled:opacity-50" disabled={busy} onClick={onCancel}>
            {deviceOnly ? "Keep device data" : "Keep account"}
          </button>
          <button type="button" className="min-h-11 rounded-xl bg-danger px-4 text-sm font-bold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40" disabled={!canDelete} onClick={() => void onConfirm()}>
            {busy ? (deviceOnly ? "Erasing..." : "Deleting...") : (deviceOnly ? "Erase permanently" : "Delete permanently")}
          </button>
        </div>
      </section>
    </div>
  );
}
