import { usePersistence } from "@/context/PersistenceContext";

export function SaveStatus({ className = "mt-2" }: { className?: string }) {
  const { retrySync, syncStatus } = usePersistence();
  const label = syncStatus === "saving"
    ? "Saving…"
    : syncStatus === "saved"
      ? "Saved ✓"
      : syncStatus === "sync-paused"
        ? "Sync paused — saved on this device"
        : "Saved on this device";

  if (syncStatus === "sync-paused") {
    return <div className={`flex items-center justify-center gap-2 text-[11px] text-muted ${className}`} role="status"><span>{label}</span><button type="button" onClick={retrySync} className="min-h-11 rounded-lg px-3 font-bold text-sky-deep underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral">Retry</button></div>;
  }
  return <p className={`select-none text-center text-[11px] text-muted transition-all duration-300 ${className}`}>{label}</p>;
}
