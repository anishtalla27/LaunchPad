import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  BadgeDollarSign,
  CheckCircle2,
  Circle,
  FlaskConical,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { SaveStatus } from "@/components/ui/save-status";
import {
  SetupWorkspaceShell,
  StitchCard,
  stitchInputClass,
  stitchPrimaryButtonClass,
  stitchSecondaryButtonClass,
} from "@/components/ui/setup-workspace-shell";
import { calculatePricingMetrics, formatMoney } from "@/lib/pricing-math";
import { signedMoneyText } from "@/lib/format";
import { ADD_COSTS_LABEL, breakEvenLabel, hasRecordedCosts, pricingFeedbackGrade } from "@/lib/results-presentation";
import { saleUnitLabels } from "@/lib/product-type";

const PRICE_STEP = 0.01;
const UNITS_STEP = 1;
export const ADD_SALES_LABEL = "Add a sales goal";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function niceMax(base: number, step: number) {
  const safe = Math.max(step, base);
  const magnitude = 10 ** Math.floor(Math.log10(safe));
  const normalized = safe / magnitude;
  const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return Math.ceil((nice * magnitude) / step) * step;
}

function Slider({
  value,
  min,
  max,
  step,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  onChange: (value: number) => void;
}) {
  return (
    <input
      type="range"
      className="launchpad-range w-full"
      min={min}
      max={Math.max(max, min + step)}
      step={step}
      value={clamp(value, min, Math.max(max, min + step))}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-label={label}
    />
  );
}

function SummaryMetric({
  label,
  value,
  helper,
  tone = "navy",
}: {
  label: string;
  value: string;
  helper: string;
  tone?: "navy" | "coral" | "sky" | "success" | "danger";
}) {
  const color = {
    navy: "text-navy",
    coral: "text-coral-dark",
    sky: "text-sky-deep",
    success: "text-success",
    danger: "text-danger",
  }[tone];
  return (
    <div className="min-w-0 rounded-2xl border border-[#E7D6D0] bg-white p-5">
      <p className="text-sm font-bold text-muted">{label}</p>
      <p className={`mt-2 break-words text-3xl font-extrabold tabular-nums ${color}`}>{value}</p>
      <p className="mt-2 text-xs font-semibold leading-relaxed text-muted">{helper}</p>
    </div>
  );
}

