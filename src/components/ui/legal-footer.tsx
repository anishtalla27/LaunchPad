import { Link } from "react-router-dom";

export function LegalFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={`text-xs font-semibold text-muted ${className}`}>
      <nav aria-label="Legal and family information" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <Link className="min-h-11 content-center rounded-lg px-2 underline-offset-4 hover:text-sky-deep hover:underline" to="/privacy">Privacy</Link>
        <Link className="min-h-11 content-center rounded-lg px-2 underline-offset-4 hover:text-sky-deep hover:underline" to="/terms">Terms</Link>
        <Link className="min-h-11 content-center rounded-lg px-2 underline-offset-4 hover:text-sky-deep hover:underline" to="/family-safety">For families</Link>
      </nav>
    </footer>
  );
}
