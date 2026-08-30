import type { FormEvent, ReactNode, RefObject } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Equal,
  Lightbulb,
  PackagePlus,
  Printer,
  RefreshCw,
  Save,
  Send,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ImprovementDraft,
  JourneyMode,
  ProductInfo,
  VariableCostItem,
} from "@/context/AppStateContext";
import type { PricingMetrics } from "@/lib/pricing-math";
import { moneyText, signedMoneyText } from "@/lib/format";
import { saleUnitLabels } from "@/lib/product-type";
import {
  ADD_COSTS_LABEL,
  breakEvenLabel,
  buildMonthlyMoneyFlowData,
  buildUnitCostSegments,
  comparisonDirection,
  fixedCostAllocationExplanation,
  profitabilityStatus,
  variableCostExplanation,
} from "@/lib/results-presentation";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { MarkdownMessage } from "@/components/ui/markdown-message";
import { AssistantSafety } from "@/components/ui/assistant-safety";
import {
  stitchPrimaryButtonClass,
  stitchSecondaryButtonClass,
} from "@/components/ui/setup-workspace-shell";
import { BrandLogo } from "@/components/ui/brand-logo";

export interface BusinessRating {
  rating: number;
  verdict: string;
}

export interface AIFeedbackSummary {
  praises: string[];
  improvements: string[];
}

