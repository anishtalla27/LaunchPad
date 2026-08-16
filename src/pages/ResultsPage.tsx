import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ProgressSteps } from "@/components/ui/progress-steps";
import {
  ActionPlan,
  AiMentor,
  AnalysisNotice,
  BusinessSummary,
  CustomerReactions,
  FeedbackSection,
  FinancialOverview,
  ImprovementComparison,
  PrintAction,
  PrintBusinessPlan,
  ResultsHeader,
  SavePlanPanel,
} from "@/components/results/results-report";
import type {
  AIFeedbackSummary,
  AnalysisStatus,
  BusinessRating,
  ChatMessage,
  CustomerReview,
  SaveState,
} from "@/components/results/results-report";
import { useAppState } from "@/context/AppStateContext";
import type { JourneyMode } from "@/context/AppStateContext";
import { generateAI } from "@/lib/ai-provider";
import { businessRatingTemplate, customerReviewsTemplate, mentorResponseTemplate } from "@/lib/ai-templates";
import { storageGetItem } from "@/lib/identity-storage";
import { calculatePricingMetrics, formatMoney } from "@/lib/pricing-math";
import { isServiceProduct } from "@/lib/product-type";
import { hasRecordedCosts } from "@/lib/results-presentation";
import { extractJsonObject } from "@/lib/safe-json";
import { saveCurrentProduct, type SavedProductResults } from "@/lib/saved-products";
import { writeDraftCache } from "@/lib/supabase/draft-cache";

const RESULTS_CACHE_STORAGE_KEY = "launchpad_results_analysis_cache_v1";

interface ResultsAnalysisCache {
  contextKey: string;
  businessRating: BusinessRating;
  feedbackSummary: AIFeedbackSummary;
  reviews: CustomerReview[];
  nextSteps: string[];
  cachedAt: number;
}

type AnalysisSection = "rating" | "feedback" | "reviews" | "nextSteps";
type AnalysisStatuses = Record<AnalysisSection, AnalysisStatus>;

const initialStatuses: AnalysisStatuses = {
  rating: "loading",
  feedback: "loading",
  reviews: "loading",
  nextSteps: "loading",
};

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

function cleanReview(review: CustomerReview): CustomerReview {
  return {
    ...review,
    text: review.text.replace(/\s+/g, " ").replace(/([.!?])(?:\s*[.!?])+/g, "$1").trim(),
  };
}

function normalizedReviewText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function cacheKeyForContext(context: string): string {
  let hash = 0;
  for (let index = 0; index < context.length; index += 1) {
    hash = (hash * 31 + context.charCodeAt(index)) | 0;
  }
  return `v5:${context.length}:${(hash >>> 0).toString(36)}`;
}

function readCachedResults(contextKey: string): ResultsAnalysisCache | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(storageGetItem(RESULTS_CACHE_STORAGE_KEY) ?? "null") as Partial<ResultsAnalysisCache> | null;
    if (!parsed || parsed.contextKey !== contextKey) return null;
    if (!parsed.businessRating || !parsed.feedbackSummary || !Array.isArray(parsed.reviews) || !Array.isArray(parsed.nextSteps)) return null;
    return parsed as ResultsAnalysisCache;
  } catch {
    return null;
  }
}

function writeCachedResults(cache: ResultsAnalysisCache) {
  if (typeof window === "undefined") return;
  writeDraftCache(RESULTS_CACHE_STORAGE_KEY, cache);
}

function buildNextStepsFallback(productName: string, targetCustomer: string, profitPerUnit: number, marginPct: number, costsRecorded: boolean): string[] {
  const name = productName || "your product";
  const customer = targetCustomer || "your target customers";
  const steps = costsRecorded
    ? [
        `Show ${name} to 3 people who match ${customer} and ask what they would change.`,
        `Record the real cost of every input you use for your first 5 products.`,
      ]
    : [
        "Record every material, fee, and other cost before calculating profit.",
        `Show ${name} to 3 people who match ${customer} and ask what they would change.`,
      ];
  if (profitPerUnit <= 0) {
    steps.push("Lower one cost or test a higher price before selling more products.");
    steps.push("Recalculate the plan after changing the price or costs so every sale can earn money.");
  } else if (marginPct < 20) {
    steps.push("Test a small price increase and ask customers whether the product still feels worth it.");
    steps.push("Look for one input you can buy for less without lowering product quality.");
  } else {
    steps.push(`Offer ${name} to a small first group and record how many people decide to buy.`);
    steps.push("Compare your real sales and costs with this plan at the end of the month.");
  }
  return steps.slice(0, 4);
}

