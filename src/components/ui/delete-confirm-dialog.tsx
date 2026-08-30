import { useEffect, useRef } from "react";

interface DeleteConfirmDialogProps {
  itemName: string;
  itemType: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmDialog({
  itemName,
  itemType,
  onCancel,
  onConfirm,
}: DeleteConfirmDialogProps) {
  const displayName = itemName.trim() || `this ${itemType}`;
  const cancelRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus?.();
    };
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/45 px-4 launchpad-fade-in"
      role="presentation"
      onMouseDown={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-confirm-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-3xl border-2 border-coral/30 bg-white px-5 py-5 shadow-lift animate-pop"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="delete-confirm-title" className="text-xl font-extrabold text-ink">
          Delete {displayName}?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          This removes the {itemType} from your plan. You can add it again later if you need it.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-xl border-2 border-muted-line bg-white px-4 py-2 text-sm font-bold text-ink transition hover:bg-aqua active:scale-[0.98]"
          >
            Keep it
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-danger px-4 py-2 text-sm font-bold text-white transition hover:brightness-95 active:scale-[0.98]"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