export interface CustomerReview {
  name: string;
  age: number;
  rating: number;
  text: string;
  tag: "Love it ❤️" | "Needs work 🔧";
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type AnalysisStatus = "loading" | "success" | "fallback" | "cached";
export type SaveState = "idle" | "saving" | "saved" | "error";

function money(value: number) {
  return moneyText(value);
}

function signedMoney(value: number) {
  return signedMoneyText(value);
}

export function Stars({
  rating,
  size = "md",
  color = "#F46C3E",
}: {
  rating: number;
  size?: "sm" | "md" | "lg";
  color?: string;
}) {
  const sizeClass = size === "lg" ? "text-3xl sm:text-4xl" : size === "md" ? "text-xl" : "text-sm";
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`}>
      <span className={`inline-flex gap-0.5 ${sizeClass}`} aria-hidden="true">
        {[1, 2, 3, 4, 5].map((index) => {
          const filled = rating >= index;
          const half = !filled && rating >= index - 0.5;
          return (
            <span
              key={index}
              style={{ color: filled || half ? color : "#D1D5DB", position: "relative", display: "inline-block" }}
            >
              {half ? (
                <>
                  <span style={{ position: "absolute", overflow: "hidden", width: "50%", color }}>★</span>
                  <span style={{ color: "#D1D5DB" }}>★</span>
                </>
              ) : (
                "★"
              )}
            </span>
          );
        })}
      </span>
    </span>
  );
}

export function ResultsHeader({
  onBack,
  onProducts,
  onTracker,
}: {
  onBack: () => void;
  onProducts: () => void;
  onTracker: () => void;
}) {
  return (
    <header className="results-screen-only sticky top-0 z-30 border-b border-[#E7D6D0] bg-white/95 backdrop-blur">
      <div className="mx-auto grid min-h-16 max-w-[1280px] grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 px-3 md:grid-cols-[auto_1fr_auto] md:gap-3 md:px-6 lg:px-10">
        <button type="button" onClick={onBack} className="min-h-11 rounded-xl px-2 text-sm font-bold text-ink transition hover:bg-aqua active:scale-[0.98]">
          Back
        </button>
        <BrandLogo className="mx-auto h-10 w-auto md:h-11" />
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onProducts} className="hidden min-h-11 rounded-full border-2 border-[#DEC0B7] bg-white px-4 text-sm font-extrabold text-ink transition hover:bg-aqua active:scale-[0.98] sm:inline-flex sm:items-center">
            My Products
          </button>
          <button type="button" onClick={onTracker} aria-label="Track My Business" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-coral-dark px-3 text-sm font-extrabold text-white transition hover:bg-coral-deeper active:scale-[0.98] min-[360px]:px-5 max-[359px]:w-11 max-[359px]:justify-center max-[359px]:px-0">
            <ClipboardList className="h-4 w-4" />
            <span className="hidden md:inline">Track My Business</span>
            <span className="hidden min-[360px]:inline md:hidden">Tracker</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function Metric({
  label,
  value,
  detail,
  emphasis = false,
  tone = "default",
}: {
  label: string;
  value: string;
  detail?: string;
  emphasis?: boolean;
  tone?: "default" | "positive" | "negative";
}) {
  const toneClass = tone === "positive" ? "text-success" : tone === "negative" ? "text-danger" : "text-navy";
  return (
    <div className={`min-w-0 border-t-2 px-3 py-3 sm:px-4 ${emphasis ? "border-coral bg-coral-softer" : "border-sky-soft bg-white"}`}>
      <p className="text-xs font-bold text-muted">{label}</p>
      <p className={`mt-1 break-words font-display font-bold tabular-nums ${emphasis ? "text-2xl sm:text-3xl" : "text-xl"} ${toneClass}`}>
        {value}
      </p>
      {detail && <p className="mt-1 text-[11px] leading-relaxed text-muted">{detail}</p>}
    </div>
  );
}

export function BusinessSummary({
  mode,
  product,
  metrics,
  rating,
  costsRecorded,
  onPricing,
}: {
  mode: JourneyMode;
  product: ProductInfo;
  metrics: PricingMetrics;
  rating: BusinessRating | null;
  costsRecorded: boolean;
  onPricing: () => void;
}) {
  const units = saleUnitLabels(product);
  const status = profitabilityStatus(metrics.profitPerUnit, costsRecorded);
  const StatusIcon = status.kind === "profitable" ? TrendingUp : status.kind === "loss" ? TrendingDown : Equal;
  const statusTone = status.kind === "profitable" ? "text-success bg-[#EDF8F1] border-[#BDE9D0]" : status.kind === "loss" ? "text-danger bg-[#FFF1EF] border-[#F4C6C0]" : "text-sky-deep bg-aqua-faint border-sky-soft";
  const profitTone = status.kind === "profitable" ? "positive" : status.kind === "loss" ? "negative" : "default";

  return (
    <section className="overflow-hidden rounded-3xl border border-[#E7D6D0] bg-white shadow-[0_16px_40px_rgba(47,48,69,0.08)]">
      <div className="grid gap-6 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.72fr)] lg:items-start lg:px-8 lg:py-8">
        <div className="min-w-0">
          <p className="text-sm font-bold text-coral-dark">{mode === "improve" ? "Your Improvement Plan" : "Your Results!"}</p>
          <h1 className="mt-2 max-w-4xl break-words text-3xl font-bold leading-tight text-navy sm:text-4xl lg:text-5xl">
            {product.productName}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">{product.productDescription}</p>
          <div className={`mt-5 inline-flex max-w-full items-start gap-2 rounded-2xl border px-3 py-2.5 text-sm font-extrabold ${statusTone}`}>
            <StatusIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span><span className="block">{status.label}</span><span className="mt-0.5 block text-xs font-semibold">{status.summary}</span></span>
          </div>
        </div>

        <div className="rounded-2xl bg-navy px-5 py-5 text-white">
          <p className="text-xs font-bold text-sky">LaunchPad business rating</p>
          {rating ? (
            <>
              <div className="mt-2"><Stars rating={rating.rating} size="lg" /></div>
              <p className="mt-1 font-display text-4xl font-bold tabular-nums">{rating.rating}<span className="text-xl text-white/55"> / 5</span></p>
              <p className="mt-3 text-sm leading-relaxed text-white/80">{rating.verdict}</p>
            </>
          ) : (
            <div className="mt-3 space-y-3" aria-label="Business rating is loading">
              <div className="skeleton h-8 w-44" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-4/5" />
            </div>
          )}
          {rating && <p className="mt-3 text-xs font-semibold text-[#BDECF3]">The same costs, price, and margin always use the same scoring rules.</p>}
          <button type="button" onClick={onPricing} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-coral-dark px-4 text-sm font-extrabold text-white transition hover:bg-coral active:scale-[0.98]">
            Tweak My Pricing <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 border-t border-[#E7D6D0] sm:grid-cols-4 lg:grid-cols-8">
        <Metric label="Selling price" value={money(metrics.sellingPrice)} />
        <Metric label={`Full cost / ${units.singular}`} value={costsRecorded ? money(metrics.fullCostPerUnit) : ADD_COSTS_LABEL} />
        <Metric
          label={costsRecorded && metrics.profitPerUnit < -0.005 ? `Loss / ${units.singular}` : `Profit / ${units.singular}`}
          value={costsRecorded ? signedMoney(metrics.profitPerUnit) : ADD_COSTS_LABEL}
          emphasis
          tone={costsRecorded ? profitTone : "default"}
        />
        <Metric label="Expected sales" value={`${metrics.unitsPerMonth}`} detail={`${units.plural} per month`} />
        <Metric label="Monthly revenue" value={money(metrics.monthlyRevenue)} />
        <Metric label="Monthly costs" value={costsRecorded ? money(metrics.monthlyCost) : ADD_COSTS_LABEL} />
        <Metric
          label={costsRecorded && metrics.monthlyProfit < -0.005 ? "Monthly loss" : "Monthly profit"}
          value={costsRecorded ? signedMoney(metrics.monthlyProfit) : ADD_COSTS_LABEL}
          tone={costsRecorded ? profitTone : "default"}
        />
        <Metric label="Profit margin" value={costsRecorded ? `${metrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL} tone={costsRecorded ? profitTone : "default"} />
      </div>
    </section>
  );
}

export function AnalysisNotice({
  statuses,
  onRetry,
}: {
  statuses: AnalysisStatus[];
  onRetry: () => void;
}) {
  const loading = statuses.some((status) => status === "loading");
  const fallback = statuses.some((status) => status === "fallback");
  if (!loading && !fallback) return null;
  return (
    <div className={`results-screen-only flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${fallback ? "border-[#F4C6C0] bg-[#FFF7F5]" : "border-sky-soft bg-aqua-faint"}`} role="status">
      <div className="flex items-start gap-2">
        {loading ? <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-deep" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-coral-dark" />}
        <p className="text-sm font-semibold text-ink">
          {loading ? "Building the remaining AI insights. Your financial report is ready now." : "Some AI insights are using grounded offline guidance."}
        </p>
      </div>
      {fallback && !loading && (
        <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-coral px-4 text-sm font-extrabold text-coral-dark transition hover:bg-coral-softer">
          <RefreshCw className="h-4 w-4" /> Retry analysis
        </button>
      )}
    </div>
  );
}

