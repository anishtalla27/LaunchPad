import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CircleDollarSign,
  Divide,
  Edit3,
  FlaskConical,
  Package,
  PieChart,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import type { VariableCostCategory, VariableCostItem } from "@/context/AppStateContext";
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
  formatMoney,
  isVariableCostComplete,
  variableCostPerProduct,
} from "@/lib/pricing-math";
import { saleUnitLabels } from "@/lib/product-type";

const CATEGORY_OPTIONS: Array<{ value: VariableCostCategory; label: string }> = [
  { value: "Materials", label: "Materials" },
  { value: "Ingredients", label: "Ingredients" },
  { value: "Packaging", label: "Packaging" },
  { value: "Labor", label: "Direct labor" },
  { value: "Other", label: "Other" },
];

function VariableCostEditor({
  item,
  serviceMode,
  onUpdate,
  onDone,
  onDelete,
}: {
  item: VariableCostItem;
  serviceMode: boolean;
  onUpdate: (updates: Partial<VariableCostItem>) => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const [touched, setTouched] = useState({
    name: false,
    pricePerPack: false,
    unitsPerPack: false,
    unitsPerProduct: false,
  });
  const complete = isVariableCostComplete(item);
  const unitCost = variableCostPerProduct(item);
  const nameError = touched.name && !item.name.trim();
  const priceError = touched.pricePerPack && (item.pricePerPack === "" || Number(item.pricePerPack) <= 0);
  const packError = touched.unitsPerPack && (item.unitsPerPack === "" || Number(item.unitsPerPack) <= 0);
  const usedError = touched.unitsPerProduct && (item.unitsPerProduct === "" || Number(item.unitsPerProduct) <= 0);

  const updateNumber = (
    field: "pricePerPack" | "unitsPerPack" | "unitsPerProduct",
    raw: string
  ) => {
    if (!raw) return onUpdate({ [field]: "" });
    const value = Number(raw);
    if (Number.isFinite(value)) onUpdate({ [field]: Math.max(0, value) });
  };

  return (
    <StitchCard className="p-5 sm:p-7">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-deep">{serviceMode ? "Service input details" : "Material details"}</p>
          <h2 className="mt-1 text-2xl font-extrabold text-navy">
            {item.name.trim() ? "Edit cost input" : "Add cost input"}
          </h2>
        </div>
        <button type="button" onClick={onDelete} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-danger transition hover:bg-danger-soft active:scale-[0.98]">
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className={stitchLabelClass}>Input name</label>
          <input
            autoFocus
            className={stitchInputClass}
            value={item.name}
            placeholder={serviceMode ? "e.g. Travel, booking fee, helper time" : "e.g. Batteries, Fabric, Flour"}
            onChange={(event) => onUpdate({ name: event.target.value })}
            onBlur={() => setTouched((current) => ({ ...current, name: true }))}
            aria-invalid={nameError}
          />
          {nameError && <p className="mt-2 text-xs font-bold text-danger">Add a name for this input.</p>}
        </div>

        <div>
          <label className={stitchLabelClass}>Category</label>
          <select className={stitchInputClass} value={item.category} onChange={(event) => onUpdate({ category: event.target.value as VariableCostCategory })}>
            {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>

      <div className="my-6 h-px bg-muted-line" />

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <label className={stitchLabelClass}>{serviceMode ? "Total input cost" : "Price per pack"}</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted">$</span>
            <input
              className={`${stitchInputClass} pl-8`}
              type="number"
              min="0"
              step="any"
              value={item.pricePerPack}
              placeholder="0.00"
              onChange={(event) => updateNumber("pricePerPack", event.target.value)}
              onBlur={() => {
                setTouched((current) => ({ ...current, pricePerPack: true }));
                if (item.pricePerPack !== "") onUpdate({ pricePerPack: Number(Number(item.pricePerPack).toFixed(2)) });
              }}
              aria-invalid={priceError}
            />
          </div>
          {priceError && <p className="mt-2 text-xs font-bold text-danger">Enter a price above $0.00.</p>}
        </div>

        <div>
          <label className={stitchLabelClass}>{serviceMode ? "Sessions covered" : "Units in pack"}</label>
          <input
            className={stitchInputClass}
            type="number"
            min="0"
            step="any"
            value={item.unitsPerPack}
            placeholder="e.g. 100"
            onChange={(event) => updateNumber("unitsPerPack", event.target.value)}
            onBlur={() => setTouched((current) => ({ ...current, unitsPerPack: true }))}
            aria-invalid={packError}
          />
          {packError && <p className="mt-2 text-xs font-bold text-danger">{serviceMode ? "Enter how many sessions this cost covers." : "Enter how many units are in the pack."}</p>}
        </div>

        <div>
          <label className={stitchLabelClass}>{serviceMode ? "Used per session" : "Used per product"}</label>
          <input
            className={`${stitchInputClass} border-sky bg-aqua-faint`}
            type="number"
            min="0"
            step="any"
            value={item.unitsPerProduct}
            placeholder="e.g. 2"
            onChange={(event) => updateNumber("unitsPerProduct", event.target.value)}
            onBlur={() => setTouched((current) => ({ ...current, unitsPerProduct: true }))}
            aria-invalid={usedError}
          />
          {usedError && <p className="mt-2 text-xs font-bold text-danger">{serviceMode ? "Enter how much one session uses." : "Enter how many units one product uses."}</p>}
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-4 rounded-2xl border-2 border-coral/20 bg-coral-softer p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-coral-dark text-white">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-muted">{serviceMode ? "Estimated session cost" : "Estimated unit cost"}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-coral-dark">${formatMoney(unitCost)}</p>
          </div>
        </div>
        {complete && (
          <p className="break-words text-sm font-bold text-muted">
            (${formatMoney(Number(item.pricePerPack))} ÷ {item.unitsPerPack}) × {item.unitsPerProduct}
          </p>
        )}
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 border-t border-muted-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-semibold text-muted">
          {complete ? "This input is ready for the total." : "Complete all four required fields to save this input."}
        </p>
        <button
          type="button"
          disabled={!complete}
          onClick={() => {
            setTouched({ name: true, pricePerPack: true, unitsPerPack: true, unitsPerProduct: true });
            if (complete) onDone();
          }}
          className={stitchPrimaryButtonClass}
        >
          <Save className="h-4 w-4" /> Done - save input
        </button>
      </div>
    </StitchCard>
  );
}

export default function VariableCostsPage() {
  const navigate = useNavigate();
  const { state, addVariableCost, updateVariableCost, deleteVariableCost, updateProductInfo } = useAppState();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [deleteCandidateId, setDeleteCandidateId] = useState<string | null>(null);
  const [assistantHighlight, setAssistantHighlight] = useState(false);
  const { service: serviceMode } = saleUnitLabels(state.productInfo);

  const activeItem = state.variableCosts.find((item) => item.id === activeId) ?? null;
  const completeItems = state.variableCosts.filter(isVariableCostComplete);
  const total = completeItems.reduce((sum, item) => sum + variableCostPerProduct(item), 0);
  const canProceed = state.variableCosts.every(isVariableCostComplete);
  const deleteCandidate = state.variableCosts.find((item) => item.id === deleteCandidateId) ?? null;
  const breakdown = useMemo(
    () => completeItems.map((item) => ({ item, cost: variableCostPerProduct(item), pct: total > 0 ? (variableCostPerProduct(item) / total) * 100 : 0 })),
    [completeItems, total]
  );

  useEffect(() => {
    const handleStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string }>).detail;
      if (detail?.section !== "variableCosts") return;
      setAssistantHighlight(true);
      window.setTimeout(() => setAssistantHighlight(false), 1000);
    };
    window.addEventListener("launchpad-state-changed", handleStateChange);
    return () => window.removeEventListener("launchpad-state-changed", handleStateChange);
  }, []);

  const startNew = () => {
    const id = addVariableCost();
    setActiveId(id);
    window.requestAnimationFrame(() => document.getElementById("variable-cost-editor")?.scrollIntoView({ behavior: "smooth" }));
  };

  return (
    <SetupWorkspaceShell activePage="variable">
      <main id="main-content" className="assistant-clearance transition-[padding] mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex rounded-full bg-sky-deep px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-white">Step 3 of 5</p>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight text-navy sm:text-4xl">
              {state.journeyMode === "improve" ? "Review what each product uses" : "Variable costs"}
              <HelpTooltip term="Variable costs" />
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
              {serviceMode ? "Record every fee, travel cost, helper cost, or paid input used to deliver one service session." : "Record every material, ingredient, package, or paid input used to make exactly one product."}
            </p>
          </div>
          <SaveStatus className="m-0 rounded-full border border-sky-soft bg-white px-4 py-2 text-left" />
        </header>

        <section className="mt-6 rounded-2xl border border-sky-soft bg-white p-5 shadow-card" aria-labelledby="offering-type-heading">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem] sm:items-end">
            <div>
              <h2 id="offering-type-heading" className="text-lg font-extrabold text-navy">What are you selling?</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">Choose the type so LaunchPad uses the right words for costs, pricing, and results. This does not change your math.</p>
            </div>
            <label className={stitchLabelClass}>
              Product or service
              <select
                value={/^service$/i.test(state.productInfo.category.trim()) ? "service" : "product"}
                onChange={(event) => updateProductInfo({ category: event.target.value === "service" ? "Service" : "Physical Product" })}
                className={`${stitchInputClass} mt-1 w-full`}
              >
                <option value="product">Physical product</option>
                <option value="service">Service</option>
              </select>
            </label>
          </div>
        </section>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(19rem,0.85fr)]">
          <div className="min-w-0 space-y-6">
            <div id="variable-cost-editor" className={assistantHighlight ? "launchpad-agent-highlight rounded-3xl" : ""}>
              {activeItem ? (
                <VariableCostEditor
                  key={activeItem.id}
                  item={activeItem}
                  serviceMode={serviceMode}
                  onUpdate={(updates) => updateVariableCost(activeItem.id, updates)}
                  onDone={() => setActiveId(null)}
                  onDelete={() => setDeleteCandidateId(activeItem.id)}
                />
              ) : (
                <StitchCard className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-deep">{serviceMode ? "Add a service input" : "Add material or input"}</p>
                    <h2 className="mt-1 text-2xl font-extrabold text-navy">Calculate one input at a time</h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{serviceMode ? "LaunchPad will turn each paid input into a cost for one service session." : "LaunchPad will turn pack prices into a cost for one product."}</p>
                  </div>
                  <button type="button" onClick={startNew} className={stitchPrimaryButtonClass}>
                    <Plus className="h-4 w-4" /> Add input
                  </button>
                </StitchCard>
              )}
            </div>

            <StitchCard className="p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-extrabold text-navy">Current inputs</h2>
                <span className="rounded-full bg-aqua px-3 py-1 text-xs font-extrabold text-sky-ink">
                  {state.variableCosts.length} {state.variableCosts.length === 1 ? "item" : "items"}
                </span>
              </div>

              {state.variableCosts.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-sky-soft bg-aqua-faint px-5 py-8 text-center">
                  <p className="font-bold text-ink">{serviceMode ? "No per-session inputs added." : "No per-product inputs added."}</p>
                  <p className="mt-1 text-sm text-muted">Service businesses sometimes have no variable costs.</p>
                  <button type="button" onClick={() => navigate("/setup/pricing")} className="mt-4 text-sm font-extrabold text-coral-dark underline-offset-4 hover:underline">
                    I have no variable costs. Skip this step
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {state.variableCosts.map((item, index) => {
                    const complete = isVariableCostComplete(item);
                    return (
                      <article key={item.id} className={`grid gap-4 rounded-2xl border p-4 transition sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center ${activeId === item.id ? "border-sky bg-aqua-faint" : "border-[#E7D6D0] bg-[#FCF8FB] hover:border-sky"}`}>
                        <div className={`flex h-11 w-11 items-center justify-center rounded-full ${index % 2 === 0 ? "bg-sky-deep text-white" : "bg-navy text-white"}`}>
                          <Package className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="break-words text-base font-extrabold text-ink">{item.name || "Incomplete input"}</h3>
                          <p className="mt-1 break-words text-xs font-semibold text-muted">
                            {item.pricePerPack !== "" && item.unitsPerPack !== "" ? `$${formatMoney(Number(item.pricePerPack))} ÷ ${item.unitsPerPack}` : item.category}
                            {item.unitsPerProduct !== "" ? ` × ${item.unitsPerProduct} ${serviceMode ? "per session" : "used"}` : ""}
                          </p>
                          {!complete && <p className="mt-1 text-xs font-bold text-danger">Finish this input before continuing.</p>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                          <p className="mr-1 text-lg font-extrabold tabular-nums text-coral-dark">${formatMoney(variableCostPerProduct(item))}</p>
                          <button type="button" onClick={() => setActiveId(item.id)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-navy transition hover:bg-aqua" aria-label={`Edit ${item.name || "input"}`}>
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setDeleteCandidateId(item.id)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-danger transition hover:bg-danger-soft" aria-label={`Delete ${item.name || "input"}`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {state.variableCosts.length > 0 && !activeItem && (
                <button type="button" onClick={startNew} className={`${stitchSecondaryButtonClass} mt-5 w-full`}>
                  <Plus className="h-4 w-4" /> Add another input
                </button>
              )}
            </StitchCard>
          </div>

          <aside className="min-w-0 space-y-5">
            <div className="rounded-3xl bg-gradient-to-br from-sky-deep to-navy p-6 text-white shadow-[0_14px_34px_rgba(47,48,69,0.16)]">
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-white/75">{serviceMode ? "Total cost per session" : "Total cost per product"}</p>
              <p className="mt-3 break-words text-4xl font-extrabold tabular-nums">${formatMoney(total)}</p>
              <p className="mt-2 text-sm font-semibold text-white/75">{serviceMode ? "Applied to every service session you plan to deliver." : "Added to every product you plan to sell."}</p>
            </div>

            <StitchCard className="p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-sky-deep" />
                <h2 className="text-xl font-extrabold text-navy">How we calculate this</h2>
              </div>
              <div className="mt-5 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 text-center">
                <div className="rounded-xl bg-coral-softer p-3"><CircleDollarSign className="mx-auto h-5 w-5 text-coral-dark" /><p className="mt-1 text-[10px] font-bold text-muted">{serviceMode ? "Total input cost" : "Pack price"}</p></div>
                <Divide className="h-4 w-4 text-muted" />
                <div className="rounded-xl bg-aqua p-3"><Package className="mx-auto h-5 w-5 text-sky-deep" /><p className="mt-1 text-[10px] font-bold text-muted">{serviceMode ? "Sessions covered" : "Pack units"}</p></div>
                <span className="font-extrabold text-muted">×</span>
                <div className="rounded-xl bg-coral-softer p-3"><ShoppingBag className="mx-auto h-5 w-5 text-coral-dark" /><p className="mt-1 text-[10px] font-bold text-muted">{serviceMode ? "Used per session" : "Amount used"}</p></div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-muted">{serviceMode ? "We divide the total input cost by the sessions it covers, then multiply by the amount used for one session." : "We find the price of one pack unit, then multiply it by the amount one product uses."}</p>
            </StitchCard>

            {breakdown.length > 0 && (
              <StitchCard className="p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <PieChart className="h-5 w-5 text-sky-deep" />
                  <h2 className="text-xl font-extrabold text-navy">Cost breakdown</h2>
                </div>
                <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-aqua">
                  {breakdown.map(({ item, pct }, index) => (
                    <span key={item.id} style={{ width: `${pct}%` }} className={index % 3 === 0 ? "bg-sky-deep" : index % 3 === 1 ? "bg-coral" : "bg-navy"} />
                  ))}
                </div>
                <div className="mt-4 space-y-3">
                  {breakdown.map(({ item, cost, pct }, index) => (
                    <div key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 text-sm">
                      <span className={`mt-1 h-2.5 w-2.5 rounded-full ${index % 3 === 0 ? "bg-sky-deep" : index % 3 === 1 ? "bg-coral" : "bg-navy"}`} />
                      <span className="break-words font-semibold text-muted">{item.name}</span>
                      <span className="font-extrabold tabular-nums text-ink">{pct.toFixed(0)}% · ${formatMoney(cost)}</span>
                    </div>
                  ))}
                </div>
              </StitchCard>
            )}
          </aside>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-[#E7D6D0] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => navigate("/setup/costs")} className={stitchSecondaryButtonClass}>
            <ArrowLeft className="h-4 w-4" /> Back to fixed costs
          </button>
          <button type="button" onClick={() => canProceed && navigate("/setup/pricing")} disabled={!canProceed} className={stitchPrimaryButtonClass}>
            Next: pricing <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </main>

      {deleteCandidate && (
        <DeleteConfirmDialog
          itemName={deleteCandidate.name}
          itemType="variable cost"
          onCancel={() => setDeleteCandidateId(null)}
          onConfirm={() => {
            deleteVariableCost(deleteCandidate.id);
            if (activeId === deleteCandidate.id) setActiveId(null);
            setDeleteCandidateId(null);
          }}
        />
      )}
    </SetupWorkspaceShell>
  );
}
