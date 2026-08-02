import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { BadgeDollarSign, ClipboardCheck, TrendingUp } from "lucide-react";
import { ChronicleButton } from "@/components/ui/chronicle-button";
import { FieldCard } from "@/components/ui/field-card";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { writeDraftCache } from "@/lib/supabase/draft-cache";
import { ProgressSteps } from "@/components/ui/progress-steps";
import { SaveStatus } from "@/components/ui/save-status";
import { useAppState } from "@/context/AppStateContext";
import { storageGetItem } from "@/lib/identity-storage";
import type { FixedCostItem, VariableCostItem } from "@/context/AppStateContext";
import { unitsText } from "@/lib/format";
import logo from "../../logo.png";

function fixedMonthly(item: FixedCostItem): number {
  if (item.totalCost === "" || Number(item.totalCost) <= 0) return 0;
  if (item.type === "monthly") return Number(item.totalCost);
  if (item.monthsOfUse === "" || Number(item.monthsOfUse) <= 0) return 0;
  return Number(item.totalCost) / Number(item.monthsOfUse);
}

function variableCPP(item: VariableCostItem): number {
  const p = Number(item.pricePerPack);
  const pp = Number(item.unitsPerPack);
  const u = Number(item.unitsPerProduct);
  if (!p || !pp || !u) return 0;
  return (p / pp) * u;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function fmt(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function roundMoney(n: number): number {
  return Math.max(0, Math.round(n * 100) / 100);
}

function niceMax(base: number, step: number): number {
  if (step <= 0 || base <= 0) return step > 0 ? step : 1;
  return Math.ceil(base / step) * step;
}

// Sliders always mirror their paired number input's step exactly, so every
// value the field can hold is reachable on the slider's grid — a coarser
// tiered step is what caused the field/slider value mismatches from the QA
// report (e.g. field showing 47, slider snapping to 46 or 51).
const LAB_PRICE_STEP = 0.01;
const EXPECTED_SALES_STEP = 1;

const PRICING_LAB_DRAFT_KEY = "priceit_pricing_lab_draft_v1";

interface PricingLabDraft {
  labPrice?: number;
  expectedSales?: number;
}

function readPricingLabDraft(): PricingLabDraft {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(storageGetItem(PRICING_LAB_DRAFT_KEY) ?? "{}") as PricingLabDraft;
    return {
      labPrice: typeof parsed.labPrice === "number" && Number.isFinite(parsed.labPrice) ? parsed.labPrice : undefined,
      expectedSales: typeof parsed.expectedSales === "number" && Number.isFinite(parsed.expectedSales) ? parsed.expectedSales : undefined,
    };
  } catch {
    return {};
  }
}

function RangeInput({
  value,
  min,
  max,
  step,
  accent,
  ariaLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  accent: string;
  ariaLabel: string;
  onChange: (value: number) => void;
}) {
  const safeValue = clamp(value, min, max);
  const pct = max > min ? ((safeValue - min) / (max - min)) * 100 : 0;

  return (
    <input
      type="range"
      className="priceit-range"
      min={min}
      max={max}
      step={step}
      value={safeValue}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-label={ariaLabel}
      style={
        {
          "--range-accent": accent,
          background: `linear-gradient(90deg, ${accent} 0%, ${accent} ${pct}%, #CDEEF4 ${pct}%, #CDEEF4 100%)`,
        } as CSSProperties
      }
    />
  );
}

function MetricCard({
  label,
  value,
  helper,
  accent = "#E4551F",
  term,
}: {
  label: string;
  value: string;
  helper: string;
  accent?: string;
  term?: string;
}) {
  return (
    <div className="rounded-2xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
          {label}
          {term && <HelpTooltip term={term} />}
        </p>
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: accent }} />
      </div>
      <p className="mt-2 text-2xl font-extrabold leading-tight text-ink">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">{helper}</p>
    </div>
  );
}

