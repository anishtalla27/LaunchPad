import type { ReactNode } from "react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Settings } from "lucide-react";
import { SetupAssistantTrigger } from "@/components/ui/setup-assistant-trigger";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useAppState } from "@/context/AppStateContext";
import { isFixedCostComplete, isVariableCostComplete } from "@/lib/pricing-math";

export type SetupWorkspacePage = "fixed" | "variable" | "pricing" | "lab";

const SETUP_TABS: Array<{
  id: SetupWorkspacePage;
  label: string;
  shortLabel: string;
  route: string;
}> = [
  { id: "fixed", label: "Fixed Costs", shortLabel: "Fixed", route: "/setup/costs" },
  { id: "variable", label: "Variable Costs", shortLabel: "Variable", route: "/setup/variable-costs" },
  { id: "pricing", label: "Pricing", shortLabel: "Pricing", route: "/setup/pricing" },
  { id: "lab", label: "Pricing Lab", shortLabel: "Lab", route: "/setup/pricing-lab" },
];

export function SetupWorkspaceShell({
  activePage,
  children,
}: {
  activePage: SetupWorkspacePage;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { state } = useAppState();
  const fixedReady = state.fixedCosts.every(isFixedCostComplete);
  const variableReady = state.variableCosts.every(isVariableCostComplete);

  const canOpen = (page: SetupWorkspacePage) => {
    if (page === "fixed") return true;
    if (page === "variable") return fixedReady;
    return fixedReady && variableReady;
  };

  return (
    <div className="min-h-[100dvh] bg-[#FCF8FB] text-ink launchpad-fade-in">
      <header className="sticky top-0 z-30 border-b border-[#E7D6D0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="min-h-11 shrink-0 rounded-xl px-1 transition active:scale-[0.98]"
            aria-label="LaunchPad home"
          >
            <BrandLogo className="h-10 w-auto" />
          </button>

          <nav className="hidden h-16 items-stretch md:flex" aria-label="Pricing setup">
            {SETUP_TABS.map((tab) => {
              const active = tab.id === activePage;
              const enabled = canOpen(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => enabled && navigate(tab.route)}
                  aria-current={active ? "page" : undefined}
                  aria-disabled={!enabled}
                  title={!enabled ? "Finish the incomplete cost entry first" : undefined}
                  className={`relative min-h-11 px-4 text-sm font-bold transition-colors ${
                    active
                      ? "text-coral-dark"
                      : enabled
                        ? "text-muted hover:text-coral-dark"
                        : "cursor-not-allowed text-muted-soft/55"
                  }`}
                >
                  {tab.label}
                  {active && <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-coral" />}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center">
            <SetupAssistantTrigger className="md:hidden" />
            <Link
              to="/settings"
              state={{ returnTo: `${location.pathname}${location.search}`, returnLabel: "setup" }}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-navy transition hover:bg-aqua active:scale-[0.98]"
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </Link>
          </div>
        </div>

        <nav className="grid grid-cols-4 border-t border-sky-soft bg-white md:hidden" aria-label="Pricing setup">
          {SETUP_TABS.map((tab) => {
            const active = tab.id === activePage;
            const enabled = canOpen(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => enabled && navigate(tab.route)}
                aria-current={active ? "page" : undefined}
                aria-disabled={!enabled}
                aria-label={tab.label}
                className={`min-h-12 border-b-[3px] px-1 text-[11px] font-extrabold leading-tight transition-colors ${
                  active
                    ? "border-coral text-coral-dark"
                    : enabled
                      ? "border-transparent text-muted"
                      : "cursor-not-allowed border-transparent text-muted-soft/50"
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </nav>
      </header>
      {children}
    </div>
  );
}

export interface WorkspaceSectionLink {
  id: string;
  label: string;
  icon: LucideIcon;
}

export function WorkspaceSectionNav({
  productName,
  links,
}: {
  productName: string;
  links: WorkspaceSectionLink[];
}) {
  const [activeId, setActiveId] = useState(links[0]?.id ?? "");

  const goToSection = (id: string) => {
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <aside className="hidden w-64 shrink-0 border-r border-[#E7D6D0] bg-[#F6F3F5] px-5 py-8 lg:block">
      <div className="sticky top-24">
        <div className="mb-8 min-w-0">
          <p className="break-words text-xl font-extrabold text-navy">
            {productName || "Your product"}
          </p>
          <p className="mt-1 text-sm font-medium text-muted">Setup phase</p>
        </div>
        <nav className="space-y-2" aria-label="Page sections">
          {links.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => goToSection(id)}
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold transition active:scale-[0.98] ${
                  activeId === id
                  ? "bg-sky-deep text-white shadow-sm"
                  : "text-muted hover:bg-white hover:text-navy"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}

export function StitchCard({
  id,
  children,
  className = "",
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`rounded-3xl border border-[#E7D6D0] bg-white shadow-[0_10px_30px_rgba(47,48,69,0.06)] ${className}`}>
      {children}
    </section>
  );
}

export const stitchInputClass =
  "min-h-12 w-full rounded-xl border-2 border-[#DEC0B7] bg-white px-4 text-base font-semibold text-ink outline-none transition placeholder:text-muted-soft focus:border-sky focus:ring-0";

export const stitchLabelClass = "mb-2 block text-sm font-bold text-ink";

export const stitchPrimaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-coral-dark px-6 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-coral-deeper active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45";

export const stitchSecondaryButtonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-[#DEC0B7] bg-white px-6 py-2.5 text-sm font-extrabold text-ink transition hover:bg-aqua active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45";
