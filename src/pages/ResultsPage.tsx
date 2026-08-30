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
import { customerReviewsTemplate, mentorResponseTemplate } from "@/lib/ai-templates";
import { applyRewrites, evaluateBusinessPlan } from "@/lib/business-evaluation";
import type { BusinessEvaluation, Finding } from "@/lib/business-evaluation";
import { storageGetItem } from "@/lib/identity-storage";
import { calculatePricingMetrics } from "@/lib/pricing-math";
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

function mentionsCostWork(text: string): boolean {
  return /\b(?:add|record|list|enter|check|track)\b[^.]{0,80}\b(?:cost|costs|fee|fees|material|materials|input|inputs)\b/i.test(text);
}

function praisesUnverifiedProfit(text: string): boolean {
  return /\b(?:healthy|strong|great|good|excellent|amazing|profitable|profitability|looking good|high)\b[^.]{0,80}\b(?:profit|margin|earnings?)\b|\b(?:profit|margin|earnings?)\b[^.]{0,80}\b(?:healthy|strong|great|good|excellent|amazing|high)\b|\b(?:making|earning|keeping)\s+(?:plenty|lots?|a lot|good money)\b/i.test(text);
}

function contradictsPhysicalProduct(text: string, isPhysicalPlan: boolean): boolean {
  return isPhysicalPlan && /\b(?:digital product|downloadable|print[- ]at[- ]home|mobile app|website product)\b/i.test(text);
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

  const evaluation: BusinessEvaluation = useMemo(
    () =>
      evaluateBusinessPlan({
        mode,
        productInfo,
        fixedCosts,
        variableCosts,
        improvementDraft,
        metrics,
        costsRecorded,
      }),
    // `metrics` is recomputed on every render, so depend on the plan inputs it
    // is derived from instead of the object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, productInfo, fixedCosts, variableCosts, improvementDraft, pricing, costsRecorded]
  );

  const alreadyHaveList = useMemo(
    () =>
      [...variableCosts, ...fixedCosts]
        .map((item) => item.name.trim())
        .filter(Boolean),
    [fixedCosts, variableCosts]
  );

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

    // LaunchPad has already decided the rating and every finding. The model is
    // only asked to re-word them, which is what makes two accounts with the same
    // plan receive the same analysis instead of two different opinions.
    const numbered = (findings: Finding[]) =>
      findings.map((item, index) => `${index + 1}. ${item.text}`).join("\n");

    const alreadyHaveRule = alreadyHaveList.length > 0
      ? `\n- The user ALREADY has these materials/costs: ${alreadyHaveList.join(", ")}. Never suggest buying or adding them again.`
      : "";
    const formatRule = isPhysicalPlan
      ? "\n- This is a physical product. Never call it digital, downloadable, an app, a website, or print-at-home."
      : "";
    // With no cost entries the profit and margin are arithmetic on zero, not a real
    // result. Without this rule the model congratulated a "100% profit margin" on a
    // plan that had recorded no costs at all.
    const missingCostRule = costsRecorded
      ? ""
      : "\n- No costs are recorded, so the profit and margin are not real. Never praise or celebrate profit, margin, or having no costs.";

    const analysisPrompt = [
      `You are a warm business coach writing for a kid aged 8-14 who is ${mode === "improve" ? "improving an existing product" : "starting a new product"}.`,
      "",
      "LaunchPad has already analysed this plan with a fixed rubric. The findings below are FINAL. Do not add, remove, merge, reorder, or re-judge them, and never change a number, a name, or the meaning of a sentence.",
      "",
      "Your only jobs:",
      "1. Rewrite each numbered finding in warmer, simpler language a 10-year-old reads easily. Keep it to 1-2 sentences and copy every number exactly as written, including the $ sign and the decimals.",
      "2. Write 10 short, fictional customer reactions to the product.",
      "",
      "Business facts (the only facts you may use):",
      evaluation.diagnostics,
      "",
      "STRENGTHS to rewrite, in this exact order:",
      numbered(evaluation.strengths),
      "",
      "IMPROVEMENTS to rewrite, in this exact order:",
      numbered(evaluation.improvements),
      "",
      "NEXT STEPS to rewrite, in this exact order (each must still start with a verb):",
      numbered(evaluation.nextSteps),
      "",
      'Return ONLY valid JSON in this exact shape:',
      '{"feedback":{"praises":["rewrite of strength 1","rewrite of strength 2","..."],"improvements":["rewrite of improvement 1","..."]},"reviews":[{"name":"string","age":number,"rating":number,"text":"2-3 natural sentences","tag":"Love it ❤️" or "Needs work 🔧"}],"nextSteps":["rewrite of next step 1","..."]}',
      "",
      "Rules:",
      `- "praises" must have exactly ${evaluation.strengths.length} items, "improvements" exactly ${evaluation.improvements.length}, and "nextSteps" exactly ${evaluation.nextSteps.length}, matching the findings above one to one.`,
      "- Give exactly 10 reactions: 6 or 7 positive and 3 or 4 constructive. They are hypothetical, not real reviews.",
      "- Reactions must reference the real product, its price, or its special feature, and must not invent facts or repeat each other.",
      "- Phrase untested outcomes as expectations, never as things that already happened.",
      "- Never state or discuss the numeric business rating.",
      `${alreadyHaveRule}${formatRule}${missingCostRule}`,
      "- Use short, age-appropriate language.",
    ].join("\n");

    const templateInput = {
      productName: productInfo.productName,
      targetCustomer: productInfo.targetCustomer,
      sellingPrice: metrics.sellingPrice,
      costPerUnit: metrics.fullCostPerUnit,
      profitPerUnit: metrics.profitPerUnit,
      marginPct: metrics.marginPct,
      costsRecorded,
    };
    // The score and every finding come from LaunchPad's fixed rubric. AI may vary
    // the wording, but identical inputs must never receive a different rating or
    // different advice because of model sampling or a provider change.
    const ratingResult: BusinessRating = { rating: evaluation.rating, verdict: evaluation.verdict };
    setBusinessRating(ratingResult);
    setAnalysisStatuses((current) => ({ ...current, rating: "success" }));

    const feedbackFallback: AIFeedbackSummary = {
      praises: evaluation.strengths.map((item) => item.text),
      improvements: evaluation.improvements.map((item) => item.text),
    };
    const stepsFallback = evaluation.nextSteps.map((item) => item.text);
    const reviewsFallback = customerReviewsTemplate(templateInput).filter(isCustomerReview);

    const combinedFallback = {
      feedback: feedbackFallback,
      reviews: reviewsFallback,
      nextSteps: stepsFallback,
    };

    // A rewrite is rejected when it drifts from the plan, whatever the model's
    // reason: LaunchPad's own sentence is used for that one line instead.
    const rewriteIsSafe = (text: string) =>
      !contradictsPhysicalProduct(text, isPhysicalPlan) && (costsRecorded || !praisesUnverifiedProfit(text));

    try {
      const result = await generateAI({
        messages: [{ role: "user", content: analysisPrompt }],
        template: () => JSON.stringify(combinedFallback),
        maxTokens: 2600,
        temperature: 0,
        seed: 314159,
        jsonMode: true,
      });
      const parsed = extractJsonObject(result.text);
      const providerFallback = result.provider === "template";

      const feedbackData = parsed?.feedback && typeof parsed.feedback === "object" && !Array.isArray(parsed.feedback)
        ? parsed.feedback as Record<string, unknown>
        : null;
      const praiseRewrite = applyRewrites(evaluation.strengths, feedbackData?.praises, rewriteIsSafe);
      const improvementRewrite = applyRewrites(evaluation.improvements, feedbackData?.improvements, rewriteIsSafe);
      const nextFeedback: AIFeedbackSummary = {
        praises: praiseRewrite.text,
        improvements: improvementRewrite.text,
      };

      // The first improvement and the first next step carry the missing-cost
      // warning, so they are held to the stricter wording check as well.
      const stepRewrite = applyRewrites(evaluation.nextSteps, parsed?.nextSteps, (text, item) => {
        if (!rewriteIsSafe(text)) return false;
        if (!costsRecorded && item.id === "step-record-costs" && !mentionsCostWork(text)) return false;
        return /^[A-Za-z]/.test(text);
      });
      const nextActions = stepRewrite.text;

      const validReviews = Array.isArray(parsed?.reviews) ? parsed.reviews.filter(isCustomerReview).map(cleanReview) : [];
      const uniqueReviewTexts = new Set(validReviews.map((review) => normalizedReviewText(review.text)));
      const reviewsValid = validReviews.length >= 10 &&
        uniqueReviewTexts.size >= 10 &&
        !validReviews.some((review) => contradictsPhysicalProduct(review.text, isPhysicalPlan)) &&
        (costsRecorded || !validReviews.some((review) => praisesUnverifiedProfit(review.text)));
      const nextReviews = reviewsValid ? validReviews.slice(0, 10) : reviewsFallback;

      setBusinessRating(ratingResult);
      setFeedbackSummary(nextFeedback);
      setReviews(nextReviews);
      setNextSteps(nextActions);
      // A per-line wording swap is not a degraded report: the substance is
      // LaunchPad's either way. Only a provider failure, or a section the model
      // contributed nothing usable to, counts as running on offline guidance.
      const feedbackUsed = praiseRewrite.usedCount + improvementRewrite.usedCount;
      setAnalysisStatuses({
        rating: "success",
        feedback: providerFallback || feedbackUsed === 0 ? "fallback" : "success",
        reviews: providerFallback || !reviewsValid ? "fallback" : "success",
        nextSteps: providerFallback || stepRewrite.usedCount === 0 ? "fallback" : "success",
      });
      writeCachedResults({
        contextKey: evaluation.fingerprint,
        businessRating: ratingResult,
        feedbackSummary: nextFeedback,
        reviews: nextReviews,
        nextSteps: nextActions,
        cachedAt: Date.now(),
      });
    } catch {
      setBusinessRating(ratingResult);
      setFeedbackSummary(feedbackFallback);
      setReviews(reviewsFallback);
      setNextSteps(stepsFallback);
      setAnalysisStatuses({ rating: "success", feedback: "fallback", reviews: "fallback", nextSteps: "fallback" });
    }
  }, [alreadyHaveList, costsRecorded, evaluation, isPhysicalPlan, metrics, mode, productInfo]);

  useEffect(() => {
    if (missingPricing || !productInfoComplete || hasRunRef.current) return;
    hasRunRef.current = true;
    const cached = readCachedResults(evaluation.fingerprint);
    if (cached) {
      setBusinessRating(cached.businessRating);
      setFeedbackSummary(cached.feedbackSummary);
      setReviews(cached.reviews);
      setNextSteps(cached.nextSteps);
      setAnalysisStatuses({ rating: "cached", feedback: "cached", reviews: "cached", nextSteps: "cached" });
      return;
    }
    void runAnalysis();
  }, [evaluation.fingerprint, missingPricing, productInfoComplete, runAnalysis]);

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
          { role: "system", content: `You are Biz Bot, a friendly business mentor for kids aged 8-14. Use only this business data, which LaunchPad has already calculated:\n\n${evaluation.diagnostics}\n\nEvery number above is final. Never recalculate, round, or estimate one, and never invent a fact that is not listed. If the answer is not in the data, say what the user would need to record first. Answer in 2-4 short, clear sentences.${missingCostMentorRule}` },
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
  }, [chatInput, chatMessages, chatTyping, costsRecorded, evaluation.diagnostics, metrics.fullCostPerUnit, metrics.marginPct, metrics.profitPerUnit, metrics.sellingPrice, productInfo.productName, productInfo.targetCustomer]);

  const buildSavedResults = useCallback((): SavedProductResults | undefined => {
    if (!businessRating || !feedbackSummary) return undefined;
    return {
      contextKey: evaluation.fingerprint,
      businessRating,
      feedbackSummary,
      reviews,
      nextSteps,
      cachedAt: Date.now(),
    };
  }, [businessRating, evaluation.fingerprint, feedbackSummary, nextSteps, reviews]);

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
