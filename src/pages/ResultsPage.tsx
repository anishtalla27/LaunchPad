import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAppState } from "@/context/AppStateContext";
import { storageGetItem } from "@/lib/identity-storage";
import type { FixedCostItem, VariableCostItem } from "@/context/AppStateContext";
import { ChronicleButton } from "@/components/ui/chronicle-button";
import { ProgressSteps } from "@/components/ui/progress-steps";
import { MarkdownMessage } from "@/components/ui/markdown-message";
import { generateAI, type AIProgress } from "@/lib/ai-provider";
import { businessRatingTemplate, customerReviewsTemplate } from "@/lib/ai-templates";
import { extractJsonObject } from "@/lib/safe-json";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import type { ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, XAxis } from "recharts";
import { Bot, ThumbsUp, Lightbulb, Send, ChevronDown, ChevronUp, Printer, ClipboardList, PackagePlus, Save } from "lucide-react";
import logo from "../../logo.png";
import { saveCurrentProduct, type SavedProductResults } from "@/lib/saved-products";
import { writeDraftCache } from "@/lib/supabase/draft-cache";

// ─── cost math (mirrors PricingPage) ─────────────────────────────────────────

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

// ─── types ───────────────────────────────────────────────────────────────────

interface BusinessRating {
  rating: number; // 0–5 in 0.5 increments
  verdict: string;
}

interface AIFeedbackSummary {
  praises: string[];
  improvements: string[];
}

interface CustomerReview {
  name: string;
  age: number;
  rating: number; // 1–5
  text: string;
  tag: "Love it ❤️" | "Needs work 🔧";
}

type ChatRole = "user" | "assistant";
interface ChatMessage {
  role: ChatRole;
  content: string;
}

function isCustomerReview(value: unknown): value is CustomerReview {
  if (!value || typeof value !== "object") return false;
  const review = value as Record<string, unknown>;
  return (
    typeof review.name === "string" &&
    typeof review.age === "number" &&
    typeof review.rating === "number" &&
    typeof review.text === "string" &&
    (review.tag === "Love it ❤️" || review.tag === "Needs work 🔧")
  );
}

// ─── star renderer ────────────────────────────────────────────────────────────

function Stars({
  rating,
  size = "md",
  color = "#F46C3E",
}: {
  rating: number;
  size?: "sm" | "md" | "lg";
  color?: string;
}) {
  const sizeClass = size === "lg" ? "text-4xl" : size === "md" ? "text-xl" : "text-sm";
  return (
    <span className={`inline-flex gap-0.5 ${sizeClass}`} aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const filled = rating >= i;
        const half = !filled && rating >= i - 0.5;
        return (
          <span
            key={i}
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
  );
}

// ─── loading screen ───────────────────────────────────────────────────────────

const LOADING_MESSAGES = [
  "Crunching your numbers... 🧮",
  "Asking our business experts... 💼",
  "Reading customer minds... 🔮",
  "Almost ready... ✨",
];

function LoadingScreen({ progress }: { progress: AIProgress | null }) {
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setMsgIdx((p) => (p + 1) % LOADING_MESSAGES.length), 1500);
    return () => clearInterval(id);
  }, []);

  const pct = progress
    ? progress.progress * 100
    : ((msgIdx + 1) / LOADING_MESSAGES.length) * 100;

  return (
    <div className="flex flex-col items-center gap-6 py-10 priceit-fade-in" aria-live="polite">
      <div className="w-full max-w-sm rounded-3xl border-2 border-sky-soft bg-white px-5 py-5 shadow-card">
        <div className="flex items-center justify-center gap-2 mb-4 text-2xl" aria-hidden="true">
          <span className="motion-safe:animate-bounce">🧠</span>
          <span className="motion-safe:animate-bounce" style={{ animationDelay: "150ms" }}>📈</span>
          <span className="motion-safe:animate-bounce" style={{ animationDelay: "300ms" }}>✨</span>
        </div>
        <div className="h-2.5 rounded-full bg-aqua overflow-hidden">
          <div
            className="h-full rounded-full bg-coral-dark"
            style={{ width: `${pct}%`, transition: "width 900ms cubic-bezier(0.16,1,0.3,1)" }}
          />
        </div>
        <p className="mt-3 text-center text-base font-bold text-ink transition-all duration-500" key={msgIdx}>
          {progress?.text || LOADING_MESSAGES[msgIdx]}
        </p>
        <p className="text-center text-sm text-muted-soft mt-0.5">
          {progress ? `${Math.round(pct)}% ready` : "Building your report"}
        </p>
      </div>

      {/* Skeleton preview of the report that is loading */}
      <div className="w-full max-w-md space-y-3" aria-hidden="true">
        <div className="rounded-3xl border-2 border-sky-soft bg-white p-5 shadow-soft">
          <div className="skeleton h-4 w-28" />
          <div className="skeleton mt-3 h-8 w-40" />
          <div className="skeleton mt-4 h-3 w-full" />
          <div className="skeleton mt-2 h-3 w-4/5" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="skeleton h-24 rounded-3xl" />
          <div className="skeleton h-24 rounded-3xl" />
        </div>
        <div className="skeleton h-40 rounded-3xl" />
      </div>
    </div>
  );
}

// ─── error screen ─────────────────────────────────────────────────────────────

function ErrorScreen({ onRetry, isTimeout }: { onRetry: () => void; isTimeout: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 py-20 text-center">
      <div className="text-5xl" aria-hidden="true">{isTimeout ? "⏳" : "🔌"}</div>
      <div>
        <p className="text-xl font-extrabold text-ink">
          {isTimeout ? "That took longer than expected" : "We couldn't load your report"}
        </p>
        <p className="text-sm text-muted mt-1 max-w-xs">
          {isTimeout
            ? "Tap Try Again and we'll build your results one more time."
            : "Check your internet connection, then tap Try Again."}
        </p>
      </div>
      <ChronicleButton
        text="Try Again"
        onClick={onRetry}
        hoverColor="#F46C3E"
        customBackground="#E4551F"
        customForeground="#ffffff"
        hoverForeground="#ffffff"
        width="140px"
        borderRadius="10px"
      />
    </div>
  );
}

// ─── review card ─────────────────────────────────────────────────────────────

function ReviewCard({ review }: { review: CustomerReview }) {
  const positive = review.tag === "Love it ❤️";
  return (
    <div
      className="bg-white rounded-2xl px-4 py-4 border border-sky-soft flex flex-col gap-2"
      style={{ borderLeft: `4px solid ${positive ? "#1F9D6B" : "#F46C3E"}` }}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="font-bold text-sm text-ink">
            {review.name}, {review.age}
            <span className="ml-2 align-middle text-[9px] font-extrabold uppercase tracking-wide text-sky-ink">
              Fictional
            </span>
          </p>
          <Stars rating={review.rating} size="sm" color={positive ? "#1F9D6B" : "#F46C3E"} />
        </div>
        <span
          className="text-xs font-bold px-2 py-1 rounded-full"
          style={{
            background: positive ? "#F3F8F4" : "#FFF3ED",
            color: positive ? "#1F9D6B" : "#F46C3E",
          }}
        >
          {review.tag}
        </span>
      </div>
      <p className="text-xs text-muted leading-relaxed">{review.text}</p>
    </div>
  );
}