export function SavePlanPanel({
  saveState,
  message,
  onSave,
  onProducts,
  onAddAnother,
  onContinue,
}: {
  saveState: SaveState;
  message: string;
  onSave: () => void;
  onProducts: () => void;
  onAddAnother: () => void;
  onContinue: () => void;
}) {
  return (
    <section className="results-screen-only rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-xl font-bold text-navy">Keep this business plan</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">Save the complete product, numbers, and AI report so you can open or update it later.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:flex xl:flex-wrap xl:justify-end">
          <button type="button" onClick={onSave} disabled={saveState === "saving"} className={stitchPrimaryButtonClass}>
            {saveState === "saving" ? <RefreshCw className="h-4 w-4 animate-spin" /> : saveState === "saved" ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : "Save Product"}
          </button>
          <button type="button" onClick={onProducts} className={stitchSecondaryButtonClass}>View All Products</button>
          <button type="button" onClick={onAddAnother} className={stitchSecondaryButtonClass}><PackagePlus className="h-4 w-4" /> Add Another</button>
          <button type="button" onClick={onContinue} className="inline-flex min-h-11 items-center justify-center px-4 text-sm font-extrabold text-sky-deep underline-offset-4 hover:underline">Continue Editing</button>
        </div>
      </div>
      {message && (
        <p className={`mt-4 rounded-xl px-3 py-2 text-sm font-bold ${saveState === "error" ? "bg-[#FFF1EF] text-danger" : "bg-[#EDF8F1] text-success"}`} role={saveState === "error" ? "alert" : "status"}>
          {message}
        </p>
      )}
    </section>
  );
}

function ComparisonRow({
  label,
  before,
  after,
  betterWhenHigher,
  format = "money",
}: {
  label: string;
  before: number;
  after: number;
  betterWhenHigher: boolean;
  format?: "money" | "percent";
}) {
  const difference = after - before;
  const direction = comparisonDirection(before, after, betterWhenHigher, format === "percent" ? 0.05 : 0.005);
  const DirectionIcon = direction === "better" ? ArrowUpRight : direction === "worse" ? ArrowDownRight : Equal;
  const tone = direction === "better" ? "text-success bg-[#EDF8F1]" : direction === "worse" ? "text-danger bg-[#FFF1EF]" : "text-muted bg-[#F3F5F5]";
  const show = (value: number) => format === "percent" ? `${value.toFixed(1)}%` : money(value);
  const showDifference = () => format === "percent" ? `${Math.abs(difference).toFixed(1)} pts` : money(difference);
  return (
    <div className="grid grid-cols-[minmax(110px,1.2fr)_repeat(2,minmax(74px,0.8fr))] gap-2 border-t border-sky-soft py-3 sm:grid-cols-[minmax(140px,1.3fr)_repeat(3,minmax(100px,1fr))] sm:items-center">
      <p className="text-sm font-bold text-ink">{label}</p>
      <p className="text-sm font-semibold tabular-nums text-muted">{show(before)}</p>
      <p className="text-sm font-extrabold tabular-nums text-navy">{show(after)}</p>
      <div className={`col-span-3 inline-flex min-h-8 w-fit items-center gap-1.5 rounded-lg px-2 text-xs font-extrabold sm:col-span-1 ${tone}`}>
        <DirectionIcon className="h-3.5 w-3.5" />
        {direction === "unchanged" ? "Unchanged" : `${showDifference()} ${direction === "better" ? "better" : "worse"}`}
      </div>
    </div>
  );
}

