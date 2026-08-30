import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Building2,
  CalendarClock,
  Edit3,
  Package,
  Plus,
  ReceiptText,
  Save,
  Trash2,
  Wrench,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import type { FixedCostCategory, FixedCostItem } from "@/context/AppStateContext";
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { SaveStatus } from "@/components/ui/save-status";
import {
  SetupWorkspaceShell,
  StitchCard,
  stitchInputClass,
  stitchLabelClass,
  stitchPrimaryButtonClass,
  stitchSecondaryButtonClass,
} from "@/components/ui/setup-workspace-shell";
import {
  fixedMonthlyCost,
  formatMoney,
  isFixedCostComplete,
} from "@/lib/pricing-math";

const MONTHS_OF_USE_MAX = 120;

const CATEGORY_OPTIONS: Array<{
  value: FixedCostCategory;
  label: string;
}> = [
  { value: "Equipment", label: "Equipment & tech" },
  { value: "Facility Rental", label: "Facility rental" },
  { value: "Instructor Fee", label: "Instructor fee" },
  { value: "Rent", label: "Rent" },
  { value: "Supplies", label: "Supplies" },
  { value: "Packaging", label: "Packaging" },
  { value: "Other", label: "Other" },
];

function categoryIcon(category: FixedCostCategory) {
  if (category === "Equipment") return Wrench;
  if (category === "Rent" || category === "Facility Rental") return Building2;
  if (category === "Packaging") return Package;
  if (category === "Supplies") return Boxes;
  return ReceiptText;
}