export default function PricingLabPage() {
  const navigate = useNavigate();
  const { state, updatePricing } = useAppState();
  const { productInfo, pricing, fixedCosts, variableCosts } = state;
  const mode = state.journeyMode ?? "create";

  const currentPrice = Number(pricing.sellingPrice) || 0;
  const currentUnits = Number(pricing.unitsPerMonth) || 0;
  const fixedMonthlyTotal = fixedCosts.reduce((sum, item) => sum + fixedMonthly(item), 0);
  const variableCost = variableCosts.reduce((sum, item) => sum + variableCPP(item), 0);
  const fixedPerUnit = currentUnits > 0 ? fixedMonthlyTotal / currentUnits : 0;
  const currentCostPerProduct = variableCost + fixedPerUnit;
  const currentProfitPerProduct = currentPrice - currentCostPerProduct;
  const currentMargin = currentPrice > 0 ? (currentProfitPerProduct / currentPrice) * 100 : 0;
  const currentRevenue = currentPrice * currentUnits;
  const currentMonthlyProfit = currentProfitPerProduct * currentUnits;
  const currentBreakEven =
    currentPrice > variableCost ? Math.ceil(fixedMonthlyTotal / (currentPrice - variableCost)) : null;

  const [labPrice, setLabPrice] = useState(() => {
    const draft = readPricingLabDraft();
    return draft.labPrice ?? (currentPrice || Math.max(5, roundMoney(currentCostPerProduct + 2)));
  });
  const [expectedSales, setExpectedSales] = useState(() => {
    const draft = readPricingLabDraft();
    return draft.expectedSales ?? (currentUnits || 20);
  });

  useEffect(() => {
    writeDraftCache(
      PRICING_LAB_DRAFT_KEY,
      { labPrice, expectedSales }
    );
  }, [expectedSales, labPrice]);

  // Stable slider bounds — base computation never includes the current slider value so
  // there's no feedback loop; the effective max (below, at the call site) is widened to
  // always cover the current value so it's never silently clamped off the slider.
  const labPriceMax = useMemo(
    () => niceMax(Math.max(50, currentCostPerProduct * 5, variableCost * 5, currentPrice * 2), LAB_PRICE_STEP),
    [currentCostPerProduct, variableCost, currentPrice]
  );

  const expectedSalesMax = useMemo(() => {
    const be = currentBreakEven ?? 0;
    return niceMax(Math.max(200, currentUnits * 3, be * 3), EXPECTED_SALES_STEP);
  }, [currentBreakEven, currentUnits]);

  const labPriceSliderMax = Math.max(labPriceMax, labPrice);
  const expectedSalesSliderMax = Math.max(expectedSalesMax, expectedSales);

  const revenue = labPrice * expectedSales;
  const costPerUnitAtSales = variableCost + (expectedSales > 0 ? fixedMonthlyTotal / expectedSales : 0);
  const profitPerSale = labPrice - costPerUnitAtSales;
  const monthlyProfit = revenue - costPerUnitAtSales * expectedSales;
  const margin = labPrice > 0 ? (profitPerSale / labPrice) * 100 : 0;
  const breakEven = labPrice > variableCost ? Math.ceil(fixedMonthlyTotal / (labPrice - variableCost)) : null;
  const canSaveTestPrice =
    labPrice > 0 && (costPerUnitAtSales <= 0 || labPrice >= costPerUnitAtSales);
  const saveTestPriceWarning =
    labPrice <= 0
      ? "Set a price above $0 before saving it to your plan."
      : !canSaveTestPrice
        ? `This test price is below your $${fmt(costPerUnitAtSales)} cost per sale. Raise it before saving.`
        : null;

  const feedback = useMemo(() => {
    if (labPrice <= variableCost) return "Too low: this price does not cover the cost to make one product.";
    if (margin >= 30) return "Strong profit. Make sure customers understand why it is worth the price.";
    if (margin >= 15) return "Good balance. This price has room for profit and still feels testable.";
    if (monthlyProfit > 0) return "Thin profit. A small price increase could make this healthier.";
    return "Not profitable yet. Raise the price, lower costs, or sell more units.";
  }, [labPrice, margin, monthlyProfit, variableCost]);

  const currentDiagnosis = useMemo(() => {
    if (currentPrice <= 0) return "Add a price first so the lab can judge your plan.";
    if (currentProfitPerProduct <= 0) return "Your current price is below your full cost, so each sale loses money.";
    if (currentMargin >= 30) return "Your current price has a strong profit cushion.";
    if (currentMargin >= 15) return "Your current price looks workable, but it is still worth testing.";
    return "Your current price makes money, but the profit is thin.";
  }, [currentMargin, currentPrice, currentProfitPerProduct]);

  return (
    <div className="min-h-screen priceit-fade-in" style={{ background: "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)" }}>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-sky-soft bg-white px-6 py-4">
        <button onClick={() => navigate("/setup/pricing")} className="min-h-11 rounded-xl bg-coral-dark px-4 text-sm font-semibold text-white transition-colors hover:bg-coral">
          Back
        </button>
        <img src={logo} alt="LaunchPad logo" className="h-14 w-auto" />
        <div className="w-16" />
      </header>

      <main id="main-content" className="px-4 py-4 sm:py-5">
        <div className="mx-auto w-full max-w-5xl">
          <ProgressSteps currentStep={4} mode={mode} />

          <div className="mb-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-sky-deep">Pricing Lab</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight text-ink sm:text-[2.35rem]">
              Understand your current price, then run a quick test.
              <HelpTooltip term="Price test" />
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              This first screen focuses on what your current price does for {productInfo.productName || "your product"}. The next screen helps you choose a pricing method.
            </p>
          </div>

          <section className="mb-4 rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <BadgeDollarSign className="h-6 w-6 text-sky-deep" />
                  <h2 className="text-2xl font-extrabold text-ink">Current Pricing Snapshot</h2>
                </div>
                <p className="mt-1 text-base leading-relaxed text-muted">
                  These numbers use your saved price, costs, and monthly sales estimate.
                </p>
              </div>
              <p className="rounded-2xl border border-sky-soft bg-aqua px-4 py-3 text-base font-extrabold leading-snug text-ink sm:max-w-sm">
                {currentDiagnosis}
              </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.08fr_0.92fr]">
              <div className="rounded-3xl border border-sky-soft bg-aqua px-5 py-5 sm:px-6 sm:py-6">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-deep">
                  Main takeaway
                </p>
                <p className="mt-3 text-5xl font-extrabold leading-none text-ink sm:text-6xl">
                  {currentProfitPerProduct >= 0 ? "+" : ""}${fmt(currentProfitPerProduct)}
                </p>
                <p className="mt-3 text-lg font-semibold leading-snug text-muted">
                  profit each time you sell one at ${fmt(currentPrice)}.
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-white px-4 py-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                      Monthly profit<HelpTooltip term="Monthly profit" />
                    </p>
                    <p className="mt-2 text-3xl font-extrabold leading-tight" style={{ color: currentMonthlyProfit >= 0 ? "#1F9D6B" : "#F46C3E" }}>
                      {currentMonthlyProfit >= 0 ? "+" : ""}${fmt(currentMonthlyProfit)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white px-4 py-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                      Margin<HelpTooltip term="Profit margin" />
                    </p>
                    <p className="mt-2 text-3xl font-extrabold leading-tight text-coral-dark">
                      {fmt(currentMargin)}%
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-sky-soft bg-white px-5 py-5 sm:px-6 sm:py-6">
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-muted">
                  Price check
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 border-b border-sky-soft pb-4">
                  <div>
                    <p className="text-sm font-bold text-muted">Price</p>
                    <p className="mt-1 text-3xl font-extrabold leading-tight text-ink">${fmt(currentPrice)}</p>
                  </div>
                  <div>
                    <p className="text-sm font-bold text-muted">Cost</p>
                    <p className="mt-1 text-3xl font-extrabold leading-tight text-ink">${fmt(currentCostPerProduct)}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 text-base">
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="text-muted">Monthly revenue</span>
                    <strong className="text-ink">${fmt(currentRevenue)}</strong>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="text-muted">Break-even</span>
                    <strong className="text-ink">
                      {currentBreakEven === null ? "Not yet" : unitsText(currentBreakEven)}
                    </strong>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="text-muted">Materials per item</span>
                    <strong className="text-ink">${fmt(variableCost)}</strong>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                    <span className="text-muted">Fixed costs/month</span>
                    <strong className="text-ink">${fmt(fixedMonthlyTotal)}</strong>
                  </div>
                </div>
                <p className="mt-4 rounded-2xl bg-aqua-faint px-4 py-3 text-sm leading-relaxed text-muted">
                  Cost per product includes ${fmt(variableCost)} in materials plus about ${fmt(fixedPerUnit)} from fixed costs.
                </p>
              </div>
            </div>
          </section>

          <section className="mb-4 rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-coral-dark" />
                  <h2 className="text-xl font-extrabold text-ink">Quick Price Test</h2>
                </div>
                <p className="mt-1 text-sm text-muted">Only two controls: price and expected monthly sales.</p>
              </div>
              <div className="rounded-2xl border border-sky-soft bg-aqua px-3 py-2 text-sm font-extrabold text-ink">
                {feedback}
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-[0.95fr_1.05fr]">
              <div className="grid gap-3">
                <FieldCard label="Selling price" accentColor="#E4551F">
                  <div className="grid gap-2">
                    <input className="bauhaus-field-input" type="number" min="0" step={LAB_PRICE_STEP} value={labPrice} onChange={(event) => setLabPrice(roundMoney(Math.max(0, Number(event.target.value) || 0)))} />
                    <RangeInput value={labPrice} min={0} max={labPriceSliderMax} step={LAB_PRICE_STEP} accent="#E4551F" ariaLabel="Lab selling price" onChange={(value) => setLabPrice(roundMoney(value))} />
                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                      <span>$0</span>
                      <span>${fmt(labPriceSliderMax)}</span>
                    </div>
                    {saveTestPriceWarning && (
                      <p className="rounded-xl border border-coral/25 bg-coral-softer px-3 py-2 text-xs font-bold leading-relaxed text-coral-dark">
                        {saveTestPriceWarning}
                      </p>
                    )}
                  </div>
                </FieldCard>
                <FieldCard label="Expected sales per month" accentColor="#5AC8DB">
                  <div className="grid gap-2">
                    <input className="bauhaus-field-input" type="number" min="1" step={EXPECTED_SALES_STEP} value={expectedSales} onChange={(event) => setExpectedSales(Math.max(1, Math.round(Number(event.target.value) || 1)))} />
                    <RangeInput value={expectedSales} min={1} max={expectedSalesSliderMax} step={EXPECTED_SALES_STEP} accent="#5AC8DB" ariaLabel="Expected sales volume" onChange={(value) => setExpectedSales(Math.round(value))} />
                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                      <span>1</span>
                      <span>{expectedSalesSliderMax.toLocaleString()} sales</span>
                    </div>
                  </div>
                </FieldCard>
              </div>

              <div className="grid content-start gap-3 sm:grid-cols-2">
                <MetricCard label="Monthly revenue" value={`$${fmt(revenue)}`} helper={`${expectedSales.toLocaleString()} sales x $${fmt(labPrice)}`} accent="#E4551F" term="Monthly revenue" />
                <MetricCard label="Monthly profit" value={`${monthlyProfit >= 0 ? "+" : ""}$${fmt(monthlyProfit)}`} helper="Revenue minus monthly costs." accent={monthlyProfit >= 0 ? "#1F9D6B" : "#F46C3E"} term="Monthly profit" />
                <MetricCard label="Profit per sale" value={`${profitPerSale >= 0 ? "+" : ""}$${fmt(profitPerSale)}`} helper="Average money kept per sale." accent={profitPerSale >= 0 ? "#1F9D6B" : "#F46C3E"} />
                <MetricCard label="Break-even" value={breakEven === null ? "Not yet" : unitsText(breakEven)} helper="Sales needed before profit starts." accent="#5AC8DB" term="Break-even point" />
              </div>
            </div>
          </section>

          <section className="priceit-feature-cta mb-4 rounded-3xl bg-white px-4 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border-2 border-sky-soft bg-white text-sky-deep shadow-sm">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="priceit-cta-badge mb-1">Next screen</p>
                  <h2 className="text-xl font-extrabold text-ink">Next: choose a pricing method</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                    After you understand the quick test, move to the next lab screen to compare cost-plus, market-based, and value-based pricing.
                  </p>
                </div>
              </div>
              <ChronicleButton
                text="Choose Method"
                onClick={() => navigate("/setup/pricing-lab/strategies")}
                hoverColor="#F46C3E"
                customBackground="#E4551F"
                customForeground="#ffffff"
                hoverForeground="#ffffff"
                width="175px"
                borderRadius="10px"
              />
            </div>
          </section>

          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <ChronicleButton
              text="Use Test Price"
              onClick={() => {
                if (!canSaveTestPrice) return;
                updatePricing({ sellingPrice: roundMoney(labPrice), unitsPerMonth: Math.round(expectedSales) });
              }}
              hoverColor="#F46C3E"
              customBackground="#E4551F"
              customForeground="#ffffff"
              hoverForeground="#ffffff"
              width="170px"
              borderRadius="10px"
              disabled={!canSaveTestPrice}
            />
            <ChronicleButton
              text="See My Results"
              onClick={() => navigate("/results")}
              hoverColor="#F46C3E"
              customBackground="#E4551F"
              customForeground="#ffffff"
              hoverForeground="#ffffff"
              width="190px"
              borderRadius="10px"
            />
          </div>
          {saveTestPriceWarning && (
            <p className="mb-3 rounded-2xl border border-coral/25 bg-white px-4 py-3 text-sm font-bold text-coral-dark">
              {saveTestPriceWarning}
            </p>
          )}
          <SaveStatus />
        </div>
      </main>
    </div>
  );
}