export default function PricingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { state, updatePricing } = useAppState();
  const [touched, setTouched] = useState({ sellingPrice: false, unitsPerMonth: false });
  const [assistantHighlight, setAssistantHighlight] = useState(false);
  const [routeMessage] = useState(() => (location.state as { message?: string } | null)?.message ?? null);
  const metrics = calculatePricingMetrics(state);
  const costsRecorded = hasRecordedCosts(state.fixedCosts, state.variableCosts);
  const recordedCostCount = state.fixedCosts.length + state.variableCosts.length;
  const unitLabels = saleUnitLabels(state.productInfo);
  const serviceMode = unitLabels.service;
  const saleUnit = unitLabels.singular;
  const saleUnits = unitLabels.salesPlural;
  const hasSalesGoal = metrics.unitsPerMonth > 0;

  const canProceed =
    state.pricing.sellingPrice !== "" &&
    Number(state.pricing.sellingPrice) > 0 &&
    state.pricing.unitsPerMonth !== "" &&
    Number(state.pricing.unitsPerMonth) > 0;
  const profitable = hasSalesGoal && metrics.profitPerUnit > 0;
  const belowCost = costsRecorded && hasSalesGoal && metrics.sellingPrice > 0 && metrics.fullCostPerUnit > 0 && metrics.sellingPrice < metrics.fullCostPerUnit;
  const priceError = touched.sellingPrice && (state.pricing.sellingPrice === "" || Number(state.pricing.sellingPrice) <= 0);
  const unitsError = touched.unitsPerMonth && (state.pricing.unitsPerMonth === "" || Number(state.pricing.unitsPerMonth) <= 0);

  const priceMax = useMemo(
    () => niceMax(Math.max(50, costsRecorded ? metrics.variableCostPerUnit * 5 : 0), PRICE_STEP),
    [costsRecorded, metrics.variableCostPerUnit]
  );
  const priceSliderMax = Math.max(priceMax, metrics.sellingPrice);
  const unitsMax = useMemo(
    () => niceMax(Math.max(200, costsRecorded ? (metrics.breakEvenUnits ?? 0) * 3 : 0), UNITS_STEP),
    [costsRecorded, metrics.breakEvenUnits]
  );
  const unitsSliderMax = Math.max(unitsMax, Math.round(metrics.unitsPerMonth) || 1);

  useEffect(() => {
    const handleStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string }>).detail;
      if (detail?.section !== "pricing") return;
      setAssistantHighlight(true);
      window.setTimeout(() => setAssistantHighlight(false), 1000);
    };
    window.addEventListener("launchpad-state-changed", handleStateChange);
    return () => window.removeEventListener("launchpad-state-changed", handleStateChange);
  }, []);

  useEffect(() => {
    if (routeMessage) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, navigate, routeMessage]);

  const healthCopy = !canProceed
    ? "Add a selling price and monthly sales goal to see the full picture."
    : !costsRecorded
      ? "Your profit is only a starting guess until you add the costs you will really pay."
    : belowCost
      ? "This price is below your full cost. You can continue, but each sale currently loses money."
      : metrics.marginPct >= 30
        ? "Your price has a strong profit cushion for surprises and future growth."
        : metrics.marginPct >= 15
          ? "Your price is profitable with a workable margin."
          : profitable
            ? "Your plan makes money, but a small price increase could create more breathing room."
            : "Raise the price, lower costs, or adjust the sales plan to reach profit.";

  return (
    <SetupWorkspaceShell activePage="pricing">
      <div className="mx-auto w-full max-w-[1180px]">
        <main id="main-content" className="assistant-clearance transition-[padding] min-w-0 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
          {routeMessage && <div className="mb-5 rounded-2xl border border-sky-soft bg-white px-4 py-3 text-sm font-bold text-ink">{routeMessage}</div>}
          <header className="mb-8">
            <p className="inline-flex rounded-full bg-sky-deep px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-white">Step 4 of 5</p>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight text-navy sm:text-4xl">
              {state.journeyMode === "improve" ? "Test a new price" : "Set your price"}
              <HelpTooltip term="Pricing" />
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
              Adjust your selling price and expected monthly sales to see how they change profit, margin, and break-even.
            </p>
          </header>

          <section
            aria-labelledby="cost-check-heading"
            className={`mb-6 rounded-3xl border-2 p-5 sm:p-6 ${costsRecorded ? "border-sky-soft bg-aqua-faint" : "border-coral/40 bg-coral-softer"}`}
          >
            <div className="flex items-start gap-3">
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${costsRecorded ? "bg-white text-sky-deep" : "bg-white text-coral-dark"}`}>
                {costsRecorded ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5" aria-hidden="true" />}
              </div>
              <div className="min-w-0">
                <h2 id="cost-check-heading" className="text-xl font-extrabold text-navy">
                  {costsRecorded ? "One last cost check" : "Add costs before trusting profit"}
                </h2>
                <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">
                  {costsRecorded
                    ? `You recorded ${recordedCostCount} cost ${recordedCostCount === 1 ? "item" : "items"}. Check that you included everything you will really pay for.`
                    : "Costs are missing or incomplete. You can test a price, but profit stays hidden until every cost row is finished."}
                </p>
              </div>
            </div>
            <p className="mt-5 text-sm font-extrabold text-ink">Ask yourself whether your business will pay for:</p>
            <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2" aria-label="Costs to think about">
              {["Materials or ingredients", "Packaging and labels", "Payment or selling fees", "Travel, booth, or delivery", "Tools used over time", "Your time or helper costs"].map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm font-semibold leading-relaxed text-ink">
                  <Circle className="mt-1 h-3.5 w-3.5 shrink-0 text-sky-deep" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs font-semibold text-muted">Only add costs your business will actually have.</p>
            <div className="mt-5 flex flex-col gap-3 pr-16 lg:flex-row lg:pr-0">
              <button type="button" onClick={() => navigate("/setup/variable-costs")} className={`${stitchPrimaryButtonClass} whitespace-nowrap`}>
                Review {serviceMode ? "session" : "item"} costs
              </button>
              <button type="button" onClick={() => navigate("/setup/costs")} className={`${stitchSecondaryButtonClass} whitespace-nowrap`}>
                Review business costs
              </button>
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(21rem,0.85fr)]">
            <div className="min-w-0 space-y-6">
              <StitchCard id="pricing-controls" className={`scroll-mt-28 p-5 sm:p-8 ${assistantHighlight ? "launchpad-agent-highlight" : ""}`}>
                <div className="space-y-10">
                  <div>
                    <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <label className="text-xl font-extrabold text-navy">Selling price per {saleUnit}</label>
                        <p className="mt-1 text-sm text-muted">How much will customers pay?</p>
                      </div>
                      <div className={`relative min-w-44 rounded-xl border-2 bg-[#F6F3F5] ${priceError || belowCost ? "border-coral" : "border-coral/55"}`}>
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted">$</span>
                        <input
                          className="min-h-16 w-full bg-transparent py-2 pl-9 pr-4 text-right text-3xl font-extrabold tabular-nums text-coral-dark outline-none"
                          type="number"
                          min="0"
                          step="0.01"
                          value={state.pricing.sellingPrice}
                          placeholder="0.00"
                          aria-label={`Selling price per ${saleUnit}`}
                          onChange={(event) => {
                            if (!event.target.value) return updatePricing({ sellingPrice: "" });
                            const value = Number(event.target.value);
                            if (Number.isFinite(value)) updatePricing({ sellingPrice: Math.round(Math.max(0, value) * 100) / 100 });
                          }}
                          onBlur={() => {
                            setTouched((current) => ({ ...current, sellingPrice: true }));
                            if (state.pricing.sellingPrice !== "") updatePricing({ sellingPrice: Number(Number(state.pricing.sellingPrice).toFixed(2)) });
                          }}
                          aria-invalid={priceError}
                        />
                      </div>
                    </div>
                    <Slider
                      value={state.pricing.sellingPrice === "" ? 0 : metrics.sellingPrice}
                      min={0}
                      max={priceSliderMax}
                      step={PRICE_STEP}
                      label="Selling price slider"
                      onChange={(value) => {
                        setTouched((current) => ({ ...current, sellingPrice: true }));
                        updatePricing({ sellingPrice: Math.round(value * 100) / 100 });
                      }}
                    />
                    <div className="mt-2 flex justify-between text-xs font-bold text-muted"><span>$0</span><span>${formatMoney(priceSliderMax)}</span></div>
                    {priceError ? (
                      <p className="mt-3 text-sm font-bold text-danger">Enter a selling price above $0.00.</p>
                    ) : belowCost ? (
                      <p className="mt-3 rounded-xl bg-coral-softer px-4 py-3 text-sm font-bold text-coral-dark">
                        Below your ${formatMoney(metrics.fullCostPerUnit)} full cost. You can continue, but this plan loses ${formatMoney(Math.abs(metrics.profitPerUnit))} per sale.
                      </p>
                    ) : hasSalesGoal && metrics.fullCostPerUnit > 0 ? (
                      <p className="mt-3 text-sm font-semibold text-muted">Your estimated full cost is ${formatMoney(metrics.fullCostPerUnit)} per {saleUnit}.</p>
                    ) : null}
                  </div>

                  <div>
                    <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <label className="text-xl font-extrabold text-navy">Planned {saleUnits} sold monthly</label>
                        <p className="mt-1 text-sm text-muted">Choose a realistic sales goal.</p>
                      </div>
                      <input
                        className={`${stitchInputClass} min-h-16 min-w-44 text-right text-3xl font-extrabold tabular-nums text-sky-deep sm:w-44`}
                        type="number"
                        min="1"
                        step="1"
                        value={state.pricing.unitsPerMonth}
                        placeholder="20"
                        aria-label={`Planned ${saleUnits} sold monthly`}
                        onChange={(event) => {
                          if (!event.target.value) return updatePricing({ unitsPerMonth: "" });
                          const value = Number(event.target.value);
                          if (Number.isFinite(value)) updatePricing({ unitsPerMonth: Math.max(0, Math.round(value)) });
                        }}
                        onBlur={() => {
                          setTouched((current) => ({ ...current, unitsPerMonth: true }));
                          if (state.pricing.unitsPerMonth !== "") updatePricing({ unitsPerMonth: Math.round(Number(state.pricing.unitsPerMonth)) });
                        }}
                        aria-invalid={unitsError}
                      />
                    </div>
                    <Slider
                      value={state.pricing.unitsPerMonth === "" ? 1 : Math.max(1, metrics.unitsPerMonth)}
                      min={1}
                      max={unitsSliderMax}
                      step={UNITS_STEP}
                      label={`${serviceMode ? "Sessions" : "Units"} sold per month slider`}
                      onChange={(value) => {
                        setTouched((current) => ({ ...current, unitsPerMonth: true }));
                        updatePricing({ unitsPerMonth: Math.round(value) });
                      }}
                    />
                    <div className="mt-2 flex justify-between text-xs font-bold text-muted"><span>1 {serviceMode ? "session" : "unit"}</span><span>{unitsSliderMax.toLocaleString()} {saleUnits}</span></div>
                    {unitsError && <p className="mt-3 text-sm font-bold text-danger">Enter at least one planned sale per month.</p>}
                  </div>
                </div>
              </StitchCard>

              <section id="pricing-summary" className="scroll-mt-28 grid gap-4 sm:grid-cols-2">
                <SummaryMetric label={`Profit per ${saleUnit}`} value={!costsRecorded ? ADD_COSTS_LABEL : !hasSalesGoal ? ADD_SALES_LABEL : signedMoneyText(metrics.profitPerUnit)} helper={!costsRecorded ? "Add your costs before calculating profit." : !hasSalesGoal ? "Add planned monthly sales before allocating fixed costs to each sale." : `Selling price minus the full cost of one ${saleUnit}.`} tone={!costsRecorded || !hasSalesGoal ? "navy" : profitable ? "success" : "danger"} />
                <SummaryMetric label="Estimated monthly profit" value={costsRecorded ? signedMoneyText(metrics.monthlyProfit) : ADD_COSTS_LABEL} helper={costsRecorded ? hasSalesGoal ? `Based on ${metrics.unitsPerMonth.toLocaleString()} planned monthly sales.` : "With no planned sales, this correctly shows the monthly fixed-cost loss." : "Add your costs before estimating monthly profit."} tone={!costsRecorded ? "navy" : metrics.monthlyProfit >= 0 ? "sky" : "danger"} />
                <SummaryMetric label="Monthly revenue" value={`$${formatMoney(metrics.monthlyRevenue)}`} helper="Selling price multiplied by planned monthly sales." tone="coral" />
                <SummaryMetric label="Profit margin" value={!costsRecorded ? ADD_COSTS_LABEL : !hasSalesGoal ? ADD_SALES_LABEL : `${metrics.marginPct.toFixed(1)}%`} helper={!costsRecorded ? "Add your costs before calculating a margin." : !hasSalesGoal ? "Add planned monthly sales before calculating a full-cost margin." : "The share of each sale left after full cost."} tone={costsRecorded && hasSalesGoal && metrics.marginPct >= 15 ? "success" : "navy"} />
              </section>

              <section id="pricing-insights" className={`scroll-mt-28 rounded-3xl border-2 p-6 ${costsRecorded && profitable && !belowCost ? "border-sky bg-aqua" : "border-coral/40 bg-coral-softer"}`}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${costsRecorded && profitable && !belowCost ? "bg-sky-deep" : "bg-coral"}`}>
                    {!costsRecorded ? <AlertTriangle className="h-6 w-6" /> : profitable && !belowCost ? <TrendingUp className="h-6 w-6" /> : <TrendingDown className="h-6 w-6" />}
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-navy">{
                      !canProceed ? "Finish your pricing" :
                      !costsRecorded ? "Costs need checking" :
                      pricingFeedbackGrade(metrics.marginPct)
                    }</h2>
                    <p className="mt-1 text-sm font-semibold leading-relaxed text-muted">{healthCopy}</p>
                  </div>
                </div>
              </section>
            </div>

            <aside id="pricing-help" className="scroll-mt-28">
              <div className="space-y-5 xl:sticky xl:top-24">
                <StitchCard className="p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <BadgeDollarSign className="h-5 w-5 text-sky-deep" />
                    <h2 className="text-xl font-extrabold text-navy">Behind the numbers</h2>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">Your planned sales spread fixed overhead across every {saleUnit}.</p>

                  <div className="mt-5 space-y-3">
                    {[
                      ["Variable cost", metrics.variableCostPerUnit, `Cost directly tied to one ${saleUnit}.`, false],
                      ["Fixed cost allocation", metrics.fixedCostPerUnit, "Monthly overhead divided by planned sales.", true],
                      [`Full cost per ${saleUnit}`, metrics.fullCostPerUnit, "Variable cost plus allocated fixed cost.", true],
                    ].map(([label, value, helper, needsSalesGoal], index) => (
                      <div key={String(label)} className={`rounded-2xl p-4 ${index === 2 ? "border border-coral/30 bg-coral-softer" : "border border-[#E7D6D0] bg-[#FCF8FB]"}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-ink">{String(label)}</span>
                          <span className={`text-xl font-extrabold tabular-nums ${index === 2 ? "text-coral-dark" : "text-navy"}`}>{!costsRecorded ? ADD_COSTS_LABEL : needsSalesGoal && !hasSalesGoal ? ADD_SALES_LABEL : `$${formatMoney(Number(value))}`}</span>
                        </div>
                        <p className="mt-1 text-xs font-semibold leading-relaxed text-muted">{String(helper)}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-aqua-faint p-4">
                      <p className="text-xs font-bold text-muted">Break-even</p>
                      <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-navy">{!costsRecorded ? ADD_COSTS_LABEL : breakEvenLabel(metrics)}</p>
                    </div>
                    <div className="rounded-2xl bg-aqua-faint p-4">
                      <p className="text-xs font-bold text-muted">Monthly costs</p>
                      <p className="mt-1 break-words text-xl font-extrabold tabular-nums text-navy">{costsRecorded ? `$${formatMoney(metrics.monthlyCost)}` : ADD_COSTS_LABEL}</p>
                    </div>
                  </div>
                </StitchCard>

                <section className="relative overflow-hidden rounded-3xl border-2 border-sky bg-aqua p-6 shadow-[0_10px_30px_rgba(43,166,190,0.10)]">
                  <div className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-white/55" />
                  <div className="relative">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-sky-deep shadow-sm">
                      <FlaskConical className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2 className="mt-5 text-xl font-extrabold leading-tight text-navy">What if you tried another price?</h2>
                    <p className="mt-2 text-sm font-semibold leading-relaxed text-muted">
                      Test a new price or sales goal without changing your saved plan.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate("/setup/pricing-lab")}
                      className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-sky-deep shadow-sm transition hover:-translate-y-0.5 hover:text-coral-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 active:translate-y-0"
                    >
                      Try the Pricing Lab <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </section>
              </div>
            </aside>
          </div>

          <div className="mt-10 flex flex-col gap-4 border-t border-[#E7D6D0] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={() => navigate("/setup/variable-costs")} className={stitchSecondaryButtonClass}>
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button type="button" onClick={() => canProceed && navigate("/results")} disabled={!canProceed} className={stitchPrimaryButtonClass}>
              See my results <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <SaveStatus />
        </main>
      </div>
    </SetupWorkspaceShell>
  );
}