// ─── chat components ──────────────────────────────────────────────────────────

function ChatTypingIndicator() {
  return (
    <div className="flex justify-start items-end gap-2">
      <div className="h-8 w-8 rounded-full border border-sky-soft bg-white flex items-center justify-center shadow-sm flex-shrink-0">
        <Bot className="h-4 w-4 text-sky-deep" />
      </div>
      <div className="bg-white border border-sky-soft rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1.5 items-center shadow-sm">
        <style>{`
          @keyframes typingBounce {
            0%, 60%, 100% { transform: translateY(0); }
            30% { transform: translateY(-5px); }
          }
        `}</style>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="w-2 h-2 rounded-full bg-coral-dark"
            style={{ animation: `typingBounce 1.2s ease-in-out ${i * 0.2}s infinite` }}
          />
        ))}
      </div>
    </div>
  );
}

function ChatBubble({ msg }: { msg: ChatMessage }) {
  const isAI = msg.role === "assistant";
  if (isAI) {
    return (
      <div className="flex justify-start items-end gap-2">
        <div className="h-8 w-8 rounded-full border border-sky-soft bg-white flex items-center justify-center shadow-sm flex-shrink-0">
          <Bot className="h-4 w-4 text-sky-deep" />
        </div>
        <div className="max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm bg-white border border-sky-soft text-ink rounded-tl-sm">
          <MarkdownMessage>{msg.content}</MarkdownMessage>
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <div className="max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm bg-coral-dark text-white rounded-tr-sm">
        {msg.content}
      </div>
    </div>
  );
}

// ─── before / after comparison (Improve journey only) ─────────────────────────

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
  const diff = after - before;
  const improved = betterWhenHigher ? diff > 0 : diff < 0;
  const worsened = betterWhenHigher ? diff < 0 : diff > 0;
  const diffColor = improved ? "#1F9D6B" : worsened ? "#D84A40" : "#5B6472";
  const show = (n: number) => (format === "percent" ? `${n.toFixed(1)}%` : `$${fmt2(n)}`);
  const showDiff = (n: number) => (format === "percent" ? `${n.toFixed(1)} pts` : `$${fmt2(n)}`);
  return (
    <div className="grid grid-cols-4 items-center gap-2 border-t border-sky-soft py-2.5 first:border-t-0">
      <p className="text-xs font-bold text-muted">{label}</p>
      <p className="text-sm font-semibold text-muted-soft">{show(before)}</p>
      <p className="text-sm font-extrabold text-ink">{show(after)}</p>
      <p className="text-sm font-extrabold" style={{ color: diffColor }}>
        {diff >= 0 ? "+" : "−"}{showDiff(Math.abs(diff))}
      </p>
    </div>
  );
}

