import { useNavigate } from "react-router-dom";
import { Compass, ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div
      className="flex min-h-[100dvh] flex-col launchpad-fade-in md:min-h-screen"
      style={{
        background:
          "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)",
      }}
    >
      <header className="flex items-center justify-center border-b border-sky-soft bg-white px-6 py-4">
        <BrandLogo className="h-12 w-auto" />
      </header>

      <main id="main-content" className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <div className="relative">
          <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-navy text-sky shadow-lift motion-safe:animate-pop">
            <Compass className="h-10 w-10" />
          </span>
          <span aria-hidden="true" className="absolute -right-3 -top-2 text-lg text-coral motion-safe:animate-sparkle">✦</span>
        </div>

        <p className="mt-6 font-display text-6xl font-bold tabular-nums text-ink">404</p>
        <h1 className="mt-2 text-2xl font-extrabold text-ink">This page took a wrong turn</h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
          The page you were looking for isn't here. Let's get you back to building your business.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-coral-dark px-6 py-3 text-sm font-extrabold text-white shadow-coral transition hover:bg-coral-deeper active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </button>
          <button
            type="button"
            onClick={() => navigate("/tracker?tab=products")}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-sky-soft bg-white px-6 py-3 text-sm font-bold text-ink transition hover:bg-aqua active:scale-[0.98]"
          >
            View my products
          </button>
        </div>
      </main>
    </div>
  );
}