function mentionsCostWork(text: string): boolean {
  return /\b(?:add|record|list|enter|check|track)\b[^.]{0,80}\b(?:cost|costs|fee|fees|material|materials|input|inputs)\b/i.test(text);
}

function praisesUnverifiedProfit(text: string): boolean {
  return /\b(?:healthy|strong|great|good|excellent|amazing|profitable|profitability|looking good|high)\b[^.]{0,80}\b(?:profit|margin|earnings?)\b|\b(?:profit|margin|earnings?)\b[^.]{0,80}\b(?:healthy|strong|great|good|excellent|amazing|high)\b|\b(?:making|earning|keeping)\s+(?:plenty|lots?|a lot|good money)\b/i.test(text);
}

function contradictsPhysicalProduct(text: string, isPhysicalPlan: boolean): boolean {
  return isPhysicalPlan && /\b(?:digital product|downloadable|print[- ]at[- ]home|mobile app|website product)\b/i.test(text);
}

function feedbackFallbackFor(
  productName: string,
  targetCustomer: string,
  specialFeature: string,
  sellingPrice: number,
  profitPerUnit: number,
  marginPct: number,
  costsRecorded: boolean
): AIFeedbackSummary {
  return {
    praises: [
      `${productName} has a clear target customer in “${targetCustomer},” which gives the plan a focused starting point.`,
      !costsRecorded
        ? `You entered a $${formatMoney(sellingPrice)} price, which gives the plan a starting point for testing.`
        : profitPerUnit > 0
        ? `At $${formatMoney(sellingPrice)}, each planned sale earns about $${formatMoney(profitPerUnit)} after the full cost of the item.`
        : "You included the product costs and expected sales needed to see that the current price needs more work.",
      specialFeature
        ? `The special feature, ${specialFeature}, gives customers a specific reason to consider the product.`
        : "The product description gives customers a clear idea of what they would receive.",
    ],
    improvements: [
      !costsRecorded
        ? "Add every material, fee, and other cost before treating the profit estimate as real."
        : profitPerUnit <= 0
        ? "The planned price does not cover the full cost per item. Lower a real cost or test a higher price before selling."
        : marginPct < 20
          ? `The ${marginPct.toFixed(1)}% margin leaves little room for unexpected costs. Test a small price increase or find one input to reduce.`
          : "Track the real cost of the first few products so you can confirm that the planned margin matches what happens.",
      `Ask people who match “${targetCustomer}” what would make them choose this product and what price feels fair.`,
      "Start with a small test batch and compare actual sales, costs, and customer comments with this plan.",
    ],
  };
}

