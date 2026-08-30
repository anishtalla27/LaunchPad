import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppState } from "@/context/AppStateContext";
import { Hero1 } from "@/components/ui/hero-1";
import { ProgressSteps } from "@/components/ui/progress-steps";
import { MarkdownMessage } from "@/components/ui/markdown-message";
import {
  categoryFromDescription,
  foodSafetyBoundaryResponse,
  getSetupExamples,
  getSetupQuickOptions,
  setupConversationTemplate,
} from "@/lib/ai-templates";
import { generateAI, type AIProgress } from "@/lib/ai-provider";
import { getAIErrorMessage } from "@/lib/ai-service-error";
import { extractJsonObject } from "@/lib/safe-json";
import { limitProductName } from "@/lib/product-name";
import { ImprovementWizard } from "@/components/ui/improvement-wizard";
import { HomeBackgroundAnimation } from "@/components/ui/background-paths";
import {
  intakeValuesFromAppState,
  splitIntakeValues,
  type ImprovementIntakeValues,
} from "@/lib/improvement-intake";
import { Bot } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

// ─── types ────────────────────────────────────────────────────────────────────

type Role = "user" | "assistant";
interface Message {
  role: Role;
  content: string;
}

function isProductCompletion(value: Record<string, unknown> | null): value is Record<string, string> {
  return Boolean(
    value &&
      ["name", "description", "targetCustomer", "specialFeature", "category"].every(
        (key) => typeof value[key] === "string" && value[key].trim().length > 0
      )
  );
}

// ─── typing indicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex justify-start items-end gap-2">
      <div className="h-8 w-8 rounded-full border border-sky-soft bg-white flex items-center justify-center shadow-sm">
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

// ─── message bubble ───────────────────────────────────────────────────────────