function FixedCostEditor({
  item,
  onUpdate,
  onDone,
  onDelete,
}: {
  item: FixedCostItem;
  onUpdate: (updates: Partial<FixedCostItem>) => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [touched, setTouched] = useState({
    name: false,
    totalCost: false,
    monthsOfUse: false,
  });
  const complete = isFixedCostComplete(item);
  const monthly = fixedMonthlyCost(item);
  const nameError = touched.name && !item.name.trim();
  const costError = touched.totalCost && (item.totalCost === "" || Number(item.totalCost) <= 0);
  const monthsError =
    item.type === "one-time" &&
    touched.monthsOfUse &&
    (item.monthsOfUse === "" || Number(item.monthsOfUse) <= 0);

  const revealErrors = () => {
    setTouched({ name: true, totalCost: true, monthsOfUse: true });
    if (complete) onDone();
  };

  return (
    <StitchCard className="p-5 sm:p-7">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-coral-dark">
            Expense details
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-navy">
            {item.name.trim() ? "Edit fixed cost" : "New expense entry"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-danger transition hover:bg-danger-soft active:scale-[0.98]"
        >
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={stitchLabelClass}>Expense name</label>
          <input
            autoFocus
            className={stitchInputClass}
            value={item.name}
            placeholder="e.g. Sewing machine"
            onChange={(event) => onUpdate({ name: event.target.value })}
            onBlur={() => setTouched((current) => ({ ...current, name: true }))}
            aria-invalid={nameError}
          />
          {nameError && <p className="mt-2 text-xs font-bold text-danger">Add a name for this cost.</p>}
        </div>

        <div>
          <label className={stitchLabelClass}>Category</label>
          <select
            className={stitchInputClass}
            value={item.category}
            onChange={(event) => onUpdate({ category: event.target.value as FixedCostCategory })}
          >
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={stitchLabelClass}>Total cost</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted">$</span>
            <input
              className={`${stitchInputClass} pl-8`}
              type="number"
              min="0"
              step="0.01"
              value={item.totalCost}
              placeholder="0.00"
              onChange={(event) => {
                if (!event.target.value) return onUpdate({ totalCost: "" });
                const value = Number(event.target.value);
                if (Number.isFinite(value)) onUpdate({ totalCost: Math.max(0, value) });
              }}
              onBlur={() => {
                setTouched((current) => ({ ...current, totalCost: true }));
                if (item.totalCost !== "") onUpdate({ totalCost: Number(Number(item.totalCost).toFixed(2)) });
              }}
              aria-invalid={costError}
            />
          </div>
          {costError && <p className="mt-2 text-xs font-bold text-danger">Enter a cost above $0.00.</p>}
        </div>

        <div>
          <label className={stitchLabelClass}>Frequency</label>
          <select
            className={stitchInputClass}
            value={item.type}
            onChange={(event) => {
              const type = event.target.value as FixedCostItem["type"];
              onUpdate({ type, monthsOfUse: type === "monthly" ? "" : item.monthsOfUse });
            }}
          >
            <option value="one-time">One-time purchase</option>
            <option value="monthly">Monthly recurring</option>
          </select>
        </div>
      </div>

      {item.type === "one-time" && (
        <div className="mt-5 rounded-2xl bg-aqua-faint p-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <label className={stitchLabelClass}>Useful life in months</label>
              <input
                className={stitchInputClass}
                type="number"
                min="1"
                max={MONTHS_OF_USE_MAX}
                step="1"
                value={item.monthsOfUse}
                placeholder="12"
                onChange={(event) => {
                  if (!event.target.value) return onUpdate({ monthsOfUse: "" });
                  const value = Number(event.target.value);
                  if (Number.isFinite(value)) {
                    onUpdate({ monthsOfUse: Math.min(MONTHS_OF_USE_MAX, Math.max(0, Math.round(value))) });
                  }
                }}
                onBlur={() => setTouched((current) => ({ ...current, monthsOfUse: true }))}
                aria-invalid={monthsError}
              />
              <input
                className="launchpad-range mt-3 w-full"
                type="range"
                min="1"
                max={MONTHS_OF_USE_MAX}
                step="1"
                value={item.monthsOfUse === "" ? 1 : Math.min(MONTHS_OF_USE_MAX, Math.max(1, Number(item.monthsOfUse)))}
                onChange={(event) => onUpdate({ monthsOfUse: Math.round(Number(event.target.value)) })}
                aria-label="Months of use slider"
              />
              <div className="mt-1 flex justify-between text-xs font-semibold text-muted">
                <span>1 month</span><span>{MONTHS_OF_USE_MAX} months</span>
              </div>
              {monthsError ? (
                <p className="mt-2 text-xs font-bold text-danger">Enter at least one month.</p>
              ) : (
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  LaunchPad spreads a one-time purchase evenly across the months you expect to use it.
                </p>
              )}
            </div>
            <div className="min-w-40 rounded-2xl border border-sky-soft bg-white px-4 py-3">
              <p className="text-xs font-bold text-muted">Monthly portion</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-sky-deep">
                ${formatMoney(monthly)}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-muted-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-semibold text-muted">
          {complete ? "This entry is ready to use in your pricing." : "Complete the required fields to save this entry."}
        </p>
        <button type="button" onClick={revealErrors} disabled={!complete} className={stitchPrimaryButtonClass}>
          <Save className="h-4 w-4" /> Done - save cost
        </button>
      </div>
    </StitchCard>
  );
}

export default function FixedCostsPage() {
  const navigate = useNavigate();
  const { state, addFixedCost, updateFixedCost, deleteFixedCost } = useAppState();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [deleteCandidateId, setDeleteCandidateId] = useState<string | null>(null);
  const [assistantHighlight, setAssistantHighlight] = useState(false);

  const activeItem = state.fixedCosts.find((item) => item.id === activeId) ?? null;
  const total = state.fixedCosts.reduce((sum, item) => sum + fixedMonthlyCost(item), 0);
  const completeItems = state.fixedCosts.filter(isFixedCostComplete);
  const canProceed = state.fixedCosts.every(isFixedCostComplete);
  const largest = useMemo(
    () => [...completeItems].sort((a, b) => fixedMonthlyCost(b) - fixedMonthlyCost(a))[0] ?? null,
    [completeItems]
  );
  const deleteCandidate = state.fixedCosts.find((item) => item.id === deleteCandidateId) ?? null;

  useEffect(() => {
    const handleStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string }>).detail;
      if (detail?.section !== "fixedCosts") return;
      setAssistantHighlight(true);
      window.setTimeout(() => setAssistantHighlight(false), 1000);
    };
    window.addEventListener("launchpad-state-changed", handleStateChange);
    return () => window.removeEventListener("launchpad-state-changed", handleStateChange);
  }, []);

  const startNew = () => {
    const id = addFixedCost();
    setActiveId(id);
    window.requestAnimationFrame(() => document.getElementById("fixed-cost-editor")?.scrollIntoView({ behavior: "smooth" }));
  };

  return (
    <SetupWorkspaceShell activePage="fixed">
      <main id="main-content" className="assistant-clearance transition-[padding] mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,0.9fr)] lg:gap-10">
          <div className="min-w-0 space-y-8">
            <header>
              <p className="inline-flex rounded-full bg-sky-deep px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-white">
                Step 2 of 5
              </p>
              <h1 className="mt-5 text-3xl font-extrabold leading-tight text-navy sm:text-4xl">
                {state.journeyMode === "improve" ? "Review your fixed costs" : "Identify your fixed costs"}
                <HelpTooltip term="Fixed costs" />
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
                Record expenses that stay the same regardless of sales, such as equipment, subscriptions, or rent.
              </p>
            </header>

            <div id="fixed-cost-editor" className={assistantHighlight ? "launchpad-agent-highlight rounded-3xl" : ""}>
              {activeItem ? (
                <FixedCostEditor
                  key={activeItem.id}
                  item={activeItem}
                  onUpdate={(updates) => updateFixedCost(activeItem.id, updates)}
                  onDone={() => setActiveId(null)}
                  onDelete={() => setDeleteCandidateId(activeItem.id)}
                />
              ) : (
                <StitchCard className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-coral-dark">New expense entry</p>
                    <h2 className="mt-1 text-2xl font-extrabold text-navy">Add a fixed cost</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">Enter one cost at a time. You can edit every entry later.</p>
                  </div>
                  <button type="button" onClick={startNew} className={stitchPrimaryButtonClass}>
                    <Plus className="h-4 w-4" /> Add fixed cost
                  </button>
                </StitchCard>
              )}
            </div>

            <StitchCard className="p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ReceiptText className="h-5 w-5 text-coral-dark" />
                  <h2 className="text-2xl font-extrabold text-navy">Recorded expenses</h2>
                </div>
                <span className="rounded-full bg-aqua px-3 py-1 text-xs font-extrabold text-sky-ink">
                  {state.fixedCosts.length} {state.fixedCosts.length === 1 ? "item" : "items"}
                </span>
              </div>

              {state.fixedCosts.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-sky-soft bg-aqua-faint px-5 py-8 text-center">
                  <p className="font-bold text-ink">No fixed costs added.</p>
                  <p className="mt-1 text-sm text-muted">That is okay for a business with no regular overhead.</p>
                  <button type="button" onClick={() => navigate("/setup/variable-costs")} className="mt-4 text-sm font-extrabold text-coral-dark underline-offset-4 hover:underline">
                    I have no fixed costs. Skip this step
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {state.fixedCosts.map((item) => {
                    const Icon = categoryIcon(item.category);
                    const complete = isFixedCostComplete(item);
                    return (
                      <article key={item.id} className={`grid gap-4 rounded-2xl border p-4 transition sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center ${activeId === item.id ? "border-sky bg-aqua-faint" : "border-[#E7D6D0] bg-[#FCF8FB] hover:border-sky"}`}>
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-sky-deep text-white">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-extrabold text-ink">{item.name || "Incomplete expense"}</h3>
                          <p className="mt-1 break-words text-xs font-semibold text-muted">
                            {item.category} · {item.type === "monthly" ? "Monthly" : `One-time${item.monthsOfUse ? ` · ${item.monthsOfUse} months` : ""}`}
                          </p>
                          {!complete && <p className="mt-1 text-xs font-bold text-danger">Finish this entry before continuing.</p>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <div className="mr-1 sm:text-right">
                            <p className="text-lg font-extrabold tabular-nums text-coral-dark">${formatMoney(fixedMonthlyCost(item))}/mo</p>
                            {item.totalCost !== "" && <p className="text-xs font-semibold text-muted">${formatMoney(Number(item.totalCost))} total</p>}
                          </div>
                          <button type="button" onClick={() => setActiveId(item.id)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-navy transition hover:bg-aqua" aria-label="Edit" title={`Edit ${item.name || "fixed cost"}`}>
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setDeleteCandidateId(item.id)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-danger transition hover:bg-danger-soft" aria-label={`Delete ${item.name || "fixed cost"}`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {state.fixedCosts.length > 0 && !activeItem && (
                <button type="button" onClick={startNew} className={`${stitchSecondaryButtonClass} mt-5 w-full`}>
                  <Plus className="h-4 w-4" /> Add another fixed cost
                </button>
              )}
            </StitchCard>
          </div>

          <aside className="min-w-0 lg:pt-[7.5rem]">
            <StitchCard className="sticky top-24 overflow-hidden p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-coral-dark" />
                <h2 className="text-xl font-extrabold text-navy">Live summary</h2>
              </div>
              <p className="mt-1 text-sm text-muted">Your monthly business baseline</p>

              <div className="mt-5 rounded-2xl bg-coral-dark px-5 py-6 text-white">
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-white">Total monthly fixed costs</p>
                <p className="mt-2 break-words text-4xl font-extrabold tabular-nums">${formatMoney(total)}</p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-aqua-faint p-4">
                  <p className="text-xs font-bold text-muted">Total items</p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums text-sky-deep">{completeItems.length}</p>
                </div>
                <div className="min-w-0 rounded-2xl bg-aqua-faint p-4">
                  <p className="text-xs font-bold text-muted">Largest expense</p>
                  <p className="mt-1 break-words text-sm font-extrabold text-ink">{largest?.name || "None yet"}</p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-sky-deep px-5 py-5 text-white">
                <Boxes className="h-6 w-6" />
                <p className="mt-3 text-sm font-bold leading-relaxed">
                  One-time purchases are spread over their useful life so your monthly plan stays realistic.
                </p>
              </div>
            </StitchCard>
          </aside>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[#E7D6D0] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => navigate("/setup")} className={stitchSecondaryButtonClass}>
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <button type="button" onClick={() => canProceed && navigate("/setup/variable-costs")} disabled={!canProceed} className={stitchPrimaryButtonClass}>
              Next: variable costs <ArrowRight className="h-4 w-4" />
            </button>
            <SaveStatus className="m-0 text-right" />
          </div>
        </div>
      </main>

      {deleteCandidate && (
        <DeleteConfirmDialog
          itemName={deleteCandidate.name}
          itemType="fixed cost"
          onCancel={() => setDeleteCandidateId(null)}
          onConfirm={() => {
            deleteFixedCost(deleteCandidate.id);
            if (activeId === deleteCandidate.id) setActiveId(null);
            setDeleteCandidateId(null);
          }}
        />
      )}
    </SetupWorkspaceShell>
  );
}