export default function ResultsPage() {
  const navigate = useNavigate();
  const { state, setActiveSavedProductId } = useAppState();
  const { productInfo, fixedCosts, variableCosts, pricing, improvementDraft } = state;
  const mode: JourneyMode = state.journeyMode ?? "create";
  const metrics = calculatePricingMetrics(state);
  const costsRecorded = hasRecordedCosts(fixedCosts, variableCosts);
  const isPhysicalPlan = !isServiceProduct(productInfo) && !/digital/i.test(productInfo.category);

  const productInfoComplete =
    productInfo.productName.trim() !== "" &&
    productInfo.productDescription.trim() !== "" &&
    productInfo.targetCustomer.trim() !== "" &&
    productInfo.specialFeature.trim() !== "" &&
    productInfo.category.trim() !== "";
  const missingPricing =
    pricing.sellingPrice === "" || Number(pricing.sellingPrice) <= 0 ||
    pricing.unitsPerMonth === "" || Number(pricing.unitsPerMonth) <= 0;

  const [businessRating, setBusinessRating] = useState<BusinessRating | null>(null);
  const [feedbackSummary, setFeedbackSummary] = useState<AIFeedbackSummary | null>(null);
  const [reviews, setReviews] = useState<CustomerReview[]>([]);
  const [nextSteps, setNextSteps] = useState<string[]>([]);
  const [analysisStatuses, setAnalysisStatuses] = useState<AnalysisStatuses>(initialStatuses);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveMessage, setSaveMessage] = useState("");
  const [reviewsExpanded, setReviewsExpanded] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatTyping, setChatTyping] = useState(false);
  const [lastFailedChat, setLastFailedChat] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const hasRunRef = useRef(false);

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

  const buildContext = useCallback(() => `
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
Fixed costs (monthly total): ${costsRecorded ? `$${formatMoney(metrics.monthlyFixedCost)}` : "Not calculated because no costs are recorded"}
Cost entries recorded: ${costsRecorded ? "Yes" : "No. Profitability cannot be confirmed yet."}
Variable cost per unit: ${costsRecorded ? `$${formatMoney(metrics.variableCostPerUnit)}` : "Not calculated"}
Cost per unit (total): ${costsRecorded ? `$${formatMoney(metrics.fullCostPerUnit)}` : "Not calculated"}
Selling price: $${formatMoney(metrics.sellingPrice)}
Profit per unit: ${costsRecorded ? `$${formatMoney(metrics.profitPerUnit)}` : "Not calculated"}
Profit margin: ${costsRecorded ? `${metrics.marginPct.toFixed(1)}%` : "Not calculated"}
Estimated units per month: ${metrics.unitsPerMonth}
${mode === "improve" ? `
Current (before) price: ${improvementDraft.currentPrice === "" ? "Not provided" : `$${formatMoney(Number(improvementDraft.currentPrice))}`}
Current (before) cost to make one: ${improvementDraft.currentCosts === "" ? "Not provided" : `$${formatMoney(Number(improvementDraft.currentCosts))}`}
Current problem: ${improvementDraft.currentProblem || "Not provided"}
Proposed change: ${improvementDraft.proposedChange || "Not provided"}
Expected benefit of the change: ${improvementDraft.expectedBenefit || "Not provided"}` : ""}
`.trim(), [costsRecorded, existingFixedCostNames, existingMaterialNames, improvementDraft, metrics, mode, productInfo]);

  useEffect(() => {
    if (missingPricing) {
      navigate("/pricing", { replace: true, state: { message: "Set your selling price first, then we can show your results!" } });
      return;
    }
    if (!productInfoComplete) {
      navigate("/setup", { replace: true, state: { message: "Let's finish your product info before we build your results." } });
    }
  }, [missingPricing, navigate, productInfoComplete]);

  const runAnalysis = useCallback(async () => {
    setAnalysisStatuses({ ...initialStatuses });
    const context = buildContext();
    const alreadyHaveRule = alreadyHaveList.length > 0
      ? `\n- The user ALREADY has these materials/costs: ${alreadyHaveList.join(", ")}. Do not recommend adding, buying, or including them again.`
      : "";
    const formatRule = isPhysicalPlan
      ? "\n- This is a physical product. Never call it digital, downloadable, an app, a website, or print-at-home."
      : "";
    // With no cost entries the profit and margin are arithmetic on zero, not a real
    // result. Without this rule the model congratulated a "100% profit margin" on a
    // plan that had recorded no costs at all.
    const missingCostRule = costsRecorded
      ? ""
      : "\n- No costs are recorded yet, so the profit and margin numbers are not real. Never praise or celebrate the profit, the margin, or having no costs. Treat listing the real costs as the first improvement and the first next step.";

    const analysisPrompt = `You are a friendly business mentor for kids aged 8-14. Build one internally consistent coaching report for this ${mode === "improve" ? "improvement plan" : "new business plan"}. Base every section only on the supplied facts and numbers. LaunchPad calculates the numeric business rating separately with a fixed rubric, so never create or discuss a numeric rating.\n\nBusiness data:\n${context}\n\nReturn ONLY valid JSON in this exact shape:\n{"feedback":{"praises":["...","...","..."],"improvements":["...","...","..."]},"reviews":[{"name":"string","age":number,"rating":number,"text":"2-3 natural sentences","tag":"Love it ❤️" or "Needs work 🔧"}],"nextSteps":["...","...","...","..."]}\n\nRules:\n- Give exactly 3 specific strengths, 3 concrete improvements, 10 fictional reactions, and 4 next steps.\n- Use 6-7 positive and 3-4 constructive reactions. Reactions are hypothetical, not real reviews.\n- Phrase untested outcomes as expectations, never completed facts.\n- Start every next step with a verb.\n- Address missing costs or negative profit before less important advice.\n- Reference real product details and numbers. Do not invent facts.${alreadyHaveRule}${formatRule}${missingCostRule}\n- Use short, age-appropriate language.`;

    const templateInput = {
      productName: productInfo.productName,
      targetCustomer: productInfo.targetCustomer,
      sellingPrice: metrics.sellingPrice,
      costPerUnit: metrics.fullCostPerUnit,
      profitPerUnit: metrics.profitPerUnit,
      marginPct: metrics.marginPct,
      costsRecorded,
    };
    const ratingFallback = businessRatingTemplate(templateInput);
    // The score is always calculated by LaunchPad's fixed financial rubric.
    // AI may vary its coaching language, but identical inputs must never receive
    // a different numeric rating because of model sampling or provider changes.
    setBusinessRating(ratingFallback);
    setAnalysisStatuses((current) => ({ ...current, rating: "success" }));
    const feedbackFallback = feedbackFallbackFor(
      productInfo.productName,
      productInfo.targetCustomer,
      productInfo.specialFeature,
      metrics.sellingPrice,
      metrics.profitPerUnit,
      metrics.marginPct,
      costsRecorded
    );
    const reviewsFallback = customerReviewsTemplate(templateInput).filter(isCustomerReview);
    const stepsFallback = buildNextStepsFallback(productInfo.productName, productInfo.targetCustomer, metrics.profitPerUnit, metrics.marginPct, costsRecorded);

    const combinedFallback = {
      feedback: feedbackFallback,
      reviews: reviewsFallback,
      nextSteps: stepsFallback,
    };

    try {
      const result = await generateAI({
        messages: [{ role: "user", content: analysisPrompt }],
        template: () => JSON.stringify(combinedFallback),
        maxTokens: 2600,
        temperature: 0.1,
        seed: 314159,
        jsonMode: true,
      });
      const parsed = extractJsonObject(result.text);

      const feedbackData = parsed?.feedback && typeof parsed.feedback === "object" && !Array.isArray(parsed.feedback)
        ? parsed.feedback as Record<string, unknown>
        : null;
      const praises = Array.isArray(feedbackData?.praises) ? feedbackData.praises.filter((item): item is string => typeof item === "string") : [];
      const improvements = Array.isArray(feedbackData?.improvements) ? feedbackData.improvements.filter((item): item is string => typeof item === "string") : [];
      const feedbackValid = praises.length >= 2 && improvements.length >= 2 &&
        !contradictsPhysicalProduct([...praises, ...improvements].join(" "), isPhysicalPlan) &&
        (costsRecorded || (mentionsCostWork(improvements[0] ?? "") && !praises.some(praisesUnverifiedProfit)));
      const nextFeedback = feedbackValid ? { praises, improvements } : feedbackFallback;

      const validReviews = Array.isArray(parsed?.reviews) ? parsed.reviews.filter(isCustomerReview).map(cleanReview) : [];
      const uniqueReviewTexts = new Set(validReviews.map((review) => normalizedReviewText(review.text)));
      const reviewsValid = validReviews.length >= 10 &&
        uniqueReviewTexts.size >= 10 &&
        !validReviews.some((review) => contradictsPhysicalProduct(review.text, isPhysicalPlan)) &&
        (costsRecorded || !validReviews.some((review) => praisesUnverifiedProfit(review.text)));
      const nextReviews = reviewsValid ? validReviews.slice(0, 10) : reviewsFallback;

      const validSteps = Array.isArray(parsed?.nextSteps) ? parsed.nextSteps.filter((item): item is string => typeof item === "string") : [];
      const stepsValid = validSteps.length >= 3 &&
        !validSteps.some((step) => contradictsPhysicalProduct(step, isPhysicalPlan)) &&
        (costsRecorded || mentionsCostWork(validSteps[0] ?? ""));
      const nextActions = stepsValid ? validSteps.slice(0, 4) : stepsFallback;
      const providerFallback = result.provider === "template";

      setBusinessRating(ratingFallback);
      setFeedbackSummary(nextFeedback);
      setReviews(nextReviews);
      setNextSteps(nextActions);
      setAnalysisStatuses({
        rating: "success",
        feedback: providerFallback || !feedbackValid ? "fallback" : "success",
        reviews: providerFallback || !reviewsValid ? "fallback" : "success",
        nextSteps: providerFallback || !stepsValid ? "fallback" : "success",
      });
      writeCachedResults({
        contextKey: cacheKeyForContext(context),
        businessRating: ratingFallback,
        feedbackSummary: nextFeedback,
        reviews: nextReviews,
        nextSteps: nextActions,
        cachedAt: Date.now(),
      });
    } catch {
      setBusinessRating(ratingFallback);
      setFeedbackSummary(feedbackFallback);
      setReviews(reviewsFallback);
      setNextSteps(stepsFallback);
      setAnalysisStatuses({ rating: "success", feedback: "fallback", reviews: "fallback", nextSteps: "fallback" });
    }
  }, [alreadyHaveList, buildContext, costsRecorded, isPhysicalPlan, metrics, mode, productInfo]);

  useEffect(() => {
    if (missingPricing || !productInfoComplete || hasRunRef.current) return;
    hasRunRef.current = true;
    const cached = readCachedResults(cacheKeyForContext(buildContext()));
    if (cached) {
      setBusinessRating(cached.businessRating);
      setFeedbackSummary(cached.feedbackSummary);
      setReviews(cached.reviews);
      setNextSteps(cached.nextSteps);
      setAnalysisStatuses({ rating: "cached", feedback: "cached", reviews: "cached", nextSteps: "cached" });
      return;
    }
    void runAnalysis();
  }, [buildContext, missingPricing, productInfoComplete, runAnalysis]);

  useEffect(() => {
    if (chatOpen) chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatOpen, chatTyping]);

  const openOrCloseChat = useCallback(() => {
    setChatOpen((open) => !open);
    if (chatMessages.length === 0) {
      setChatMessages([{ role: "assistant", content: `Hi! I know the plan for **${productInfo.productName}**. Ask me about its price, costs, customers, testing, or next steps.` }]);
    }
  }, [chatMessages.length, productInfo.productName]);

  const askMentor = useCallback(async (retryText?: string) => {
    const text = (retryText ?? chatInput).trim();
    if (!text || chatTyping) return;
    const nextMessages = retryText ? chatMessages : [...chatMessages, { role: "user" as const, content: text }];
    if (!retryText) {
      setChatMessages(nextMessages);
      setChatInput("");
    }
    setChatTyping(true);
    try {
      const missingCostMentorRule = costsRecorded
        ? ""
        : " No costs are recorded. Never describe profit or margin as good, healthy, strong, or confirmed. If asked about profit, say it cannot be calculated yet and make recording costs the first action.";
      const result = await generateAI({
        messages: [
          { role: "system", content: `You are Biz Bot, a friendly business mentor for kids aged 8-14. Use only this business data:\n\n${buildContext()}\n\nAnswer in 2-4 short, clear sentences. Do not invent facts.${missingCostMentorRule}` },
          ...nextMessages.slice(-10).map((message) => ({ role: message.role, content: message.content })),
        ],
        template: () => mentorResponseTemplate({
          productName: productInfo.productName,
          targetCustomer: productInfo.targetCustomer,
          sellingPrice: metrics.sellingPrice,
          costPerUnit: metrics.fullCostPerUnit,
          profitPerUnit: metrics.profitPerUnit,
          marginPct: metrics.marginPct,
          costsRecorded,
        }, text),
        maxTokens: 220,
        temperature: 0.1,
        seed: 161803,
      });
      const safeText = !costsRecorded
        ? praisesUnverifiedProfit(result.text)
          ? "First, record every material, fee, and other cost. Profit and margin cannot be confirmed until those real costs are added."
          : `First, record every material, fee, and other cost so LaunchPad can calculate the plan safely. ${result.text}`
        : result.text;
      setChatMessages((current) => [...current, { role: "assistant", content: safeText }]);
      setLastFailedChat(result.provider === "template" ? text : null);
    } catch {
      const fallback = costsRecorded
        ? "I could not reach the live mentor. Compare this question with your price, full cost per item, and target customer before changing the plan."
        : "First, record every material, fee, and other cost. I could not reach the live mentor, and profit or margin cannot be calculated safely until those costs are added.";
      setChatMessages((current) => [...current, { role: "assistant", content: fallback }]);
      setLastFailedChat(text);
    } finally {
      setChatTyping(false);
    }
  }, [buildContext, chatInput, chatMessages, chatTyping, costsRecorded, metrics.fullCostPerUnit, metrics.marginPct, metrics.profitPerUnit, metrics.sellingPrice, productInfo.productName, productInfo.targetCustomer]);

  const buildSavedResults = useCallback((): SavedProductResults | undefined => {
    if (!businessRating || !feedbackSummary) return undefined;
    return {
      contextKey: cacheKeyForContext(buildContext()),
      businessRating,
      feedbackSummary,
      reviews,
      nextSteps,
      cachedAt: Date.now(),
    };
  }, [buildContext, businessRating, feedbackSummary, nextSteps, reviews]);

  const persistCurrentProduct = useCallback(async () => {
    setSaveState("saving");
    setSaveMessage("");
    await Promise.resolve();
    try {
      const saved = saveCurrentProduct(state, {
        existingId: state.activeSavedProductId,
        results: buildSavedResults(),
      });
      if (!saved) throw new Error("NO_PRODUCT_DATA");
      setActiveSavedProductId(saved.id);
      setSaveState("saved");
      setSaveMessage("Saved to My Business. Future saves will update this product.");
      return saved;
    } catch {
      setSaveState("error");
      setSaveMessage("We could not save this product. Your report is still open, so you can try again.");
      return null;
    }
  }, [buildSavedResults, setActiveSavedProductId, state]);

  const handleAddAnother = useCallback(async () => {
    const saved = await persistCurrentProduct();
    if (saved) navigate("/create");
  }, [navigate, persistCurrentProduct]);

  if (missingPricing || !productInfoComplete) return null;

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#F8FAFB] text-ink launchpad-fade-in">
      <PrintBusinessPlan
        mode={mode}
        product={productInfo}
        metrics={metrics}
        variableCosts={variableCosts}
        rating={businessRating}
        feedback={feedbackSummary}
        steps={nextSteps}
        improvement={improvementDraft}
        costsRecorded={costsRecorded}
      />
      <ResultsHeader
        onBack={() => navigate("/setup/pricing")}
        onProducts={() => navigate("/tracker?tab=products")}
        onTracker={() => navigate("/tracker")}
      />
      <main id="main-content" className="results-screen-only mx-auto w-full max-w-[1280px] px-4 pb-10 pt-4 sm:px-6 lg:px-10 lg:pt-6">
        <ProgressSteps currentStep={5} mode={mode} />
        <div className="mt-5 space-y-5 sm:space-y-6">
          <BusinessSummary
            mode={mode}
            product={productInfo}
            metrics={metrics}
            rating={businessRating}
            costsRecorded={costsRecorded}
            onPricing={() => navigate("/setup/pricing")}
          />
          <AnalysisNotice statuses={Object.values(analysisStatuses)} onRetry={() => void runAnalysis()} />
          <SavePlanPanel
            saveState={saveState}
            message={saveMessage}
            onSave={() => void persistCurrentProduct()}
            onProducts={() => navigate("/tracker?tab=products")}
            onAddAnother={() => void handleAddAnother()}
            onContinue={() => navigate("/setup")}
          />
          {mode === "improve" && (improvementDraft.currentPrice !== "" || improvementDraft.currentCosts !== "") && (
            <ImprovementComparison draft={improvementDraft} metrics={metrics} costsRecorded={costsRecorded} />
          )}
          <FinancialOverview product={productInfo} metrics={metrics} variableCosts={variableCosts} costsRecorded={costsRecorded} />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
            <FeedbackSection feedback={feedbackSummary} status={analysisStatuses.feedback} />
            <ActionPlan steps={nextSteps} status={analysisStatuses.nextSteps} onTracker={() => navigate("/tracker")} />
          </div>
          <AiMentor
            open={chatOpen}
            messages={chatMessages}
            input={chatInput}
            typing={chatTyping}
            retryAvailable={Boolean(lastFailedChat)}
            bottomRef={chatBottomRef}
            onToggle={openOrCloseChat}
            onInput={setChatInput}
            onSubmit={() => void askMentor()}
            onRetry={() => lastFailedChat && void askMentor(lastFailedChat)}
          />
          <CustomerReactions
            reviews={reviews}
            status={analysisStatuses.reviews}
            expanded={reviewsExpanded}
            onToggle={() => setReviewsExpanded((expanded) => !expanded)}
          />
          <PrintAction onPrint={() => window.print()} />
        </div>
      </main>
    </div>
  );
}
