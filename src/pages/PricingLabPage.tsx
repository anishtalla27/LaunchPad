import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  Lightbulb,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { SaveStatus } from "@/components/ui/save-status";
import {
  SetupWorkspaceShell,
  StitchCard,
  WorkspaceSectionNav,
  stitchInputClass,
  stitchPrimaryButtonClass,
  stitchSecondaryButtonClass,
} from "@/components/ui/setup-workspace-shell";
import { writeDraftCache } from "@/lib/supabase/draft-cache";
import { storageGetItem } from "@/lib/identity-storage";
import { PRICING_LAB_DRAFT_KEY } from "@/lib/saved-products";
import {
  calculatePricingMetrics,
  formatMoney,
  roundMoney,
} from "@/lib/pricing-math";
import { normalizeMoney, signedMoneyText } from "@/lib/format";
import { ADD_COSTS_LABEL, breakEvenLabel, hasRecordedCosts, pricingFeedbackGrade } from "@/lib/results-presentation";

const LAB_PRICE_STEP = 0.01;
const EXPECTED_SALES_STEP = 1;

interface PricingLabDraft {
  labPrice?: number;
  expectedSales?: number;
}

function readPricingLabDraft(): PricingLabDraft {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(storageGetItem(PRICING_LAB_DRAFT_KEY) ?? "{}") as PricingLabDraft;
    return {
      labPrice: typeof parsed.labPrice === "number" && Number.isFinite(parsed.labPrice) && parsed.labPrice >= 0 ? parsed.labPrice : undefined,
      expectedSales: typeof parsed.expectedSales === "number" && Number.isFinite(parsed.expectedSales) && parsed.expectedSales > 0 ? Math.round(parsed.expectedSales) : undefined,
    };
  } catch {
    return {};
  }
}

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

function LabSlider({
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
      value={clamp(value, min, Math.max(max, min + step))}
      min={min}
      max={Math.max(max, min + step)}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-label={label}
    />
  );
}