function BeforeAfterSection({
  currentProblem,
  proposedChange,
  expectedBenefit,
  beforePrice,
  beforeCost,
  afterPrice,
  afterCost,
}: {
  currentProblem: string;
  proposedChange: string;
  expectedBenefit: string;
  beforePrice: number;
  beforeCost: number;
  afterPrice: number;
  afterCost: number;
}) {
  const beforeProfit = beforePrice - beforeCost;
  const afterProfit = afterPrice - afterCost;
  const beforeMargin = beforePrice > 0 ? (beforeProfit / beforePrice) * 100 : 0;
  const afterMargin = afterPrice > 0 ? (afterProfit / afterPrice) * 100 : 0;
  return (
    <section className="rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
      <div className="mb-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-soft">Before &amp; After</p>
        <h2 className="text-base font-extrabold text-ink">How this plan compares to what you have today</h2>
      </div>

      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {currentProblem && (
          <div className="rounded-2xl bg-coral-softer px-3 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-ink">Problem today</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{currentProblem}</p>
          </div>
        )}
        {proposedChange && (
          <div className="rounded-2xl bg-aqua px-3 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-deep">What's changing</p>
            <p className="mt-1 text-xs leading-relaxed text-ink">{proposedChange}</p>
          </div>
        )}
        {expectedBenefit && (
          <div className="rounded-2xl bg-[#F3F8F4] px-3 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-success">Expected benefit</p>
            <p className="mt-1 text-xs leading-relaxed text-success">{expectedBenefit}</p>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-sky-soft bg-aqua-faint px-3 py-1">
        <div className="grid grid-cols-4 gap-2 py-2 text-[10px] font-extrabold uppercase tracking-wider text-muted-soft">
          <span></span>
          <span>Before</span>
          <span>After</span>
          <span>Difference</span>
        </div>
        <ComparisonRow label="Price" before={beforePrice} after={afterPrice} betterWhenHigher />
        <ComparisonRow label="Cost per item" before={beforeCost} after={afterCost} betterWhenHigher={false} />
        <ComparisonRow label="Profit per item" before={beforeProfit} after={afterProfit} betterWhenHigher />
        <ComparisonRow label="Profit margin" before={beforeMargin} after={afterMargin} betterWhenHigher format="percent" />
      </div>
    </section>
  );
}

// ─── charts ──────────────────────────────────────────────────────────────────

const costBreakdownChartConfig = {
  fixed: {
    label: "Fixed Costs",
    color: "#17758A",
  },
  variable: {
    label: "Variable Costs",
    color: "#F46C3E",
  },
} satisfies ChartConfig;

const monthlyBreakdownChartConfig = {
  revenue: {
    label: "Revenue",
    color: "#17758A",
  },
  cost: {
    label: "Cost",
    color: "#F46C3E",
  },
  profit: {
    label: "Profit",
    color: "#1F9D6B",
  },
} satisfies ChartConfig;

function CostPieChart({
  monthlyFixed,
  monthlyVariable,
}: {
  monthlyFixed: number;
  monthlyVariable: number;
}) {
  const costData = [
    {
      key: "fixed",
      name: "Fixed Costs",
      value: Math.max(0, monthlyFixed),
      fill: "var(--color-fixed)",
    },
    {
      key: "variable",
      name: "Variable Costs",
      value: Math.max(0, monthlyVariable),
      fill: "var(--color-variable)",
    },
  ];
  const total = costData.reduce((sum, item) => sum + item.value, 0);

  if (total <= 0) {
    return null;
  }

  return (
    <div
      className="bg-white rounded-2xl border border-sky-soft px-4 py-4 flex flex-col gap-2 h-full"
      role="img"
      aria-label={`Cost breakdown pie chart: fixed costs $${fmt2(monthlyFixed)} per month, variable costs $${fmt2(monthlyVariable)} per month.`}
    >
      <div>
        <h2 className="text-sm font-extrabold text-ink">Where Your Money Goes</h2>
        <p className="text-[11px] text-muted">Fixed vs variable monthly costs</p>
      </div>
      <ChartContainer aria-hidden="true" config={costBreakdownChartConfig} className="h-[230px] sm:h-[250px] w-full">
        <PieChart margin={{ top: 4, right: 20, bottom: 4, left: 20 }}>
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Pie
            data={costData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius={76}
            innerRadius={34}
            stroke="#ffffff"
            strokeWidth={2}
            label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
            labelLine={false}
          >
            {costData.map((entry) => (
              <Cell key={entry.key} fill={entry.fill} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
    </div>
  );
}

function MonthlyBarChart({
  revenue,
  cost,
  profit,
}: {
  revenue: number;
  cost: number;
  profit: number;
}) {
  const monthlyData = [
    {
      name: "Monthly",
      revenue: Math.max(0, revenue),
      cost: Math.max(0, cost),
      profit,
    },
  ];

  return (
    <div
      className="bg-white rounded-2xl border border-sky-soft px-4 py-4 flex flex-col gap-2 h-full"
      role="img"
      aria-label={`Monthly breakdown bar chart: revenue $${fmt2(revenue)}, cost $${fmt2(cost)}, profit $${fmt2(profit)}.`}
    >
      <div>
        <h2 className="text-sm font-extrabold text-ink">Your Monthly Breakdown</h2>
        <p className="text-[11px] text-muted">Revenue, costs, and profit side-by-side</p>
      </div>
      {revenue > 0 && (
        <p className="text-xs text-muted leading-relaxed">
          Each month, you make{" "}
          <strong className="text-sky-deep">${Math.round(revenue)}</strong> in sales, spend{" "}
          <strong className="text-coral-dark">${Math.round(cost)}</strong>, and{" "}
          {profit >= 0 ? (
            <>keep <strong className="text-success">${Math.round(profit)}</strong> as profit.</>
          ) : (
            <>lose <strong className="text-danger">${Math.round(Math.abs(profit))}</strong>.</>
          )}
        </p>
      )}
      <ChartContainer aria-hidden="true" config={monthlyBreakdownChartConfig} className="h-[230px] sm:h-[250px] w-full">
        <BarChart data={monthlyData} margin={{ top: 20, right: 16, bottom: 0, left: 16 }}>
          <CartesianGrid vertical={false} stroke="#CDEEF4" strokeDasharray="2 2" />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fill: "#5B6472", fontWeight: 700, fontSize: 12 }}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[8, 8, 0, 0]}>
            <LabelList
              dataKey="revenue"
              position="top"
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(v: any) => Number(v) > 0 ? `$${Math.round(Number(v))}` : ""}
              style={{ fontSize: 11, fontWeight: 700, fill: "#17758A" }}
            />
          </Bar>
          <Bar dataKey="cost" fill="var(--color-cost)" radius={[8, 8, 0, 0]}>
            <LabelList
              dataKey="cost"
              position="top"
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(v: any) => Number(v) > 0 ? `$${Math.round(Number(v))}` : ""}
              style={{ fontSize: 11, fontWeight: 700, fill: "#F46C3E" }}
            />
          </Bar>
          <Bar dataKey="profit" fill="var(--color-profit)" radius={[8, 8, 0, 0]}>
            <LabelList
              dataKey="profit"
              position="top"
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              formatter={(v: any) => { const n = Number(v); return `${n >= 0 ? "+" : "-"}$${Math.round(Math.abs(n))}`; }}
              style={{ fontSize: 11, fontWeight: 700, fill: "#1F9D6B" }}
            />
          </Bar>
        </BarChart>
      </ChartContainer>
      {profit < 0 && (
        <p className="text-[10px] text-coral-dark font-semibold text-center">
          You're spending more than you earn. Try a higher price or lower costs next.
        </p>
      )}
    </div>
  );
}

// ─── next steps template ──────────────────────────────────────────────────────

function buildNextStepsFallback(
  productName: string,
  targetCustomer: string,
  profitPerUnit: number,
  marginPct: number
): string[] {
  const name = productName || "your product";
  const customer =
    targetCustomer
      ? targetCustomer.split(/[,\s]+/).filter(Boolean)[0] ?? "customers"
      : "customers";
  const steps: string[] = [
    `Sell ${name} to 3 friends or family members this week to get real feedback.`,
    `Ask one ${customer} what they liked most and what they would change.`,
  ];
  if (profitPerUnit <= 0) {
    steps.push("Find one way to lower your costs — even $0.50 saved adds up over many sales.");
    steps.push("Try raising your price by $1 to see if customers will still buy.");
  } else if (marginPct < 20) {
    steps.push(`Test a small price increase to push your profit margin above 20%.`);
    steps.push(`Track your actual costs for one week to find any savings.`);
  } else {
    steps.push(`Keep track of how many ${customer}s you reach each week so you can see your growth.`);
    steps.push("Ask three real people what they like most and what they would change next.");
  }
  return steps.slice(0, 4);
}

// ─── next steps section ───────────────────────────────────────────────────────

function NextStepsSection({ steps }: { steps: string[] }) {
  if (steps.length === 0) return null;
  return (
    <section className="rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm no-print">
      <div className="mb-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-soft">
          Action Plan
        </p>
        <h2 className="text-base font-extrabold text-ink">Your next steps</h2>
        <p className="text-[11px] text-muted mt-0.5">
          Try these to make your business stronger.
        </p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-aqua text-sky-deep text-xs font-extrabold flex-shrink-0 mt-0.5">
              {i + 1}
            </span>
            <p className="text-sm text-ink leading-relaxed">{step}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ─── printable business plan ──────────────────────────────────────────────────

function PrintableBusinessPlan({
  productName,
  description,
  targetCustomer,
  specialFeature,
  category,
  totalMonthlyFixed,
  totalVariablePerUnit,
  costPerUnit,
  sellingPrice,
  unitsPerMonth,
  monthlyRevenue,
  monthlyCosts,
  monthlyProfit,
  marginPct,
  verdict,
  nextSteps,
}: {
  productName: string;
  description: string;
  targetCustomer: string;
  specialFeature: string;
  category: string;
  totalMonthlyFixed: number;
  totalVariablePerUnit: number;
  costPerUnit: number;
  sellingPrice: number;
  unitsPerMonth: number;
  monthlyRevenue: number;
  monthlyCosts: number;
  monthlyProfit: number;
  marginPct: number;
  verdict: string;
  nextSteps: string[];
}) {
  const fmt = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="print-plan" style={{ display: "none", fontFamily: "system-ui, sans-serif", color: "#111", lineHeight: 1.6 }}>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-plan { display: block !important; padding: 24px; }
          body { background: white !important; }
        }
      `}</style>

      <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>
        Business Plan: {productName || "My Product"}
      </h1>
      <p style={{ fontSize: 12, color: "#666", marginBottom: 20 }}>
        Created with LaunchPad · {new Date().toLocaleDateString()}
      </p>

      <Section title="Product">
        <Row label="Name" value={productName} />
        <Row label="Category" value={category} />
        <Row label="Description" value={description} />
        <Row label="Ideal customer" value={targetCustomer} />
        <Row label="What makes it special" value={specialFeature} />
      </Section>

      <Section title="Costs">
        <Row label="Monthly fixed costs" value={`$${fmt(totalMonthlyFixed)}`} />
        <Row label="Variable cost per item" value={`$${fmt(totalVariablePerUnit)}`} />
        <Row label="Total cost per item" value={`$${fmt(costPerUnit)}`} />
      </Section>

      <Section title="Pricing &amp; Profit">
        <Row label="Selling price per item" value={`$${fmt(sellingPrice)}`} />
        <Row label="Estimated monthly sales" value={`${unitsPerMonth} items`} />
        <Row label="Monthly revenue" value={`$${fmt(monthlyRevenue)}`} />
        <Row label="Monthly costs" value={`$${fmt(monthlyCosts)}`} />
        <Row label="Monthly profit" value={`${monthlyProfit >= 0 ? "+" : ""}$${fmt(monthlyProfit)}`} />
        <Row label="Profit margin" value={`${marginPct.toFixed(1)}%`} />
      </Section>

      {verdict && (
        <Section title="AI Business Verdict">
          <p style={{ fontSize: 13, marginTop: 4 }}>{verdict}</p>
        </Section>
      )}

      {nextSteps.length > 0 && (
        <Section title="Next Steps">
          {nextSteps.map((step, i) => (
            <p key={i} style={{ fontSize: 13, margin: "4px 0" }}>
              {i + 1}. {step}
            </p>
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, borderBottom: "1.5px solid #ddd", paddingBottom: 4, marginBottom: 8 }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 3 }}>
      <span style={{ fontWeight: 600, minWidth: 180, color: "#444" }}>{label}:</span>
      <span>{value}</span>
    </div>
  );
}

function fmt2(n: number) {
  return n.toFixed(2);
}

const RESULTS_CACHE_STORAGE_KEY = "priceit_results_analysis_cache_v1";

interface ResultsAnalysisCache {
  contextKey: string;
  businessRating: BusinessRating;
  feedbackSummary: AIFeedbackSummary;
  reviews: CustomerReview[];
  nextSteps: string[];
  cachedAt: number;
}

function cacheKeyForContext(context: string): string {
  let hash = 0;
  for (let i = 0; i < context.length; i += 1) {
    hash = (hash * 31 + context.charCodeAt(i)) | 0;
  }
  return `${context.length}:${(hash >>> 0).toString(36)}`;
}

function readCachedResults(contextKey: string): ResultsAnalysisCache | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(storageGetItem(RESULTS_CACHE_STORAGE_KEY) ?? "null") as Partial<ResultsAnalysisCache> | null;
    if (!parsed || parsed.contextKey !== contextKey) return null;
    if (!parsed.businessRating || !parsed.feedbackSummary || !Array.isArray(parsed.reviews) || !Array.isArray(parsed.nextSteps)) {
      return null;
    }
    return parsed as ResultsAnalysisCache;
  } catch {
    return null;
  }
}

function writeCachedResults(cache: ResultsAnalysisCache) {
  if (typeof window === "undefined") return;
  writeDraftCache(RESULTS_CACHE_STORAGE_KEY, cache);
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function ResultsPage() {
  const navigate = useNavigate();
  const { state, setActiveSavedProductId } = useAppState();
  const { productInfo, fixedCosts, variableCosts, pricing, improvementDraft } = state;
  const mode = state.journeyMode ?? "create";
  const productInfoComplete =
    productInfo.productName.trim() !== "" &&
    productInfo.productDescription.trim() !== "" &&
    productInfo.targetCustomer.trim() !== "" &&
    productInfo.specialFeature.trim() !== "" &&
    productInfo.category.trim() !== "";
  const missingPricing =
    pricing.sellingPrice === "" ||
    Number(pricing.sellingPrice) <= 0 ||
    pricing.unitsPerMonth === "" ||
    Number(pricing.unitsPerMonth) <= 0;

  const sellingPrice = Number(pricing.sellingPrice) || 0;
  const unitsPerMonth = Number(pricing.unitsPerMonth) || 0;
  const totalMonthlyFixed = fixedCosts.reduce((s, i) => s + fixedMonthly(i), 0);
  const totalVariablePerUnit = variableCosts.reduce((s, i) => s + variableCPP(i), 0);
  const fixedPerUnit = unitsPerMonth > 0 ? totalMonthlyFixed / unitsPerMonth : 0;
  const costPerUnit = totalVariablePerUnit + fixedPerUnit;
  const profitPerUnit = sellingPrice - costPerUnit;
  const marginPct = sellingPrice > 0 ? (profitPerUnit / sellingPrice) * 100 : 0;

  const [loading, setLoading] = useState(true);
  const [errorType, setErrorType] = useState<"none" | "timeout" | "generic">("none");
  const [businessRating, setBusinessRating] = useState<BusinessRating | null>(null);
  const [feedbackSummary, setFeedbackSummary] = useState<AIFeedbackSummary | null>(null);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);
  const [localAIProgress, setLocalAIProgress] = useState<AIProgress | null>(null);
  const [saveNotice, setSaveNotice] = useState("");

  // Chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatTyping, setChatTyping] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  const hasRunRef = useRef(false);

  // Names of every material/feature the user already entered — passed to every
  // AI prompt below and used to explicitly forbid "recommending" something the
  // user already has (e.g. suggesting a locking ring that's already a line item).
  const existingMaterialNames = useMemo(
    () => variableCosts.map((item) => item.name.trim()).filter(Boolean),
    [variableCosts]
  );
  const existingFixedCostNames = useMemo(
    () => fixedCosts.map((item) => item.name.trim()).filter(Boolean),
    [fixedCosts]
  );
  const alreadyHaveList = useMemo(
    () => [...existingMaterialNames, ...existingFixedCostNames],
    [existingMaterialNames, existingFixedCostNames]
  );

  const buildContext = useCallback(() => {
    return `
Product: ${productInfo.productName || "Unnamed product"}
Description: ${productInfo.productDescription || "No description"}
Target customer: ${productInfo.targetCustomer || "Not specified"}
Special feature: ${productInfo.specialFeature || "None"}
Category: ${productInfo.category || "Other"}
Journey: ${mode === "improve" ? "Improve an existing product" : "Create a new product"}
Current challenge: ${productInfo.currentChallenge || "Not applicable"}
Improvement goal: ${productInfo.improvementGoal || "Not applicable"}
Inspiration: ${productInfo.inspiration || "Not provided"}

Materials/ingredients already included: ${existingMaterialNames.length > 0 ? existingMaterialNames.join(", ") : "None listed"}
Fixed costs already included: ${existingFixedCostNames.length > 0 ? existingFixedCostNames.join(", ") : "None listed"}
Fixed costs (monthly total): $${fmt2(totalMonthlyFixed)}
Variable cost per unit: $${fmt2(totalVariablePerUnit)}
Cost per unit (total): $${fmt2(costPerUnit)}
Selling price: $${fmt2(sellingPrice)}
Profit per unit: $${fmt2(profitPerUnit)}
Profit margin: ${marginPct.toFixed(1)}%
Estimated units per month: ${unitsPerMonth}
${mode === "improve" ? `
Current (before) price: ${improvementDraft.currentPrice === "" ? "Not provided" : `$${fmt2(Number(improvementDraft.currentPrice))}`}
Current (before) cost to make one: ${improvementDraft.currentCosts === "" ? "Not provided" : `$${fmt2(Number(improvementDraft.currentCosts))}`}
Current problem: ${improvementDraft.currentProblem || "Not provided"}
Expected benefit of the change: ${improvementDraft.expectedBenefit || "Not provided"}` : ""}
`.trim();
  }, [
    productInfo,
    totalMonthlyFixed,
    totalVariablePerUnit,
    costPerUnit,
    sellingPrice,
    profitPerUnit,
    marginPct,
    unitsPerMonth,
    mode,
    existingMaterialNames,
    existingFixedCostNames,
    improvementDraft,
  ]);

  useEffect(() => {
    if (missingPricing) {
      navigate("/pricing", {
        replace: true,
        state: { message: "Set your selling price first, then we can show your results!" },
      });
      return;
    }
    if (!productInfoComplete) {
      navigate("/setup", {
        replace: true,
        state: { message: "Let's finish your product info before we build your results." },
      });
    }
  }, [missingPricing, productInfoComplete, navigate]);

  const runAnalysis = useCallback(async () => {
    setLoading(true);
    setErrorType("none");
    setBusinessRating(null);
    setFeedbackSummary(null);
    setReviews([]);
    setNextSteps([]);
    const ctx = buildContext();
    const alreadyHaveRule = alreadyHaveList.length > 0
      ? `\n- The user ALREADY has these materials/costs: ${alreadyHaveList.join(", ")}. Do NOT recommend adding, buying, or including any of these — they are already part of the plan. Only suggest things not already on this list.`
      : "";

    const ratingPrompt = `You are a friendly business mentor for kids aged 8-12. A kid is ${mode === "improve" ? "improving an existing product" : "creating a new product"}. Evaluate the plan honestly but encouragingly. ${mode === "improve" ? "Judge whether the new numbers and plan address the stated current problem and expected benefit." : "Judge whether the new product plan is financially sensible."}

Business data:
${ctx}

Rate this business idea. Return ONLY valid JSON (no markdown, no explanation) in this exact format:
{"rating": <number from 0 to 5 in 0.5 increments>, "verdict": "<2-3 sentence honest but encouraging verdict written for a kid>"}`;

    const feedbackPrompt = `You are a business mentor for kids aged 8-12. Analyze this business plan and give specific, grounded feedback.

Business data:
${ctx}

Return ONLY valid JSON (no markdown) in this exact format:
{"praises": ["...", "...", "..."], "improvements": ["...", "...", "..."]}

Rules:
- praises: exactly 3 things that are genuinely working well. Reference actual details like the product name, special feature, target customer, price, or margin. Be specific and encouraging.
- improvements: exactly 3 concrete, actionable suggestions to make the business stronger. Be specific — name the numbers, suggest actual changes (e.g. "raise your price by $2", "cut packaging costs", "target a new audience"). Kid-friendly language.
- Do NOT invent facts not in the business data.${alreadyHaveRule}
- Write for a kid aged 8-12. Keep each item to 1-2 sentences.`;

    const reviewPrompt = `You are generating FICTIONAL, hypothetical customer reviews for a kid's business project — a "what customers might say" simulation, not real feedback from real people.

Business data:
${ctx}

Generate exactly 10 reviews. Mix positive (6-7) and constructive (3-4) feedback. Reviewers are a mix of kids (age 8-14) and parents/adults (age 28-45). Use varied, realistic names.

Grounding rules (strict):
- Base every review on facts in the Business data above. Do NOT invent extra features, materials, history, or experiences not provided.${alreadyHaveRule}
- "Love it ❤️" reviews: praise 1-2 SPECIFIC things they love — the special feature, the product description, the target audience fit, or the value for money at $${fmt2(sellingPrice)}. Sound genuine and personal.
- "Needs work 🔧" reviews: suggest ONE concrete improvement they'd want (e.g. lower price, a specific missing feature based on the category, packaging, availability). Honest but polite.
- Make each review sound like a real person — vary sentence structure, use natural speech, avoid corporate language.
- Phrase every claim about the future or about untested outcomes as a hypothetical expectation ("I'd expect this to...", "This would probably...", "I think this could..."), never as a completed fact ("this has lasted a month", "I already tried this"). Nothing has actually been sold or tested yet — these are simulated, imagined reactions only.

Return ONLY valid JSON (no markdown):
{"reviews": [{"name": "string", "age": number, "rating": number (1-5 integer), "text": "2-3 sentences written naturally", "tag": "Love it ❤️" or "Needs work 🔧"}, ...]}

Rules: at least 6 "Love it ❤️" and at least 3 "Needs work 🔧". Ratings must match tag (Love it = 4-5, Needs work = 1-3).`;

    const nextStepsPrompt = `You are a business mentor for kids aged 8-12. Give this kid 4 clear, actionable next steps they can take right now to grow or improve their business.

Business data:
${ctx}

Rules:
- Make steps specific to this product, customer type, or numbers (use the product name and customer type directly)
- Start each step with a verb
- Kid-friendly language, no jargon
- If not yet profitable, prioritize steps that address that first

Return ONLY valid JSON: {"steps": ["...", "...", "...", "..."]}`;

    try {
      const templateInput = {
        productName: productInfo.productName,
        targetCustomer: productInfo.targetCustomer,
        sellingPrice,
        costPerUnit,
        profitPerUnit,
        marginPct,
      };
      const ratingFallback = businessRatingTemplate(templateInput);
      const reviewsFallback = customerReviewsTemplate(templateInput);
      const feedbackFallback: AIFeedbackSummary = {
        praises: [
          `${productInfo.productName} has a clear target customer in "${productInfo.targetCustomer}", which is a great start!`,
          profitPerUnit > 0
            ? `You're earning $${fmt2(profitPerUnit)} profit on every sale at your $${fmt2(sellingPrice)} price — that's real money!`
            : `You've thought carefully about what your product costs to make, which is exactly the right first step.`,
          `Your special feature — "${productInfo.specialFeature}" — gives customers a real reason to choose you.`,
        ],
        improvements: [
          profitPerUnit > 0 && marginPct < 25
            ? `Your profit margin is ${marginPct.toFixed(0)}%. Try raising your price by $1–2 to push it above 25% and give yourself more breathing room.`
            : !profitPerUnit || profitPerUnit <= 0
            ? `Your costs are higher than your selling price right now. Look for ways to reduce material costs or increase your price.`
            : `Keep looking for bulk deals on your supplies — buying more at once often lowers your cost per item.`,
          `Think about a simple marketing plan — even telling 10 friends or making a flyer can double your early customers.`,
          `Consider offering a "starter pack" or bundle deal to encourage people to buy more than one at a time.`,
        ],
      };

      const nextStepsFallback = buildNextStepsFallback(
        productInfo.productName,
        productInfo.targetCustomer,
        profitPerUnit,
        marginPct
      );

      const [ratingResult, feedbackResult, reviewResult, nextStepsResult] = await Promise.all([
        generateAI({
          messages: [{ role: "user", content: ratingPrompt }],
          template: () => JSON.stringify(ratingFallback),
          maxTokens: 300,
          temperature: 0.2,
          jsonMode: true,
          onProgress: setLocalAIProgress,
        }),
        generateAI({
          messages: [{ role: "user", content: feedbackPrompt }],
          template: () => JSON.stringify(feedbackFallback),
          maxTokens: 600,
          temperature: 0.3,
          jsonMode: true,
          onProgress: setLocalAIProgress,
        }),
        generateAI({
          messages: [{ role: "user", content: reviewPrompt }],
          template: () => JSON.stringify({ reviews: reviewsFallback }),
          maxTokens: 1400,
          temperature: 0.5,
          jsonMode: true,
          onProgress: setLocalAIProgress,
        }),
        generateAI({
          messages: [{ role: "user", content: nextStepsPrompt }],
          template: () => JSON.stringify({ steps: nextStepsFallback }),
          maxTokens: 400,
          temperature: 0.4,
          jsonMode: true,
          onProgress: setLocalAIProgress,
        }),
      ]);

      const ratingData = extractJsonObject(ratingResult.text);
      const rating = Number(ratingData?.rating);
      const verdict = ratingData?.verdict;
      const nextBusinessRating =
        Number.isFinite(rating) && typeof verdict === "string"
          ? { rating: Math.max(0, Math.min(5, Math.round(rating * 2) / 2)), verdict }
          : ratingFallback;
      setBusinessRating(nextBusinessRating);

      const feedbackData = extractJsonObject(feedbackResult.text);
      const praises = Array.isArray(feedbackData?.praises) ? feedbackData.praises.filter((s): s is string => typeof s === "string") : [];
      const improvements = Array.isArray(feedbackData?.improvements) ? feedbackData.improvements.filter((s): s is string => typeof s === "string") : [];
      const nextFeedbackSummary =
        praises.length >= 2 && improvements.length >= 2
          ? { praises, improvements }
          : feedbackFallback;
      setFeedbackSummary(nextFeedbackSummary);

      const rawReviews = Array.isArray(reviewResult.text ? extractJsonObject(reviewResult.text)?.reviews : null)
        ? (extractJsonObject(reviewResult.text)?.reviews as unknown[]).filter(isCustomerReview)
        : reviewsFallback;
      const nextReviews = rawReviews.length >= 10 ? rawReviews.slice(0, 10) : reviewsFallback;
      setReviews(nextReviews);

      const nextStepsData = extractJsonObject(nextStepsResult.text);
      const parsedSteps = Array.isArray(nextStepsData?.steps)
        ? (nextStepsData.steps as unknown[]).filter((s): s is string => typeof s === "string")
        : [];
      const nextNextSteps = parsedSteps.length >= 3 ? parsedSteps.slice(0, 5) : nextStepsFallback;
      setNextSteps(nextNextSteps);

      writeCachedResults({
        contextKey: cacheKeyForContext(ctx),
        businessRating: nextBusinessRating,
        feedbackSummary: nextFeedbackSummary,
        reviews: nextReviews,
        nextSteps: nextNextSteps,
        cachedAt: Date.now(),
      });
    } catch (e) {
      console.error(e);
      if (e instanceof Error && e.message === "REQUEST_TIMEOUT") {
        setErrorType("timeout");
      } else {
        setErrorType("generic");
      }
    } finally {
      setLoading(false);
      setLocalAIProgress(null);
    }
  }, [buildContext, costPerUnit, marginPct, mode, productInfo, profitPerUnit, sellingPrice, alreadyHaveList]);

  useEffect(() => {
    if (missingPricing || !productInfoComplete) return;
    if (hasRunRef.current) return;
    hasRunRef.current = true;
    const ctx = buildContext();
    const cached = readCachedResults(cacheKeyForContext(ctx));
    if (cached) {
      setBusinessRating(cached.businessRating);
      setFeedbackSummary(cached.feedbackSummary);
      setReviews(cached.reviews);
      setNextSteps(cached.nextSteps);
      setErrorType("none");
      setLoading(false);
      setLocalAIProgress(null);
      return;
    }
    runAnalysis();
  }, [buildContext, missingPricing, productInfoComplete, runAnalysis]);

  // Chat scroll to bottom
  useEffect(() => {
    if (chatOpen) {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, chatTyping, chatOpen]);

  // Open chat and send welcome message
  const openChat = useCallback(() => {
    setChatOpen(true);
    if (chatMessages.length > 0) return;
    // M1: show the greeting instantly (deterministic) instead of leaving the
    // input disabled for several seconds waiting on an AI-written welcome. The
    // real AI still answers the child's actual questions in sendChatMessage.
    setChatMessages([
      {
        role: "assistant",
        content: `Hi! Great job setting up your business plan for **${productInfo.productName || "your product"}**! I'm here to help you think through any questions. What would you like to know?`,
      },
    ]);
  }, [chatMessages.length, productInfo.productName]);

  const sendChatMessage = useCallback(async () => {
    const text = chatInput.trim();
    if (!text || chatTyping) return;
    const userMsg: ChatMessage = { role: "user", content: text };
    const next = [...chatMessages, userMsg];
    setChatMessages(next);
    setChatInput("");
    setChatTyping(true);
    const ctx = buildContext();
    try {
      const result = await generateAI({
        messages: [
          {
            role: "system",
            content: `You are Biz Bot, a friendly and encouraging business mentor for kids aged 8-12. The kid's business data:\n\n${ctx}\n\nAnswer questions about their business honestly and helpfully. Reference their specific product details whenever possible. Keep answers short (2-4 sentences), encouraging, and easy to understand. No jargon.`,
          },
          ...next.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        ],
        template: () => "That's a great question! Think about what your customers value most and use that to guide your decision.",
        maxTokens: 200,
        temperature: 0.5,
      });
      setChatMessages((prev) => [...prev, { role: "assistant", content: result.text }]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", content: "That's a great question! Think about what your customers value most and use that to guide your decision." },
      ]);
    } finally {
      setChatTyping(false);
    }
  }, [chatInput, chatMessages, chatTyping, buildContext]);

  if (missingPricing || !productInfoComplete) return null;

  const monthlyRevenue = sellingPrice * unitsPerMonth;
  const monthlyCosts = costPerUnit * unitsPerMonth;
  const monthlyProfit = monthlyRevenue - monthlyCosts;

  const buildSavedResults = (): SavedProductResults | undefined => {
    if (!businessRating || !feedbackSummary) return undefined;
    return {
      contextKey: cacheKeyForContext(buildContext()),
      businessRating,
      feedbackSummary,
      reviews,
      nextSteps,
      cachedAt: Date.now(),
    };
  };

  const handleSaveProduct = () => {
    const saved = saveCurrentProduct(state, {
      existingId: state.activeSavedProductId,
      results: buildSavedResults(),
    });
    if (!saved) return;
    setActiveSavedProductId(saved.id);
    setSaveNotice("Saved to your business.");
  };

  const handleAddAnotherProduct = () => {
    const saved = saveCurrentProduct(state, {
      existingId: state.activeSavedProductId,
      results: buildSavedResults(),
    });
    if (saved) setActiveSavedProductId(saved.id);
    navigate("/create");
  };

  return (
    <div className="min-h-screen flex flex-col priceit-fade-in" style={{ background: "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)" }}>
      {/* Print-only business plan — hidden on screen, shown when printing */}
      <PrintableBusinessPlan
        productName={productInfo.productName}
        description={productInfo.productDescription}
        targetCustomer={productInfo.targetCustomer}
        specialFeature={productInfo.specialFeature}
        category={productInfo.category}
        totalMonthlyFixed={totalMonthlyFixed}
        totalVariablePerUnit={totalVariablePerUnit}
        costPerUnit={costPerUnit}
        sellingPrice={sellingPrice}
        unitsPerMonth={unitsPerMonth}
        monthlyRevenue={monthlyRevenue}
        monthlyCosts={monthlyCosts}
        monthlyProfit={monthlyProfit}
        marginPct={marginPct}
        verdict={businessRating?.verdict ?? ""}
        nextSteps={nextSteps}
      />

      {/* Header */}
      <header className="no-print flex items-center justify-between px-6 py-4 border-b border-sky-soft bg-white sticky top-0 z-20">
        <button
          onClick={() => navigate("/setup/pricing")}
          className="min-h-11 rounded-xl border-2 border-muted-line bg-white px-4 text-ink font-semibold text-sm hover:bg-aqua active:scale-[0.98] transition-colors"
        >
          Back
        </button>
        <img src={logo} alt="LaunchPad logo" className="h-14 w-auto" />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="no-print rounded-xl bg-coral px-3 py-2 text-sm font-bold text-white shadow-[0_8px_18px_rgba(31,44,50,0.14)] transition hover:bg-coral-deeper"
          >
            My Products
          </button>
          <button
            type="button"
            onClick={() => navigate("/tracker")}
            className="no-print flex items-center gap-2 rounded-xl bg-coral-dark px-3 py-1.5 text-white shadow-[0_8px_18px_rgba(31,44,50,0.16)] hover:bg-coral-deeper hover:shadow-[0_10px_20px_rgba(31,44,50,0.18)] active:scale-95 transition-all"
          >
            <ClipboardList className="h-4 w-4 flex-none" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-xs font-extrabold">Track My Business</span>
              <span className="block text-[10px] font-medium opacity-85">sales · goals · inventory</span>
            </span>
          </button>
        </div>
      </header>

      <main id="main-content" className="flex-1 flex flex-col items-center px-4 py-4 sm:py-5">
        <div className="w-full max-w-5xl">
          <ProgressSteps currentStep={5} mode={mode} />

          <div className="mb-4 text-center">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              {mode === "improve" ? "Your Improvement Plan" : "Your Results!"}
            </h1>
            <p className="mt-1 text-muted text-sm">
              {mode === "improve" ? "Here's how the updated plan looks for " : "Here's what our AI business experts think of "}
              <strong>{productInfo.productName || "your product"}</strong>.
            </p>
          </div>

          {loading && <LoadingScreen progress={localAIProgress} />}
          {!loading && errorType !== "none" && <ErrorScreen onRetry={runAnalysis} isTimeout={errorType === "timeout"} />}

          {!loading && errorType === "none" && businessRating && (
            <div className="flex flex-col gap-4">
              <section className="rounded-3xl border border-sky-soft bg-white px-5 py-5 shadow-sm no-print">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-sky-deep">Save your plan</p>
                    <h2 className="mt-1 text-xl font-extrabold text-ink">Save this product to My Business</h2>
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                      Keep this plan, then open it later or add another product for the same business.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleSaveProduct}
                      className="inline-flex items-center gap-2 rounded-xl bg-coral-dark px-4 py-2.5 text-sm font-bold text-white transition hover:bg-coral"
                    >
                      <Save className="h-4 w-4" />
                      Save Product
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/products")}
                      className="rounded-xl bg-coral px-4 py-2.5 text-sm font-bold text-white transition hover:bg-coral-deeper"
                    >
                      View All Products
                    </button>
                    <button
                      type="button"
                      onClick={handleAddAnotherProduct}
                      className="inline-flex items-center gap-2 rounded-xl bg-sky px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0F5566]"
                    >
                      <PackagePlus className="h-4 w-4" />
                      Add Another Product
                    </button>
                  </div>
                </div>
                {saveNotice && (
                  <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#BDE9D0] bg-[#F3F8F4] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-extrabold text-success">{saveNotice}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => navigate("/products")}
                        className="rounded-lg bg-success px-3 py-1.5 text-xs font-bold text-white"
                      >
                        View all products
                      </button>
                      <button
                        type="button"
                        onClick={handleAddAnotherProduct}
                        className="rounded-lg bg-coral-dark px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Add another product
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("/setup")}
                        className="rounded-lg bg-coral px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Continue editing
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="priceit-feature-cta no-print rounded-3xl bg-white px-5 py-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border-2 border-sky-soft bg-white text-sky-deep shadow-sm">
                      <ClipboardList className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="priceit-cta-badge mb-1">Use this next</p>
                      <h2 className="text-xl font-extrabold text-ink">
                        Track your real business progress
                      </h2>
                      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                        Now that your plan is done, use Track My Business to record sales, inventory, expenses, events, goals, and customer feedback.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/tracker")}
                    className="flex items-center justify-center gap-2 rounded-2xl bg-coral-dark px-5 py-3 text-sm font-extrabold text-white shadow-[0_10px_20px_rgba(31,44,50,0.14)] transition hover:bg-coral"
                  >
                    Open Tracker <span aria-hidden="true">→</span>
                  </button>
                </div>
              </section>

              {/* ── Overall rating (celebration moment) ── */}
              <section className="relative overflow-hidden rounded-4xl bg-navy px-6 py-8 text-center shadow-lift">
                <span aria-hidden="true" className="pointer-events-none absolute left-7 top-7 text-xl text-sky motion-safe:animate-sparkle">✦</span>
                <span aria-hidden="true" className="pointer-events-none absolute right-8 top-10 text-base text-coral motion-safe:animate-sparkle [animation-delay:0.6s]">✦</span>
                <span aria-hidden="true" className="pointer-events-none absolute bottom-8 left-12 text-sm text-sky motion-safe:animate-sparkle [animation-delay:1s]">✦</span>
                <div className="pointer-events-none absolute -right-20 -top-20 h-52 w-52 rounded-full bg-coral/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-sky/20 blur-3xl" />

                <p className="relative text-[11px] font-bold uppercase tracking-[0.18em] text-sky mb-3">
                  Business rating
                </p>
                <div className="relative inline-block motion-safe:animate-pop">
                  <Stars rating={businessRating.rating} size="lg" color="#F46C3E" />
                </div>
                <p className="relative mt-2 font-display text-5xl font-bold text-white tabular-nums">
                  {businessRating.rating}
                  <span className="text-2xl font-semibold text-muted-soft"> / 5</span>
                </p>
                <p className="relative mx-auto mt-3 max-w-2xl text-[15px] leading-relaxed text-white/80">
                  {businessRating.verdict}
                </p>
                <div className="relative mt-5 flex justify-center">
                  <ChronicleButton
                    text="Tweak My Pricing"
                    onClick={() => navigate("/setup/pricing")}
                    hoverColor="#F46C3E"
                    customBackground="#E4551F"
                    customForeground="#ffffff"
                    hoverForeground="#ffffff"
                    width="200px"
                    borderRadius="999px"
                  />
                </div>
              </section>

              {/* ── Before & After (Improve journey only) ── */}
              {mode === "improve" && (improvementDraft.currentPrice !== "" || improvementDraft.currentCosts !== "") && (
                <BeforeAfterSection
                  currentProblem={improvementDraft.currentProblem}
                  proposedChange={improvementDraft.proposedChange}
                  expectedBenefit={improvementDraft.expectedBenefit}
                  beforePrice={improvementDraft.currentPrice === "" ? 0 : Number(improvementDraft.currentPrice)}
                  beforeCost={improvementDraft.currentCosts === "" ? 0 : Number(improvementDraft.currentCosts)}
                  afterPrice={sellingPrice}
                  afterCost={costPerUnit}
                />
              )}

              {/* ── AI Feedback Summary ── */}
              {feedbackSummary && (
                <section className="rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
                  <div className="mb-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-soft">
                      AI Feedback
                    </p>
                    <h2 className="text-base font-extrabold text-ink">
                      What's working & what to improve
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Praises */}
                    <div className="rounded-2xl border border-[#D8F3E1] bg-[#F3F8F4] px-4 py-4 flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-success flex items-center justify-center flex-shrink-0">
                          <ThumbsUp className="h-3.5 w-3.5 text-white" />
                        </div>
                        <p className="text-sm font-extrabold text-success">What's going great 🎉</p>
                      </div>
                      <ul className="flex flex-col gap-2">
                        {feedbackSummary.praises.map((praise, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-success font-bold text-sm mt-0.5 flex-shrink-0">✓</span>
                            <p className="text-xs text-success leading-relaxed">{praise}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {/* Improvements */}
                    <div className="rounded-2xl border border-coral/40 bg-coral-softer px-4 py-4 flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-coral flex items-center justify-center flex-shrink-0">
                          <Lightbulb className="h-3.5 w-3.5 text-white" />
                        </div>
                        <p className="text-sm font-extrabold text-muted">Ideas to level up 🚀</p>
                      </div>
                      <ul className="flex flex-col gap-2">
                        {feedbackSummary.improvements.map((tip, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-coral-dark font-bold text-sm mt-0.5 flex-shrink-0">{i + 1}.</span>
                            <p className="text-xs text-muted leading-relaxed">{tip}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Chat with AI button */}
                  <div className="mt-3">
	                    <button
	                      onClick={chatOpen ? () => setChatOpen(false) : openChat}
	                      className="priceit-feature-cta w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-aqua transition-all group"
	                    >
	                      <div className="flex items-center gap-3">
	                        <div className="h-10 w-10 rounded-full border-2 border-sky-soft bg-white flex items-center justify-center shadow-sm">
	                          <Bot className="h-4 w-4 text-sky-deep" />
	                        </div>
	                        <div className="text-left">
	                          <p className="priceit-cta-badge mb-1">Ask for help</p>
	                          <p className="text-base font-extrabold text-ink">Chat with your AI mentor</p>
	                          <p className="text-xs text-muted">Ask what to improve, test, or try next</p>
	                        </div>
	                      </div>
	                      {chatOpen
	                        ? <span className="priceit-cta-arrow"><ChevronUp className="h-5 w-5" /></span>
	                        : <span className="priceit-cta-arrow"><ChevronDown className="h-5 w-5" /></span>
	                      }
	                    </button>

                    {/* Chat panel */}
                    {chatOpen && (
                      <div className="mt-2 rounded-2xl border border-sky-soft bg-white overflow-hidden priceit-fade-in">
                        {/* Messages */}
                        <div className="flex flex-col gap-3 px-4 py-4 max-h-80 overflow-y-auto">
                          {chatMessages.map((msg, i) => (
                            <ChatBubble key={i} msg={msg} />
                          ))}
                          {chatTyping && <ChatTypingIndicator />}
                          <div ref={chatBottomRef} />
                        </div>

                        {/* Input */}
                        <div className="border-t border-sky-soft px-3 py-3 flex items-center gap-2 bg-aqua-faint">
                          <input
                            ref={chatInputRef}
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                sendChatMessage();
                              }
                            }}
                            placeholder="Ask about your business..."
                            disabled={chatTyping}
                            className="flex-1 rounded-xl border border-sky-soft bg-white px-3 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-coral disabled:opacity-50"
                          />
                          <button
                            onClick={sendChatMessage}
                            disabled={!chatInput.trim() || chatTyping}
                            className="h-9 w-9 rounded-xl bg-coral-dark flex items-center justify-center hover:bg-coral transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                            aria-label="Send message to AI mentor"
                          >
                            <Send className="h-4 w-4 text-white" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* ── Business data ── */}
              <section className="rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
                <div className="mb-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-soft">
                    Business Data
                  </p>
                  <p className="text-sm text-muted font-semibold">
                    See how your pricing turns into money, costs, and profit.
                  </p>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-stretch">
                  <CostPieChart
                    monthlyFixed={totalMonthlyFixed}
                    monthlyVariable={totalVariablePerUnit * unitsPerMonth}
                  />
                  <MonthlyBarChart
                    revenue={sellingPrice * unitsPerMonth}
                    cost={costPerUnit * unitsPerMonth}
                    profit={profitPerUnit * unitsPerMonth}
                  />
                </div>
              </section>

              {/* ── Customer reviews ── */}
              {reviews.length > 0 && (
                <section className="rounded-3xl border border-sky-soft bg-white px-4 py-4 shadow-sm">
                  <div className="mb-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-soft">
                      Customer Reviews
                    </p>
                    <h2 className="text-base font-extrabold text-ink">
                      What people might say ({reviews.length})
                    </h2>
                    <p className="text-[11px] font-semibold text-sky-ink mt-0.5">
                      ⚠️ Fictional scenario — these are AI-imagined reactions, not real customer feedback. Nothing has actually been sold yet.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {reviews.map((r, i) => (
                      <ReviewCard key={i} review={r} />
                    ))}
                  </div>
                </section>
              )}

              {/* ── Next Steps ── */}
              <NextStepsSection steps={nextSteps} />

              {/* ── CTA ── */}
              <div className="flex flex-wrap justify-center gap-3 pt-1 pb-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-2 rounded-xl bg-coral-dark px-5 py-2.5 text-sm font-bold text-white hover:bg-coral transition-colors"
                >
                  <Printer className="h-4 w-4" />
                  Print Business Plan
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