export function ImprovementComparison({
  draft,
  metrics,
  costsRecorded,
}: {
  draft: ImprovementDraft;
  metrics: PricingMetrics;
  costsRecorded: boolean;
}) {
  const beforePrice = draft.currentPrice === "" ? 0 : Number(draft.currentPrice);
  const beforeCost = draft.currentCosts === "" ? 0 : Number(draft.currentCosts);
  const beforeProfit = beforePrice - beforeCost;
  const beforeMargin = beforePrice > 0 ? (beforeProfit / beforePrice) * 100 : 0;
  return (
    <section className="rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-navy">Before and after</h2>
          <p className="mt-1 text-sm text-muted">How this plan compares to what you have today.</p>
        </div>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <ContextBlock label="Problem today" value={draft.currentProblem} tone="warning" />
        <ContextBlock label="What is changing" value={draft.proposedChange} tone="info" />
        <ContextBlock label="Expected benefit" value={draft.expectedBenefit} tone="positive" />
      </div>
      <div className="mt-5 overflow-hidden rounded-2xl border border-sky-soft px-3 sm:px-4">
        <div className="hidden grid-cols-[minmax(140px,1.3fr)_repeat(3,minmax(100px,1fr))] gap-2 py-3 text-xs font-extrabold text-muted sm:grid">
          <span>Metric</span><span>Before</span><span>After</span><span>Difference</span>
        </div>
        <ComparisonRow label="Selling price" before={beforePrice} after={metrics.sellingPrice} betterWhenHigher />
        {costsRecorded ? (
          <>
            <ComparisonRow label="Cost per item" before={beforeCost} after={metrics.fullCostPerUnit} betterWhenHigher={false} />
            <ComparisonRow label="Profit per item" before={beforeProfit} after={metrics.profitPerUnit} betterWhenHigher />
            <ComparisonRow label="Profit margin" before={beforeMargin} after={metrics.marginPct} betterWhenHigher format="percent" />
          </>
        ) : ["Cost per item", "Profit per item", "Profit margin"].map((label) => (
          <div key={label} className="grid grid-cols-[minmax(110px,1.2fr)_minmax(148px,1.6fr)] gap-2 border-t border-sky-soft py-3 sm:grid-cols-[minmax(140px,1.3fr)_repeat(3,minmax(100px,1fr))] sm:items-center">
            <p className="text-sm font-bold text-ink">{label}</p>
            <p className="text-sm font-extrabold text-coral-dark sm:col-span-3">{ADD_COSTS_LABEL}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function ContextBlock({ label, value, tone }: { label: string; value: string; tone: "warning" | "info" | "positive" }) {
  const classes = tone === "warning" ? "border-[#F4C6C0] bg-[#FFF7F5]" : tone === "positive" ? "border-[#BDE9D0] bg-[#F3F8F4]" : "border-sky-soft bg-aqua-faint";
  return (
    <div className={`rounded-2xl border px-4 py-4 ${classes}`}>
      <p className="text-xs font-extrabold text-muted">{label}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink">{value || "Not provided"}</p>
    </div>
  );
}

function MonthlyMoneyFlowChart({ metrics, costsRecorded }: { metrics: PricingMetrics; costsRecorded: boolean }) {
  const data = buildMonthlyMoneyFlowData(metrics, costsRecorded);
  const chartConfig = { amount: { label: "Amount", color: "#17758A" } };
  return (
    <section className="min-w-0 border-t-2 border-sky pt-4">
      <h3 className="text-lg font-bold text-navy">Monthly money flow</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">{costsRecorded ? "What you expect to earn, spend, and keep each month." : "Revenue is shown now. Add costs before calculating spending or profit."}</p>
      <div role="img" aria-label={costsRecorded ? `Monthly money flow: revenue ${money(metrics.monthlyRevenue)}, variable costs ${money(metrics.monthlyVariableCost)}, fixed costs ${money(metrics.monthlyFixedCost)}, and ${metrics.monthlyProfit < 0 ? "loss" : "profit"} ${money(metrics.monthlyProfit)}.` : `Monthly revenue ${money(metrics.monthlyRevenue)}. Costs and profit cannot be calculated until costs are added.`}>
        <ChartContainer config={chartConfig} className="mt-4 h-[260px] w-full sm:h-[290px]">
          <BarChart data={data} margin={{ top: 28, right: 8, bottom: 8, left: 4 }}>
            <CartesianGrid vertical={false} stroke="#D9ECEF" strokeDasharray="3 3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tick={{ fill: "#5B6472", fontSize: 11, fontWeight: 700 }} />
            <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: "#5B6472", fontSize: 10 }} tickFormatter={(value) => `$${Math.round(Number(value))}`} />
            <ReferenceLine y={0} stroke="#899397" />
            <ChartTooltip content={<ChartTooltipContent formatter={(value) => money(Number(value))} />} />
            <Bar dataKey="value" radius={[7, 7, 0, 0]} maxBarSize={68}>
              {data.map((entry) => <Cell key={entry.key} fill={entry.color} />)}
              <LabelList dataKey="value" position="top" formatter={(value: unknown) => signedMoney(Number(value))} style={{ fontSize: 10, fontWeight: 800, fill: "#2F3045" }} />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {data.map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-2 border-b border-sky-soft pb-2">
            <dt className="flex items-center gap-2 text-xs font-bold text-muted"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />{item.label}</dt>
            <dd className="text-xs font-extrabold tabular-nums text-ink">{signedMoney(item.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function UnitCostBreakdownChart({ variableCosts, metrics, product }: { variableCosts: VariableCostItem[]; metrics: PricingMetrics; product: ProductInfo }) {
  const units = saleUnitLabels(product);
  const segments = buildUnitCostSegments(variableCosts, metrics.fixedCostPerUnit);
  const chartConfig = Object.fromEntries(segments.map((segment) => [segment.key, { label: segment.label, color: segment.color }]));
  const datum = Object.fromEntries(["name", ...segments.map((segment) => segment.key)].map((key) => key === "name" ? [key, `Cost per ${units.singular}`] : [key, segments.find((segment) => segment.key === key)?.value ?? 0]));
  return (
    <section className="min-w-0 border-t-2 border-coral pt-4">
      <h3 className="text-lg font-bold text-navy">Cost of one {units.singular}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">How your inputs and fixed-cost share build the full cost per {units.singular}.</p>
      {segments.length > 0 ? (
        <div role="img" aria-label={`Full cost per ${units.singular} is ${money(metrics.fullCostPerUnit)}: ${segments.map((segment) => `${segment.label} ${money(segment.value)}`).join(", ")}.`}>
          <ChartContainer config={chartConfig} className="mt-4 h-[150px] w-full">
            <BarChart data={[datum]} layout="vertical" margin={{ top: 20, right: 12, bottom: 12, left: 12 }}>
              <CartesianGrid horizontal={false} stroke="#D9ECEF" strokeDasharray="3 3" />
              <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: "#5B6472", fontSize: 10 }} tickFormatter={(value) => `$${Number(value).toFixed(0)}`} />
              <YAxis type="category" dataKey="name" hide />
              <ChartTooltip content={<ChartTooltipContent formatter={(value) => money(Number(value))} />} />
              {segments.map((segment, index) => (
                <Bar key={segment.key} dataKey={segment.key} stackId="cost" fill={segment.color} radius={index === 0 ? [8, 0, 0, 8] : index === segments.length - 1 ? [0, 8, 8, 0] : 0} />
              ))}
            </BarChart>
          </ChartContainer>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-sky-soft bg-aqua-faint px-4 py-6 text-center text-sm font-semibold text-muted">No per-{units.singular} or fixed costs are included yet.</div>
      )}
      <dl className="mt-3 space-y-2">
        {segments.map((segment) => (
          <div key={segment.key} className="flex items-start justify-between gap-3 border-b border-sky-soft pb-2">
            <dt className="flex min-w-0 items-start gap-2 text-xs font-bold text-muted"><span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: segment.color }} /><span className="break-words">{segment.label}</span></dt>
            <dd className="shrink-0 text-xs font-extrabold tabular-nums text-ink">{money(segment.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function FinanceRow({ label, value, strong = false, tone }: { label: string; value: string; strong?: boolean; tone?: "positive" | "negative" }) {
  const toneClass = tone === "positive" ? "text-success" : tone === "negative" ? "text-danger" : "text-ink";
  return (
    <div className={`flex items-start justify-between gap-4 border-b border-sky-soft py-2.5 ${strong ? "font-extrabold" : "font-semibold"}`}>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-right text-sm tabular-nums ${toneClass}`}>{value}</dd>
    </div>
  );
}

export function FinancialOverview({
  product,
  metrics,
  variableCosts,
  costsRecorded = true,
}: {
  product: ProductInfo;
  metrics: PricingMetrics;
  variableCosts: VariableCostItem[];
  costsRecorded?: boolean;
}) {
  const units = saleUnitLabels(product);
  const status = profitabilityStatus(metrics.profitPerUnit, costsRecorded);
  const tone = costsRecorded
    ? status.kind === "profitable" ? "positive" : status.kind === "loss" ? "negative" : undefined
    : undefined;
  return (
    <section className="rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6 sm:py-6">
      <div>
        <h2 className="text-2xl font-bold text-navy">Your business numbers</h2>
        <p className="mt-1 text-sm text-muted">See how your price becomes revenue, costs, and profit.</p>
      </div>
      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(280px,0.72fr)]">
        <MonthlyMoneyFlowChart metrics={metrics} costsRecorded={costsRecorded} />
        {costsRecorded ? <UnitCostBreakdownChart product={product} variableCosts={variableCosts} metrics={metrics} /> : (
          <section className="min-w-0 border-t-2 border-coral pt-4">
            <h3 className="text-lg font-bold text-navy">Cost of one {units.singular}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">Add costs to calculate how much one {units.singular} costs.</p>
            <div className="mt-4 rounded-2xl border border-dashed border-sky-soft bg-aqua-faint px-4 py-6 text-center text-sm font-semibold text-muted">{ADD_COSTS_LABEL}</div>
          </section>
        )}
        <section className="border-t-2 border-navy pt-4">
          <h3 className="text-lg font-bold text-navy">Financial breakdown</h3>
          <dl className="mt-3">
            <FinanceRow label="Monthly fixed costs" value={costsRecorded ? money(metrics.monthlyFixedCost) : ADD_COSTS_LABEL} />
            <FinanceRow label="Monthly variable costs" value={costsRecorded ? money(metrics.monthlyVariableCost) : ADD_COSTS_LABEL} />
            <FinanceRow label="Total monthly costs" value={costsRecorded ? money(metrics.monthlyCost) : ADD_COSTS_LABEL} strong />
            <FinanceRow label="Monthly revenue" value={money(metrics.monthlyRevenue)} />
            <FinanceRow
              label={costsRecorded && metrics.monthlyProfit < -0.005 ? "Monthly loss" : "Monthly profit"}
              value={costsRecorded ? signedMoney(metrics.monthlyProfit) : ADD_COSTS_LABEL}
              strong
              tone={tone}
            />
            <FinanceRow label={`Variable cost per ${units.singular}`} value={costsRecorded ? money(metrics.variableCostPerUnit) : ADD_COSTS_LABEL} />
            <FinanceRow label={`Fixed cost per ${units.singular}`} value={costsRecorded ? money(metrics.fixedCostPerUnit) : ADD_COSTS_LABEL} />
            <FinanceRow label={`Full cost per ${units.singular}`} value={costsRecorded ? money(metrics.fullCostPerUnit) : ADD_COSTS_LABEL} strong />
            <FinanceRow
              label={costsRecorded && metrics.profitPerUnit < -0.005 ? `Loss per ${units.singular}` : `Profit per ${units.singular}`}
              value={costsRecorded ? signedMoney(metrics.profitPerUnit) : ADD_COSTS_LABEL}
              strong
              tone={tone}
            />
            <FinanceRow label="Profit margin" value={costsRecorded ? `${metrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL} tone={tone} />
            <FinanceRow label="Break-even sales" value={costsRecorded ? breakEvenLabel(metrics) : ADD_COSTS_LABEL} />
          </dl>
        </section>
      </div>
      <div className="mt-6 grid gap-3 rounded-2xl bg-aqua-faint px-4 py-4 text-sm leading-relaxed text-ink md:grid-cols-2">
        <p>{variableCostExplanation(metrics, costsRecorded, units.singular)}</p>
        <p>{fixedCostAllocationExplanation(metrics, costsRecorded, units.singular)}</p>
      </div>
    </section>
  );
}

function SectionLoading({ label }: { label: string }) {
  return (
    <div className="space-y-3 py-2" aria-label={`${label} is loading`}>
      <div className="skeleton h-4 w-4/5" /><div className="skeleton h-4 w-full" /><div className="skeleton h-4 w-3/5" />
    </div>
  );
}

export function FeedbackSection({ feedback, status }: { feedback: AIFeedbackSummary | null; status: AnalysisStatus }) {
  return (
    <section className="rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6">
      <h2 className="text-2xl font-bold text-navy">What’s working and what to improve</h2>
      <p className="mt-1 text-sm text-muted">Specific feedback grounded in your product and numbers.</p>
      {feedback ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <FeedbackList title="What is working" icon={<ThumbsUp className="h-4 w-4" />} items={feedback.praises} positive />
          <FeedbackList title="What to improve" icon={<Lightbulb className="h-4 w-4" />} items={feedback.improvements} />
        </div>
      ) : <SectionLoading label="AI feedback" />}
      {status === "fallback" && <p className="mt-4 text-xs font-semibold text-coral-dark">This section is using grounded offline guidance.</p>}
    </section>
  );
}

function FeedbackList({ title, icon, items, positive = false }: { title: string; icon: ReactNode; items: string[]; positive?: boolean }) {
  return (
    <div className={`border-t-2 pt-4 ${positive ? "border-success" : "border-coral"}`}>
      <h3 className={`flex items-center gap-2 text-base font-extrabold ${positive ? "text-success" : "text-coral-dark"}`}>{icon}{title}</h3>
      <ul className="mt-3 space-y-3">
        {items.map((item, index) => (
          <li key={`${index}-${item}`} className="flex items-start gap-3 text-sm leading-relaxed text-ink">
            <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${positive ? "bg-[#EDF8F1] text-success" : "bg-coral-softer text-coral-dark"}`}>{positive ? <Check className="h-3.5 w-3.5" /> : index + 1}</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActionPlan({ steps, status, onTracker }: { steps: string[]; status: AnalysisStatus; onTracker: () => void }) {
  return (
    <section className="rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6">
      <h2 className="text-2xl font-bold text-navy">Your next steps</h2>
      <p className="mt-1 text-sm text-muted">A practical sequence for testing and strengthening this plan.</p>
      {steps.length > 0 ? (
        <ol className="mt-5 space-y-3">
          {steps.map((step, index) => (
            <li key={`${index}-${step}`} className="grid grid-cols-[32px_1fr] gap-3 border-t border-sky-soft pt-3 first:border-t-0 first:pt-0">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-aqua text-sm font-extrabold text-sky-deep">{index + 1}</span>
              <p className="pt-1 text-sm leading-relaxed text-ink">{step}</p>
            </li>
          ))}
        </ol>
      ) : <SectionLoading label="Next steps" />}
      {status === "fallback" && <p className="mt-4 text-xs font-semibold text-coral-dark">These steps use grounded offline guidance.</p>}
      <div className="results-screen-only mt-6 border-t-2 border-coral pt-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-navy">Track your real progress next</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">Record sales, expenses, inventory, goals, and real customer feedback.</p>
          </div>
          <button type="button" onClick={onTracker} className={stitchPrimaryButtonClass}>Open Track My Business <ArrowRight className="h-4 w-4" /></button>
        </div>
      </div>
    </section>
  );
}

function ReviewCard({ review }: { review: CustomerReview }) {
  const positive = review.tag === "Love it ❤️";
  return (
    <article className={`min-w-0 border-t-2 px-1 pt-4 ${positive ? "border-success" : "border-coral"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="break-words text-sm font-extrabold text-ink">{review.name}, {review.age}</h3>
          <Stars rating={review.rating} size="sm" color={positive ? "#1F9D6B" : "#F46C3E"} />
        </div>
        <span className="rounded-lg bg-aqua-faint px-2 py-1 text-[11px] font-extrabold text-sky-deep">Fictional</span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">{review.text}</p>
      <p className={`mt-3 text-xs font-extrabold ${positive ? "text-success" : "text-coral-dark"}`}>{positive ? "Positive reaction" : "Constructive reaction"}</p>
    </article>
  );
}

export function CustomerReactions({ reviews, status, expanded, onToggle }: { reviews: CustomerReview[]; status: AnalysisStatus; expanded: boolean; onToggle: () => void }) {
  const positiveCount = reviews.filter((review) => review.tag === "Love it ❤️").length;
  const constructiveCount = reviews.length - positiveCount;
  const shown = expanded ? reviews : reviews.slice(0, 3);
  return (
    <section className="rounded-3xl border border-[#E7D6D0] bg-white px-5 py-5 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-navy">What people might say</h2>
          <p className="mt-1 text-sm text-muted">{reviews.length > 0 ? `${positiveCount} positive and ${constructiveCount} constructive imagined reactions.` : "Imagined reactions are being prepared."}</p>
        </div>
        {reviews.length > 3 && (
          <button type="button" onClick={onToggle} aria-expanded={expanded} className="results-screen-only inline-flex min-h-11 items-center gap-2 self-start rounded-full border-2 border-sky px-4 text-sm font-extrabold text-sky-deep transition hover:bg-aqua">
            {expanded ? "Show representative reactions" : `View all ${reviews.length} reactions`}
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        )}
      </div>
      <div className="mt-4 rounded-2xl border-2 border-coral/40 bg-coral-softer px-4 py-3 text-sm font-bold leading-relaxed text-ink">
        Fictional scenario. These are imagined reactions to help you think through your idea. They are not real customer reviews or evidence of sales.
      </div>
      {reviews.length > 0 ? (
        <div className="mt-6 grid gap-x-6 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((review, index) => <ReviewCard key={`${review.name}-${index}`} review={review} />)}
        </div>
      ) : <SectionLoading label="Customer reactions" />}
      {status === "fallback" && <p className="mt-4 text-xs font-semibold text-coral-dark">These reactions use the grounded fictional fallback set.</p>}
    </section>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const assistant = message.role === "assistant";
  return (
    <div className={`flex ${assistant ? "justify-start" : "justify-end"}`}>
      <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${assistant ? "border border-sky-soft bg-white text-ink" : "bg-coral-dark text-white"}`}>
        {assistant ? <MarkdownMessage>{message.content}</MarkdownMessage> : message.content}
      </div>
    </div>
  );
}

export function AiMentor({
  open,
  messages,
  input,
  typing,
  retryAvailable,
  bottomRef,
  onToggle,
  onInput,
  onSubmit,
  onRetry,
}: {
  open: boolean;
  messages: ChatMessage[];
  input: string;
  typing: boolean;
  retryAvailable: boolean;
  bottomRef: RefObject<HTMLDivElement | null>;
  onToggle: () => void;
  onInput: (value: string) => void;
  onSubmit: () => void;
  onRetry: () => void;
}) {
  const submit = (event: FormEvent) => { event.preventDefault(); onSubmit(); };
  return (
    <section className="results-screen-only rounded-3xl border border-sky-soft bg-aqua-faint px-5 py-5 sm:px-6">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between gap-4 text-left">
        <span className="flex items-center gap-3"><span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-sky-deep shadow-sm"><Bot className="h-5 w-5" /></span><span><span className="block text-lg font-extrabold text-navy">Ask your AI mentor</span><span className="block text-sm font-medium text-muted">Get short answers about pricing, customers, costs, and testing.</span></span></span>
        {open ? <ChevronUp className="h-5 w-5 shrink-0 text-sky-deep" /> : <ChevronDown className="h-5 w-5 shrink-0 text-sky-deep" />}
      </button>
      {open && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-sky-soft bg-white">
          <AssistantSafety />
          <div className="max-h-80 space-y-3 overflow-y-auto bg-[#F8FCFD] px-4 py-4" aria-live="polite">
            {messages.map((message, index) => <ChatBubble key={index} message={message} />)}
            {typing && <p className="text-sm font-bold text-sky-deep">Your mentor is thinking…</p>}
            <div ref={bottomRef} />
          </div>
          {retryAvailable && !typing && (
            <div className="flex items-center justify-between gap-3 border-t border-[#F4C6C0] bg-[#FFF7F5] px-4 py-3">
              <p className="text-xs font-semibold text-coral-dark">The last answer used offline guidance.</p>
              <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold text-coral-dark"><RefreshCw className="h-4 w-4" /> Try again</button>
            </div>
          )}
          <form onSubmit={submit} className="flex items-center gap-2 border-t border-sky-soft px-3 py-3">
            <label htmlFor="results-mentor-question" className="sr-only">Ask your AI mentor</label>
            <input id="results-mentor-question" value={input} onChange={(event) => onInput(event.target.value)} onKeyDown={(event) => { if (event.key !== "Enter" || event.nativeEvent.isComposing) return; event.preventDefault(); if (!typing && input.trim()) event.currentTarget.form?.requestSubmit(); }} disabled={typing} placeholder="Ask about your business…" className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-sky-soft px-3 text-sm font-semibold text-ink outline-none focus:border-sky" />
            <button type="submit" disabled={!input.trim() || typing} aria-label="Send message to AI mentor" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-coral-dark text-white transition hover:bg-coral disabled:cursor-not-allowed disabled:opacity-45"><Send className="h-4 w-4" /></button>
          </form>
        </div>
      )}
    </section>
  );
}

function PrintSection({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2>{title}</h2>{children}</section>;
}

function PrintRow({ label, value }: { label: string; value: string }) {
  return <div className="results-print-row"><strong>{label}</strong><span>{value}</span></div>;
}

export function PrintBusinessPlan({
  mode,
  product,
  metrics,
  variableCosts,
  rating,
  feedback,
  steps,
  improvement,
  costsRecorded = true,
}: {
  mode: JourneyMode;
  product: ProductInfo;
  metrics: PricingMetrics;
  variableCosts: VariableCostItem[];
  rating: BusinessRating | null;
  feedback: AIFeedbackSummary | null;
  steps: string[];
  improvement: ImprovementDraft;
  costsRecorded?: boolean;
}) {
  const units = saleUnitLabels(product);
  const beforePrice = improvement.currentPrice === "" ? 0 : Number(improvement.currentPrice);
  const beforeCost = improvement.currentCosts === "" ? 0 : Number(improvement.currentCosts);
  const beforeProfit = beforePrice - beforeCost;
  const beforeMargin = beforePrice > 0 ? (beforeProfit / beforePrice) * 100 : 0;
  return (
    <article className="results-print">
      <h1>{mode === "improve" ? "Improvement Plan" : "Business Plan"}: {product.productName}</h1>
      <p className="results-print-date">Created with LaunchPad · {new Date().toLocaleDateString()}</p>
      <PrintSection title="Product">
        <PrintRow label="Description" value={product.productDescription} />
        <PrintRow label="Target customer" value={product.targetCustomer} />
        <PrintRow label="Special feature" value={product.specialFeature} />
        <PrintRow label="Category" value={product.category} />
      </PrintSection>
      <PrintSection title="Financial plan">
        <PrintRow label="Selling price" value={money(metrics.sellingPrice)} />
        <PrintRow label="Expected monthly sales" value={`${metrics.unitsPerMonth} ${units.plural}`} />
        <PrintRow label="Monthly fixed costs" value={costsRecorded ? money(metrics.monthlyFixedCost) : ADD_COSTS_LABEL} />
        <PrintRow label="Monthly variable costs" value={costsRecorded ? money(metrics.monthlyVariableCost) : ADD_COSTS_LABEL} />
        <PrintRow label="Total monthly costs" value={costsRecorded ? money(metrics.monthlyCost) : ADD_COSTS_LABEL} />
        <PrintRow label="Monthly revenue" value={money(metrics.monthlyRevenue)} />
        <PrintRow label="Monthly profit or loss" value={costsRecorded ? signedMoney(metrics.monthlyProfit) : ADD_COSTS_LABEL} />
        <PrintRow label={`Variable cost per ${units.singular}`} value={costsRecorded ? money(metrics.variableCostPerUnit) : ADD_COSTS_LABEL} />
        <PrintRow label={`Fixed cost per ${units.singular}`} value={costsRecorded ? money(metrics.fixedCostPerUnit) : ADD_COSTS_LABEL} />
        <PrintRow label={`Full cost per ${units.singular}`} value={costsRecorded ? money(metrics.fullCostPerUnit) : ADD_COSTS_LABEL} />
        <PrintRow label={`Profit or loss per ${units.singular}`} value={costsRecorded ? signedMoney(metrics.profitPerUnit) : ADD_COSTS_LABEL} />
        <PrintRow label="Profit margin" value={costsRecorded ? `${metrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL} />
        <PrintRow label="Break-even sales" value={costsRecorded ? breakEvenLabel(metrics) : ADD_COSTS_LABEL} />
        {costsRecorded && variableCosts.map((item) => <PrintRow key={item.id} label={`Input: ${item.name || "Unnamed input"}`} value={money(buildUnitCostSegments([item], 0)[0]?.value ?? 0)} />)}
      </PrintSection>
      {rating && <PrintSection title="Business rating"><PrintRow label="Rating" value={`${rating.rating} / 5`} /><p>{rating.verdict}</p></PrintSection>}
      {feedback && <PrintSection title="What is working"><ol>{feedback.praises.map((item) => <li key={item}>{item}</li>)}</ol><h3>What to improve</h3><ol>{feedback.improvements.map((item) => <li key={item}>{item}</li>)}</ol></PrintSection>}
      {mode === "improve" && (
        <PrintSection title="Before and after">
          <PrintRow label="Problem today" value={improvement.currentProblem} />
          <PrintRow label="What is changing" value={improvement.proposedChange} />
          <PrintRow label="Expected benefit" value={improvement.expectedBenefit} />
          <PrintRow label="Selling price" value={`${money(beforePrice)} → ${money(metrics.sellingPrice)}`} />
          <PrintRow label="Cost per item" value={costsRecorded ? `${money(beforeCost)} → ${money(metrics.fullCostPerUnit)}` : ADD_COSTS_LABEL} />
          <PrintRow label="Profit per item" value={costsRecorded ? `${signedMoney(beforeProfit)} → ${signedMoney(metrics.profitPerUnit)}` : ADD_COSTS_LABEL} />
          <PrintRow label="Profit margin" value={costsRecorded ? `${beforeMargin.toFixed(1)}% → ${metrics.marginPct.toFixed(1)}%` : ADD_COSTS_LABEL} />
        </PrintSection>
      )}
      <PrintSection title="Next steps"><ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol></PrintSection>
    </article>
  );
}

export function PrintAction({ onPrint }: { onPrint: () => void }) {
  return (
    <div className="results-screen-only flex justify-center pb-8">
      <button type="button" onClick={onPrint} className={stitchSecondaryButtonClass}><Printer className="h-4 w-4" /> Print Business Plan</button>
    </div>
  );
}