function Delta({ value, format = "money" }: { value: number; format?: "money" | "percent" | "units" }) {
  const normalized = format === "money" ? normalizeMoney(value) : value;
  const positive = normalized > 0;
  const negative = normalized < 0;
  const absoluteValue = Math.abs(normalized);
  const displayValue = format === "money"
    ? `$${formatMoney(absoluteValue)}`
    : format === "percent"
      ? `${absoluteValue.toFixed(1)}%`
      : Math.round(absoluteValue).toLocaleString();

  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${positive ? "bg-success-soft text-success" : negative ? "bg-danger-soft text-danger" : "bg-aqua text-muted"}`}>
      {positive ? <ArrowUp className="h-3 w-3" /> : negative ? <ArrowDown className="h-3 w-3" /> : null}
      {positive ? "+" : negative ? "−" : ""}{displayValue}
    </span>
  );
}

export default function PricingLabPage() {
  const navigate = useNavigate();
  const { state, updatePricing } = useAppState();
  const currentMetrics = calculatePricingMetrics(state);
  const costsRecorded = hasRecordedCosts(state.fixedCosts, state.variableCosts);
  const suggestedSales = 20;
  const suggestedPrice = roundMoney(
    costsRecorded
      ? Math.max(5, currentMetrics.variableCostPerUnit + currentMetrics.monthlyFixedCost / suggestedSales + 2)
      : 5
  );
  const initialDraft = useMemo(() => readPricingLabDraft(), []);
  const [labPrice, setLabPrice] = useState(
    initialDraft.labPrice ?? (currentMetrics.sellingPrice > 0 ? currentMetrics.sellingPrice : suggestedPrice)
  );
  const [expectedSales, setExpectedSales] = useState(
    initialDraft.expectedSales ?? (currentMetrics.unitsPerMonth > 0 ? currentMetrics.unitsPerMonth : suggestedSales)
  );
  const labMetrics = calculatePricingMetrics({
    fixedCosts: state.fixedCosts,
    variableCosts: state.variableCosts,
    pricing: { sellingPrice: labPrice, unitsPerMonth: expectedSales },
  });

  useEffect(() => {
    writeDraftCache(PRICING_LAB_DRAFT_KEY, { labPrice, expectedSales });
  }, [expectedSales, labPrice]);

  const priceMax = useMemo(
    () => niceMax(Math.max(50, costsRecorded ? currentMetrics.fullCostPerUnit * 5 : 0, currentMetrics.sellingPrice * 2), LAB_PRICE_STEP),
    [costsRecorded, currentMetrics.fullCostPerUnit, currentMetrics.sellingPrice]
  );
  const priceSliderMax = Math.max(priceMax, labPrice);
  const salesMax = useMemo(
    () => niceMax(Math.max(200, currentMetrics.unitsPerMonth * 3, costsRecorded ? (currentMetrics.breakEvenUnits ?? 0) * 3 : 0), EXPECTED_SALES_STEP),
    [costsRecorded, currentMetrics.breakEvenUnits, currentMetrics.unitsPerMonth]
  );
  const salesSliderMax = Math.max(salesMax, expectedSales);
  const canUseTestPrice = labPrice > 0 && (!costsRecorded || labMetrics.fullCostPerUnit <= 0 || labPrice >= labMetrics.fullCostPerUnit);
  const testDiffers =
    roundMoney(labPrice) !== roundMoney(currentMetrics.sellingPrice) ||
    Math.round(expectedSales) !== Math.round(currentMetrics.unitsPerMonth);
  const savedPlanCanShowResults =
    currentMetrics.sellingPrice > 0 && currentMetrics.unitsPerMonth > 0;

  const guidance = useMemo(() => {
    if (!costsRecorded) {
      return {
        title: "Add costs before judging this test",
        text: "You can compare prices and revenue now, but profit and margin need your real costs first.",
      };
    }
    if (labPrice <= currentMetrics.variableCostPerUnit) {
      return {
        title: "This test does not cover one product",
        text: `Raise the price above the $${formatMoney(currentMetrics.variableCostPerUnit)} variable cost before using it.`,
      };
    }
    if (labMetrics.monthlyProfit <= 0) {
      return {
        title: pricingFeedbackGrade(labMetrics.marginPct),
        text: "Raise the test price, lower costs, or increase expected sales until monthly profit is above zero.",
      };
    }
    if (labMetrics.marginPct >= 30) {
      return {
        title: pricingFeedbackGrade(labMetrics.marginPct),
        text: "This test has a healthy cushion. Confirm that customers understand the product's value before applying it.",
      };
    }
    if (labMetrics.marginPct >= 15) {
      return {
        title: pricingFeedbackGrade(labMetrics.marginPct),
        text: "The experiment balances profit and a price you can test with a small group of customers.",
      };
    }
    return {
      title: pricingFeedbackGrade(labMetrics.marginPct),
      text: "Try a small price increase or review the most expensive input before applying this test.",
    };
  }, [costsRecorded, currentMetrics.variableCostPerUnit, labMetrics.marginPct, labMetrics.monthlyProfit, labPrice]);

  const warning = labPrice <= 0
    ? "Set a test price above $0.00."
    : !canUseTestPrice
      ? `This test price is below the $${formatMoney(labMetrics.fullCostPerUnit)} full cost per sale.`
      : null;

  const resetTest = () => {
    setExpectedSales(currentMetrics.unitsPerMonth > 0 ? currentMetrics.unitsPerMonth : suggestedSales);
    setLabPrice(currentMetrics.sellingPrice > 0 ? currentMetrics.sellingPrice : suggestedPrice);
  };

  return (
    <SetupWorkspaceShell activePage="lab">
      <div className="mx-auto flex w-full max-w-[1280px]">
        <WorkspaceSectionNav
          productName={state.productInfo.productName}
          links={[
            { id: "lab-snapshot", label: "Saved plan", icon: BarChart3 },
            { id: "lab-experiment", label: "Price experiment", icon: SlidersHorizontal },
            { id: "lab-insights", label: "Pricing guidance", icon: Lightbulb },
            { id: "lab-methods", label: "Pricing methods", icon: Calculator },
          ]}
        />

        <main id="main-content" className="assistant-clearance transition-[padding] min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
          <header className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-sky-deep px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-white">
                <FlaskConical className="h-4 w-4" /> Experimentation lab
              </p>
              <h1 className="mt-5 text-3xl font-extrabold leading-tight text-navy sm:text-4xl">
                Pricing Lab <HelpTooltip term="Price test" />
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
                Simulate price and sales changes before making them part of your saved plan.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={resetTest} className={stitchSecondaryButtonClass}>
                <RotateCcw className="h-4 w-4" /> Reset test
              </button>
              <button
                type="button"
                disabled={!canUseTestPrice}
                onClick={() => canUseTestPrice && updatePricing({ sellingPrice: roundMoney(labPrice), unitsPerMonth: Math.round(expectedSales) })}
                className={stitchPrimaryButtonClass}
              >
                <CheckCircle2 className="h-4 w-4" /> Use test price
              </button>
            </div>
          </header>

          <div className="grid gap-6 xl:grid-cols-2">
            <StitchCard id="lab-snapshot" className="scroll-mt-28 p-5 sm:p-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-2xl font-extrabold text-navy">Current saved plan</h2>
                <span className="rounded-full bg-[#F0EDEF] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-muted">Before</span>
              </div>
              <div className="mt-8 text-center">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-muted">Selling price</p>
                <p className="mt-3 text-5xl font-extrabold tabular-nums text-navy">${formatMoney(currentMetrics.sellingPrice)}</p>
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-aqua-faint p-4 text-center">
                  <p className="text-xs font-bold text-muted">Profit per unit</p>
                  <p className="mt-2 text-2xl font-extrabold tabular-nums text-navy">{costsRecorded ? signedMoneyText(currentMetrics.profitPerUnit) : ADD_COSTS_LABEL}</p>
                </div>
                <div className="rounded-2xl bg-aqua-faint p-4 text-center">
                  <p className="text-xs font-bold text-muted">Break-even</p>
                  <p className="mt-2 text-2xl font-extrabold tabular-nums text-navy">{costsRecorded ? breakEvenLabel(currentMetrics) : ADD_COSTS_LABEL}</p>
                </div>
                <div className="rounded-2xl bg-aqua-faint p-4 text-center">
                  <p className="text-xs font-bold text-muted">Monthly profit</p>
                  <p className="mt-2 text-2xl font-extrabold tabular-nums text-navy">{costsRecorded ? signedMoneyText(currentMetrics.monthlyProfit) : ADD_COSTS_LABEL}</p>
                </div>
                <div className="rounded-2xl bg-aqua-faint p-4 text-center">
                  <p className="text-xs font-bold text-muted">Margin</p>
                  <p className="mt-2 text-2xl font-extrabold tabular-nums text-navy">{costsRecorded ? `${currentMetrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL}</p>
                </div>
              </div>
            </StitchCard>

            <StitchCard id="lab-experiment" className="relative scroll-mt-28 overflow-hidden border-2 border-sky p-5 sm:p-7">
              <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-aqua blur-3xl" />
              <div className="relative flex items-center justify-between gap-3">
                <h2 className="text-2xl font-extrabold text-navy">Test price</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-deep px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                  <Sparkles className="h-3 w-3" /> After
                </span>
              </div>

              <div className="relative mt-7 space-y-8">
                <div>
                  <label htmlFor="lab-selling-price" className="mb-3 block text-sm font-extrabold text-muted">Experimental selling price</label>
                  <div className="relative mx-auto max-w-xs border-b-4 border-coral pb-2">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-3xl font-extrabold text-coral-dark">$</span>
                    <input
                      id="lab-selling-price"
                      className="min-h-16 w-full bg-transparent pl-10 pr-3 text-center text-4xl font-extrabold tabular-nums text-coral-dark outline-none"
                      type="number"
                      min="0"
                      step={LAB_PRICE_STEP}
                      value={labPrice}
                      onChange={(event) => setLabPrice(roundMoney(Math.max(0, Number(event.target.value) || 0)))}
                    />
                  </div>
                  <LabSlider value={labPrice} min={0} max={priceSliderMax} step={LAB_PRICE_STEP} label="Lab selling price" onChange={(value) => setLabPrice(roundMoney(value))} />
                  <div className="mt-2 flex justify-between text-xs font-bold text-muted"><span>$0</span><span>${formatMoney(priceSliderMax)}</span></div>
                </div>

                <div>
                  <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <label htmlFor="lab-expected-sales" className="block text-sm font-extrabold text-muted">Expected monthly sales</label>
                      <p className="mt-1 text-xs font-semibold text-muted">This changes how fixed costs are spread per sale.</p>
                    </div>
                    <input
                      id="lab-expected-sales"
                      className={`${stitchInputClass} min-h-14 text-right text-2xl font-extrabold tabular-nums text-sky-deep sm:w-36`}
                      type="number"
                      min="1"
                      step={EXPECTED_SALES_STEP}
                      value={expectedSales}
                      onChange={(event) => setExpectedSales(Math.max(1, Math.round(Number(event.target.value) || 1)))}
                    />
                  </div>
                  <LabSlider value={expectedSales} min={1} max={salesSliderMax} step={EXPECTED_SALES_STEP} label="Expected sales volume" onChange={(value) => setExpectedSales(Math.round(value))} />
                  <div className="mt-2 flex justify-between text-xs font-bold text-muted"><span>1 sale</span><span>{salesSliderMax.toLocaleString()} sales</span></div>
                </div>

                {warning && <p className="rounded-xl border border-coral/30 bg-coral-softer px-4 py-3 text-sm font-bold text-coral-dark">{warning}</p>}
              </div>
            </StitchCard>
          </div>

          <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Experimental pricing results">
            {[
              ["Monthly revenue", `$${formatMoney(labMetrics.monthlyRevenue)}`, labMetrics.monthlyRevenue - currentMetrics.monthlyRevenue, "$", true],
              ["Monthly profit", costsRecorded ? signedMoneyText(labMetrics.monthlyProfit) : ADD_COSTS_LABEL, labMetrics.monthlyProfit - currentMetrics.monthlyProfit, "$", costsRecorded],
              ["Profit per sale", costsRecorded ? signedMoneyText(labMetrics.profitPerUnit) : ADD_COSTS_LABEL, labMetrics.profitPerUnit - currentMetrics.profitPerUnit, "$", costsRecorded],
              ["Profit margin", costsRecorded ? `${labMetrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL, labMetrics.marginPct - currentMetrics.marginPct, "%", costsRecorded],
            ].map(([label, value, delta, suffix, showDelta]) => (
              <div key={String(label)} className="rounded-2xl border border-[#E7D6D0] bg-white p-5">
                <p className="text-xs font-bold text-muted">{String(label)}</p>
                <p className="mt-2 break-words text-2xl font-extrabold tabular-nums text-navy">{String(value)}</p>
                {showDelta && <div className="mt-3"><Delta value={Number(delta)} format={suffix === "%" ? "percent" : "money"} /></div>}
              </div>
            ))}
          </section>

          <StitchCard id="lab-insights" className="mt-6 scroll-mt-28 p-5 sm:p-7">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-coral-dark" />
              <h2 className="text-xl font-extrabold text-navy">Pricing guidance</h2>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border-2 border-sky bg-aqua p-5">
                <h3 className="font-extrabold text-navy">{guidance.title}</h3>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-muted">{guidance.text}</p>
              </div>
              <div className="rounded-2xl border border-[#E7D6D0] bg-[#FCF8FB] p-5">
                <h3 className="font-extrabold text-navy">Test with real customers</h3>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-muted">Offer the experimental price to a small group before changing signs, listings, or packaging.</p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-aqua-faint p-4"><p className="text-xs font-bold text-muted">Full cost per sale</p><p className="mt-1 text-xl font-extrabold tabular-nums text-navy">{costsRecorded ? `$${formatMoney(labMetrics.fullCostPerUnit)}` : ADD_COSTS_LABEL}</p></div>
              <div className="rounded-2xl bg-aqua-faint p-4"><p className="text-xs font-bold text-muted">Break-even</p><p className="mt-1 text-xl font-extrabold tabular-nums text-navy">{costsRecorded ? breakEvenLabel(labMetrics) : ADD_COSTS_LABEL}</p></div>
              <div className="rounded-2xl bg-aqua-faint p-4"><p className="text-xs font-bold text-muted">Expected sales</p><p className="mt-1 text-xl font-extrabold tabular-nums text-navy">{expectedSales.toLocaleString()}</p></div>
            </div>
          </StitchCard>

          <section id="lab-methods" className="mt-6 scroll-mt-28 rounded-3xl border border-sky-soft bg-aqua p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-sky-deep"><ClipboardCheck className="h-6 w-6" /></div>
                <div>
                  <h2 className="text-xl font-extrabold text-navy">Choose a pricing method</h2>
                  <p className="mt-1 max-w-2xl text-sm font-semibold leading-relaxed text-muted">Compare cost-plus, market-based, and value-based pricing using your real costs.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => costsRecorded && navigate("/setup/pricing-lab/strategies")}
                disabled={!costsRecorded}
                title={!costsRecorded ? "Add or finish every cost before choosing a pricing method" : undefined}
                className={stitchPrimaryButtonClass}
              >
                Choose method <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>

          {testDiffers && (
            <p className="mt-5 rounded-2xl border border-sky-soft bg-white px-4 py-3 text-sm font-bold text-muted">
              Results still use the saved plan. Select <strong className="text-ink">Use test price</strong> to apply this experiment first.
            </p>
          )}

          <div className="mt-6 flex flex-col gap-3 border-t border-[#E7D6D0] pt-6 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={() => navigate("/setup/pricing")} className={stitchSecondaryButtonClass}>
              <ArrowLeft className="h-4 w-4" /> Back to pricing
            </button>
            <button
              type="button"
              onClick={() => savedPlanCanShowResults && navigate("/results")}
              disabled={!savedPlanCanShowResults}
              title={!savedPlanCanShowResults ? "Save a positive price and monthly sales plan first" : undefined}
              className={stitchPrimaryButtonClass}
            >
              See my results <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <SaveStatus />
        </main>
      </div>
    </SetupWorkspaceShell>
  );
}