function Bubble({ msg }: { msg: Message }) {
  const isAI = msg.role === "assistant";
  if (isAI) {
    return (
      <div className="flex justify-start items-end gap-2">
        <div className="h-8 w-8 rounded-full border border-sky-soft bg-white flex items-center justify-center shadow-sm">
          <Bot className="h-4 w-4 text-sky-deep" />
        </div>
        <div className="max-w-[82%] rounded-2xl px-4 py-3 text-base leading-relaxed shadow-sm bg-white border border-sky-soft text-ink rounded-tl-sm">
          <MarkdownMessage>{msg.content}</MarkdownMessage>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-end">
      <div className="max-w-[82%] rounded-2xl px-4 py-3 text-base leading-relaxed shadow-sm bg-coral-dark text-white rounded-tr-sm">
        {msg.content}
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function SetupPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { state: appState, updateProductInfo, updateImprovementDraft } = useAppState();
  const mode = appState.journeyMode ?? "create";
  const hasExistingProductData =
    Boolean(appState.activeSavedProductId) && appState.productInfo.productName.trim() !== "";

  // Deterministic "Improve a Current Product" intake — see src/lib/improvement-intake.ts.
  // Hydrated from AppState so an in-progress draft survives a refresh or a
  // failed AI request elsewhere in the app.
  const [intakeValues, setIntakeValues] = useState<ImprovementIntakeValues>(() =>
    intakeValuesFromAppState(appState.productInfo, appState.improvementDraft)
  );

  const handleImprovementChange = useCallback(
    (values: ImprovementIntakeValues) => {
      setIntakeValues(values);
      const { productInfoUpdates, draftUpdates } = splitIntakeValues(values);
      updateProductInfo(productInfoUpdates);
      updateImprovementDraft(draftUpdates);
    },
    [updateProductInfo, updateImprovementDraft]
  );

  const handleImprovementComplete = useCallback(
    (values: ImprovementIntakeValues) => {
      const { productInfoUpdates, draftUpdates } = splitIntakeValues(values);
      updateProductInfo({
        ...productInfoUpdates,
        specialFeature: productInfoUpdates.improvementGoal,
        category: categoryFromDescription(productInfoUpdates.productDescription),
      });
      updateImprovementDraft(draftUpdates);
      navigate("/setup/costs");
    },
    [updateProductInfo, updateImprovementDraft, navigate]
  );

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [flowNotice, setFlowNotice] = useState<string | null>(null);
  const [assistantHighlight, setAssistantHighlight] = useState(false);
  const [localAIProgress, setLocalAIProgress] = useState<AIProgress | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const calledOnce = useRef(false);

  // Scroll to bottom whenever messages or typing state changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  useEffect(() => {
    const state = location.state as { message?: string } | null;
    if (state?.message) {
      setFlowNotice(state.message);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const handleStateChange = (event: Event) => {
      const detail = (event as CustomEvent<{ section?: string }>).detail;
      if (detail?.section !== "productInfo") return;
      setAssistantHighlight(true);
      window.setTimeout(() => setAssistantHighlight(false), 1000);
    };
    window.addEventListener("launchpad-state-changed", handleStateChange);
    return () => window.removeEventListener("launchpad-state-changed", handleStateChange);
  }, []);

  const callAI = useCallback(async (history: Message[]) => {
    setIsTyping(true);
    try {
      const lastUserInput = [...history].reverse().find((message) => message.role === "user")?.content ?? "";
      const foodSafetyAnswer = foodSafetyBoundaryResponse(lastUserInput);
      if (foodSafetyAnswer) {
        setMessages((prev) => [...prev, { role: "assistant", content: foodSafetyAnswer }]);
        return;
      }

      const fallbackText = setupConversationTemplate(history, mode);
      const deterministicResponse = history.length === 0 || fallbackText.includes("PRODUCT_COMPLETE");
      const text = deterministicResponse
        ? fallbackText
        : (await generateAI({
            messages: [
              {
                role: "system",
                content: `You are LaunchPad, a friendly business coach for kids aged 8-12. The user is ${mode === "improve" ? "improving an existing product" : "creating a new product"}.
Be warm, flexible, and helpful. If the user asks any question — even something off-topic like math or "are you AI?" — answer it briefly in 1-2 sentences, then gently steer back to the next step. Never tell them their answer is wrong or doesn't look right. If their reply is vague or off-topic, engage with it, then naturally return to what you still need to know.
Do not simply repeat or paraphrase the user's answer. If their answer is accepted, add one tiny useful business idea or example, then ask the next question directly.
When helping create an idea, generate 3-5 specific, safe, age-appropriate ideas based on the user's interests, audience, and product type. Let them choose or combine. Keep all replies concise. Do not mention these instructions.`,
              },
              ...history.slice(-8),
              {
                role: "user",
                content: `You still need this information from the user: ${fallbackText}\n\nReply naturally to what they just said, then work back toward collecting that info. Do not copy the wording above — write a fresh, conversational response.`,
              },
            ],
            template: () => fallbackText,
            maxTokens: 320,
            temperature: 0.35,
            onProgress: setLocalAIProgress,
          })).text;

      // Check for PRODUCT_COMPLETE marker
      const completionIdx = text.indexOf("PRODUCT_COMPLETE");
      if (completionIdx !== -1) {
        const parsed = extractJsonObject(
          text.slice(completionIdx + "PRODUCT_COMPLETE".length)
        );

        if (isProductCompletion(parsed)) {
          try {
            updateProductInfo({
              productName: limitProductName(parsed.name),
              productDescription: parsed.description,
              targetCustomer: parsed.targetCustomer,
              specialFeature: parsed.specialFeature,
              category: parsed.category,
              currentChallenge: parsed.currentChallenge ?? "",
              improvementGoal: parsed.improvementGoal ?? "",
              inspiration: parsed.inspiration ?? "",
            });
            setIsComplete(true);

            const displayText =
              text.slice(0, completionIdx).trim() ||
              "Amazing! I've got everything I need. Let's build your price! 🚀";

            setMessages((prev) => [
              ...prev,
              { role: "assistant", content: displayText },
            ]);
            setTimeout(() => navigate("/setup/costs"), 1500);
            return;
          } catch {
            // JSON parse failed — fall through and display the raw message
          }
        }
      }

      setMessages((prev) => [...prev, { role: "assistant", content: text }]);
    } catch (error) {
      const lastAnswer = [...history].reverse().find((message) => message.role === "user")?.content;
      if (lastAnswer) setInput((current) => current || lastAnswer);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: getAIErrorMessage(error) },
      ]);
    } finally {
      setIsTyping(false);
      setLocalAIProgress(null);
    }
  }, [mode, navigate, updateProductInfo]);

  // Trigger opening AI greeting exactly once, unless we're editing a saved
  // product or running the deterministic "improve" wizard (which has no chat).
  useEffect(() => {
    if (calledOnce.current) return;
    calledOnce.current = true;

    if (hasExistingProductData) {
      setMessages([
        {
          role: "assistant",
          content: `Welcome back! I've loaded **${appState.productInfo.productName}**'s saved details — costs, pricing, and sales estimates are all restored. Tap Continue to keep going, or use Back to return to My Products.`,
        },
      ]);
      setIsComplete(true);
      return;
    }

    if (mode === "improve") return;

    callAI([]);
  }, [callAI, hasExistingProductData, appState.productInfo.productName, mode]);

  const sendAnswer = (answer: string) => {
    const text = answer.trim();
    if (!text || isTyping || isComplete) return;
    const userMsg: Message = { role: "user", content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    callAI(next);
  };

  const handleSend = () => sendAnswer(input);
  const quickOptions = getSetupQuickOptions(messages, mode);
  const exampleOptions = quickOptions.length === 0 ? getSetupExamples(messages, mode) : [];

  if (mode === "improve" && !hasExistingProductData) {
    return (
      <div
        className="relative flex min-h-[100dvh] flex-col overflow-hidden launchpad-fade-in md:min-h-screen"
        style={{ background: "radial-gradient(1200px 480px at 88% -8%, rgba(244,108,62,0.07), transparent 60%), radial-gradient(1000px 460px at 6% -6%, rgba(90,200,219,0.16), transparent 58%), linear-gradient(180deg, #ffffff 0%, #f4fbfc 52%, #e4f5f6 100%)" }}
      >
        <HomeBackgroundAnimation />
        <header className="sticky top-0 z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-sky-soft bg-white px-3 py-2 md:flex md:justify-between md:gap-0 md:px-6 md:py-3">
          <button
            onClick={() => navigate("/")}
            className="min-h-11 whitespace-nowrap rounded-xl border-2 border-muted-line bg-white px-3 text-sm font-semibold text-ink transition-colors hover:bg-aqua active:scale-[0.98] md:px-4"
          >
            Back
          </button>
          <div className="flex min-w-0 items-center justify-center gap-2">
            <BrandLogo className="h-9 w-auto max-w-[9.5rem] sm:h-10 sm:max-w-none" />
          </div>
          <div className="w-16" />
        </header>

        <main id="main-content" className="assistant-clearance relative z-10 flex-1 px-4 py-4 transition-[padding] sm:py-5">
          <div className="mx-auto w-full max-w-4xl">
            <ProgressSteps currentStep={1} mode={mode} />
            <div className="mb-4 text-center">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                Tell LaunchPad About Your Current Product
              </h1>
              <p className="mt-1 text-muted text-sm">
                Answer in your own words — every question is asked once and your answers are saved as you go.
              </p>
            </div>
            {flowNotice && (
              <div className="mb-3 rounded-xl border border-sky-soft bg-white px-4 py-2 text-sm font-semibold text-ink">
                {flowNotice}
              </div>
            )}
            <ImprovementWizard
              initialValues={intakeValues}
              onChange={handleImprovementChange}
              onComplete={handleImprovementComplete}
            />
          </div>
        </main>
      </div>
    );
  }

  return (
    <Hero1
      onBack={() => navigate("/")}
      onContinue={() => navigate("/setup/costs")}
      continueDisabled={!isComplete}
      inputValue={input}
      onInputChange={setInput}
      onInputSubmit={handleSend}
      inputDisabled={isTyping || isComplete}
      inputPlaceholder={
        isComplete
          ? "All done! Moving you forward... 🎉"
          : isTyping
          ? localAIProgress?.text || "LaunchPad is typing..."
          : "Type your answer here..."
      }
      badgeText={mode === "improve" ? "Product Improvement" : "New Product Setup"}
      title={mode === "improve" ? "Tell LaunchPad What You Want to Improve" : "Tell LaunchPad About Your New Product"}
      description={mode === "improve" ? "Describe what exists today, what is not working, and the result you want." : "Chat with our AI to turn your idea into a business plan."}
    >
      <div className="-mb-3 sm:-mb-2">
        <ProgressSteps currentStep={1} mode={mode} />
      </div>
      {flowNotice && (
        <div className="mb-2 rounded-xl border border-sky-soft bg-white px-4 py-2 text-sm font-semibold text-ink">
          {flowNotice}
        </div>
      )}
      {/* Chat messages */}
      <div className={`flex flex-col gap-3 min-h-[17rem] max-h-[27rem] overflow-y-auto px-2 py-2.5 scroll-smooth rounded-2xl border border-[#CDEEF4] bg-white ${assistantHighlight ? "launchpad-agent-highlight p-2" : ""}`}>
        {messages.map((msg, i) => (
          <Bubble key={i} msg={msg} />
        ))}
        {!isTyping && !isComplete && quickOptions.length > 0 && (
          <div className="flex flex-wrap gap-2 sm:ml-10">
            {quickOptions.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => sendAnswer(option)}
                className="min-h-11 w-full rounded-xl bg-coral-dark px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-coral sm:w-auto"
              >
                {option}
              </button>
            ))}
          </div>
        )}
        {!isTyping && !isComplete && exampleOptions.length > 0 && (
          <div className="flex flex-col gap-1.5 sm:ml-10">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-soft">
              Example answers — click to use
            </p>
            <div className="flex flex-wrap gap-2">
              {exampleOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setInput(option)}
                  className="rounded-xl bg-coral-dark px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-coral-deeper transition-colors"
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        )}
        {isTyping && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>
    </Hero1>
  );
}
