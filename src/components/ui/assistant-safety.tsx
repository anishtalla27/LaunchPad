import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { History, RotateCcw, Shield, X } from "lucide-react";
import { AI_PROVIDER } from "@/lib/ai-provider";
import { CLOUD_ACCOUNTS_ALLOWED } from "@/lib/release-safety";

export interface AssistantActivityItem {
  id: string;
  label: string;
  createdAt: number;
  status: "active" | "undone";
  canUndo: boolean;
  undoUnavailableLabel?: string;
}

interface AssistantSafetyProps {
  activities?: AssistantActivityItem[];
  onUndo?: (id: string) => void;
}

type OpenDialog = "privacy" | "activity" | null;

function formatActivityTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function AssistantSafety({ activities, onUndo }: AssistantSafetyProps) {
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const hasActivityHistory = activities !== undefined && onUndo !== undefined;
  const activeCount = activities?.filter((item) => item.status === "active").length ?? 0;
  const externalAI = AI_PROVIDER === "openrouter";
  const privacyTitle = externalAI ? "AI and privacy" : "Helper and privacy";
  const activitySource = externalAI ? "AI" : "helper";

  useEffect(() => {
    if (!openDialog) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenDialog(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [openDialog]);

  const dialog = openDialog && typeof document !== "undefined"
    ? createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-navy/45 px-4"
          role="presentation"
          onMouseDown={() => setOpenDialog(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-sky-soft bg-white px-5 py-5 shadow-lift"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-aqua text-sky-deep">
                  {openDialog === "privacy" ? <Shield className="h-5 w-5" /> : <History className="h-5 w-5" />}
                </span>
                <div>
                  <h2 id={titleId} className="text-lg font-extrabold text-navy">
                    {openDialog === "privacy" ? privacyTitle : `${activitySource} changes this session`}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {openDialog === "privacy"
                      ? "A quick safety summary for kids and grown-ups."
                      : "Undo works from newest to oldest so later work is not overwritten."}
                  </p>
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpenDialog(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-muted-line bg-white text-ink transition hover:bg-aqua active:scale-[0.98]"
                aria-label={`Close ${openDialog === "privacy" ? privacyTitle : "helper change history"}`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {openDialog === "privacy" ? (
              <div className="mt-5 space-y-3 text-sm leading-relaxed text-ink">
                <p>
                  LaunchPad is a planning helper, not professional advice. Check important choices with a parent, teacher, or another trusted adult.
                </p>
                <ul className="list-disc space-y-2 pl-5 text-muted">
                  <li>Do not share your full name, home or school address, phone number, passwords, payment details, or private customer information.</li>
                  <li>{externalAI ? "Messages sent to the live helper are processed by LaunchPad's AI provider to create a reply." : "This release uses built-in guidance and does not send your message or plan to an external AI provider."}</li>
                  <li>{CLOUD_ACCOUNTS_ALLOWED ? "Your business plan may be saved in this browser or in your LaunchPad account." : "Your business plan is saved in this browser in this release."}</li>
                  <li>Ask a trusted adult about taxes, permits, contracts, banking, safety rules, and big purchases.</li>
                </ul>
                <p className="rounded-xl border border-sky-soft bg-aqua-faint px-3 py-3 text-xs font-semibold text-muted">
                  This is a short in-app summary. It does not replace a full privacy policy, parental-consent process, or legal review.
                </p>
              </div>
            ) : (
              <div className="mt-5">
                {!activities?.length ? (
                  <p className="rounded-xl border border-sky-soft bg-aqua-faint px-3 py-4 text-sm text-muted">
                    No {activitySource} changes yet. Changes made by the helper will appear here.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {activities.map((activity) => (
                      <li key={activity.id} className="rounded-xl border border-sky-soft px-3 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-bold leading-snug text-ink">{activity.label}</p>
                            <p className="mt-1 text-xs font-semibold text-muted">
                              {activity.status === "undone" ? "Undone" : formatActivityTime(activity.createdAt)}
                            </p>
                          </div>
                          {activity.status === "active" ? (
                            <button
                              type="button"
                              disabled={!activity.canUndo}
                              onClick={() => onUndo?.(activity.id)}
                              aria-label={`Undo ${activity.label}`}
                              title={activity.canUndo ? `Undo ${activity.label}` : activity.undoUnavailableLabel}
                              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border-2 border-coral px-3 text-xs font-extrabold text-coral-dark transition hover:bg-coral-softer active:scale-[0.98] disabled:cursor-not-allowed disabled:border-muted-line disabled:text-muted-soft disabled:hover:bg-white"
                            >
                              <RotateCcw className="h-4 w-4" />
                              Undo
                            </button>
                          ) : null}
                        </div>
                        {activity.status === "active" && !activity.canUndo && activity.undoUnavailableLabel ? (
                          <p className="mt-2 text-xs font-semibold leading-relaxed text-muted">{activity.undoUnavailableLabel}</p>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </section>
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-sky-soft bg-aqua-faint px-3 py-2 text-[11px] font-semibold leading-snug text-muted">
        <p className="min-w-0 flex-1">
          Planning helper, not professional advice. Check important choices with a parent or teacher.
        </p>
        {hasActivityHistory ? (
          <button
            type="button"
            onClick={() => setOpenDialog("activity")}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-sky-deep transition hover:bg-aqua active:scale-[0.98]"
            aria-label={`Open ${activitySource} change history. ${activeCount} active ${activeCount === 1 ? "change" : "changes"}.`}
          >
            <History className="h-4 w-4" />
            <span>Changes</span>
            {activeCount > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-sky-deep px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {activeCount}
              </span>
            ) : null}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setOpenDialog("privacy")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sky-deep transition hover:bg-aqua active:scale-[0.98]"
          aria-label={`Open ${privacyTitle.toLowerCase()} information`}
          title={privacyTitle}
        >
          <Shield className="h-4 w-4" />
        </button>
      </div>
      {dialog}
    </>
  );
}
