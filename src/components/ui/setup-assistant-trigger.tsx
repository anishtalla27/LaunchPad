import { MessageCircle } from "lucide-react";

export const SETUP_ASSISTANT_OPEN_EVENT = "launchpad:open-setup-assistant";

export function SetupAssistantTrigger({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(SETUP_ASSISTANT_OPEN_EVENT))}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl text-navy transition hover:bg-aqua active:scale-[0.98] ${className}`}
      aria-label="Open assistant chat"
      aria-haspopup="dialog"
    >
      <MessageCircle className="h-5 w-5" />
    </button>
  );
}
