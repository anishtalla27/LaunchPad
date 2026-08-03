import { useSyncExternalStore } from "react";
import {
  getPersistenceSnapshot,
  subscribeToPersistence,
} from "@/lib/supabase/sync-status";

export function SaveStatus({ className = "mt-2" }: { className?: string }) {
  const snapshot = useSyncExternalStore(
    subscribeToPersistence,
    getPersistenceSnapshot,
    getPersistenceSnapshot
  );
  const label = snapshot.status === "saving"
    ? "Saving…"
    : snapshot.status === "saved"
      ? "Saved ✓"
      : "Saved on this device";

  return (
    <p className={`text-center text-[11px] text-muted-soft select-none transition-all duration-300 ${className}`}>
      {label}
    </p>
  );
}
