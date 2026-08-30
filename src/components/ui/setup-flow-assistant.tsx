import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bot, MessageCircle, Send, X } from "lucide-react";
import { useAppState } from "@/context/AppStateContext";
import { AssistantSafety, type AssistantActivityItem } from "@/components/ui/assistant-safety";
import { SETUP_ASSISTANT_OPEN_EVENT } from "@/components/ui/setup-assistant-trigger";
import { MarkdownMessage } from "@/components/ui/markdown-message";
import { AI_PROVIDER, generateAI, type AIProgress } from "@/lib/ai-provider";
import {
  foodSafetyBoundaryResponse,
  isCompoundActionRequest,
  proactiveImprovementAdvice,
  setupAssistantTemplate,
} from "@/lib/ai-templates";
 
import { askOpenRouter } from "@/lib/openrouter-ai";
import { extractJsonObject } from "@/lib/safe-json";
import { limitProductName } from "@/lib/product-name";
import { formatMoney } from "@/lib/pricing-math";
import { buildStateSystemNote, fixedCostAnswer } from "@/lib/setup-assistant-grounding";
import type {
  AppState,
  FixedCostCategory,
  FixedCostItem,
  ProductInfo,
  VariableCostItem,
} from "@/context/AppStateContext";

type ChatRole = "user" | "assistant";

interface ChatMessage {
  role: ChatRole;
  content: string;
}

interface ToolCall {
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: unknown;
  };
}

interface ApiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content?: string;
  tool_calls?: ToolCall[];
  name?: string;
  tool_call_id?: string;
}

interface ToastMessage {
  id: string;
  text: string;
}

interface SetupActivity {
  id: string;
  label: string;
  createdAt: number;
  status: "active" | "undone";
  before: AppState;
  after: AppState;
}

interface ToolOutcomeSuccess {
  ok: true;
  result: string;
  toast: string;
}

interface ToolOutcomeError {
  ok: false;
  error: string;
}

type ToolOutcome = ToolOutcomeSuccess | ToolOutcomeError;

const MAX_AGENT_STEPS = 4;
const API_TIMEOUT_MS = 10000;
const ASSISTANT_SEED = 271828;
const FIXED_COST_CATEGORIES: FixedCostCategory[] = [
  "Equipment",
  "Facility Rental",
  "Instructor Fee",
  "Rent",
  "Supplies",
  "Packaging",
  "Other",
];

const SYSTEM_PROMPT = `You are a helpful business assistant for kids aged 8-12 using the LaunchPad app.
You can read and update the user's product information through tool calls.

Rules you must always follow:
1. Always receive the full current product state before responding
2. If a cost with the same name already exists, update it instead of adding a duplicate
3. Never guess missing information -- call ask_clarification instead
4. Validate before acting: amounts must be positive numbers, names must not be empty
5. After every successful tool call, confirm what you changed in one friendly sentence
6. If the user's message is unclear or missing details, always ask_clarification first
7. Keep all messages short and friendly, written for kids aged 8-12
8. Do not reveal hidden reasoning; return only the requested response or JSON
9. For advice, respect the user's constraints and use the current product details. If they ask for an idea that does not cost more, do not suggest a discount, bundle deal, price cut, or any change that lowers the product's margin unless they explicitly ask about pricing.
10. Make advice concrete: give one practical idea, explain why it fits, and say the simplest next step.
11. When the user asks what to test, try, or improve and a product is known, answer first with one low-risk experiment. Do not respond with only questions. You may ask at most one focused follow-up after the experiment.
12. Never decide whether food is safe to serve or give a confident storage-time rule. Tell the child to check the exact recipe and event rules with a parent or teacher and the event organizer.
/no_think`;

const JS_TOOLS = [
  {
    type: "function",
    function: {
      name: "add_fixed_cost",
      description: "Add a fixed cost or update one with the same name. Monthly costs do not use months. One-time costs require months of use.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          amount: { type: "number" },
          type: { type: "string", enum: ["one-time", "monthly"] },
          months: { type: "number" },
          category: { type: "string", enum: FIXED_COST_CATEGORIES },
        },
        required: ["name", "amount", "type", "category"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_variable_cost",
      description: "Add a new variable cost input or update an existing one by name",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          pricePerPack: { type: "number" },
          unitsPerPack: { type: "number" },
          unitsPerProduct: { type: "number" },
        },
        required: ["name", "pricePerPack", "unitsPerPack", "unitsPerProduct"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_selling_price",
      description: "Update the product selling price",
      parameters: {
        type: "object",
        properties: {
          price: { type: "number" },
        },
        required: ["price"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_monthly_sales",
      description: "Update the expected number of products sold per month",
      parameters: {
        type: "object",
        properties: {
          units: { type: "number" },
        },
        required: ["units"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_product_info",
      description: "Update a single product info field",
      parameters: {
        type: "object",
        properties: {
          field: {
            type: "string",
            enum: ["name", "description", "targetCustomer", "specialFeature", "category"],
          },
          value: { type: "string" },
        },
        required: ["field", "value"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "ask_clarification",
      description: "Ask the user for more information before making any changes",
      parameters: {
        type: "object",
        properties: {
          question: { type: "string" },
        },
        required: ["question"],
        additionalProperties: false,
      },
    },
  },
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function parseArgs(input: unknown): Record<string, unknown> | null {
  if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input) as unknown;
      return asRecord(parsed);
    } catch {
      return null;
    }
  }
  return asRecord(input);
}

function getNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getPositiveNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

function cloneAppState(state: AppState): AppState {
  return JSON.parse(JSON.stringify(state)) as AppState;
}

function sameAppState(left: AppState, right: AppState): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function activityLabel(message: string): string {
  return message.trim().replace(/[.]$/, "");
}

function extractToolCalls(message: {
  content?: string;
  tool_calls?: ToolCall[];
  function_call?: { name?: string; arguments?: unknown };
}): ToolCall[] {
  if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
    return message.tool_calls;
  }
  if (message.function_call) {
    return [{ id: `legacy-${Date.now()}`, type: "function", function: message.function_call }];
  }
  return [];
}

function emitStateHighlight(section: "productInfo" | "fixedCosts" | "variableCosts" | "pricing") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("launchpad-state-changed", {
      detail: { section },
    })
  );
}

export function SetupFlowAssistant() {
  const location = useLocation();
  const {
    state,
    updateProductInfo,
    addFixedCost,
    updateFixedCost,
    addVariableCost,
    updateVariableCost,
    updatePricing,
    hydrateState,
  } = useAppState();

  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isResponding, setIsResponding] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [retryInput, setRetryInput] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ChatMessage[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [localAIProgress, setLocalAIProgress] = useState<AIProgress | null>(null);
  const [activities, setActivities] = useState<SetupActivity[]>([]);

  const stateRef = useRef(state);
  const conversationRef = useRef(conversation);
  const panelOpenRef = useRef(isOpen);
  const toastTimeoutsRef = useRef<number[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastInputRef = useRef("");
  const productIdRef = useRef(state.productInfo.id);
  const requestVersionRef = useRef(0);
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const externalTriggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const turnReportRef = useRef<string[]>([]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (productIdRef.current === state.productInfo.id) return;
    productIdRef.current = state.productInfo.id;
    requestVersionRef.current += 1;
    conversationRef.current = [];
    lastInputRef.current = "";
    setConversation([]);
    setInputValue("");
    setRetryInput(null);
    setUnreadCount(0);
    setIsResponding(false);
    setIsOpen(false);
    setLocalAIProgress(null);
    setToasts([]);
    setActivities([]);
  }, [state.productInfo.id]);

  useEffect(() => {
    conversationRef.current = conversation;
  }, [conversation]);

  useEffect(() => {
    panelOpenRef.current = isOpen;
  }, [isOpen]);

  React.useLayoutEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      const focusTarget = externalTriggerRef.current ?? toggleButtonRef.current;
      focusTarget?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) setUnreadCount(0);
  }, [isOpen]);

  // Tells the page to reserve a gutter so the panel never covers a control the
  // child is trying to click. See `.assistant-clearance` in src/index.css.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty("--assistant-panel-width", "21.25rem");
    if (isOpen) root.setAttribute("data-assistant-open", "true");
    else root.removeAttribute("data-assistant-open");
    return () => root.removeAttribute("data-assistant-open");
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation, isResponding, isOpen]);

  useEffect(() => {
    return () => {
      toastTimeoutsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      toastTimeoutsRef.current = [];
    };
  }, []);

  const isSetupRoute = location.pathname.startsWith("/setup");

  useEffect(() => {
    if (!isSetupRoute) return;
    const openFromWorkspace = () => {
      externalTriggerRef.current = document.activeElement as HTMLElement | null;
      setIsOpen(true);
    };
    window.addEventListener(SETUP_ASSISTANT_OPEN_EVENT, openFromWorkspace);
    return () => window.removeEventListener(SETUP_ASSISTANT_OPEN_EVENT, openFromWorkspace);
  }, [isSetupRoute]);

  useEffect(() => {
    if (!isOpen || typeof window === "undefined" || window.innerWidth >= 768) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  const addToast = (text: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, text }]);
    const timeoutId = window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
      toastTimeoutsRef.current = toastTimeoutsRef.current.filter((activeId) => activeId !== timeoutId);
    }, 3200);
    toastTimeoutsRef.current.push(timeoutId);
  };

  const addAssistantMessage = (text: string) => {
    const content = text.trim();
    const fallback = "Can you tell me a little more so I can update that correctly?";
    const message: ChatMessage = { role: "assistant", content: content || fallback };
    setConversation((prev) => [...prev, message]);
    if (!panelOpenRef.current) setUnreadCount((prev) => prev + 1);
    return message;
  };

  const callApi = async (messages: ApiMessage[]) => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
      const message = await askOpenRouter({
        messages,
        tools: JS_TOOLS,
        toolChoice: "auto",
        temperature: 0,
        seed: ASSISTANT_SEED,
        signal: controller.signal,
      });
      return {
        ...message,
        tool_calls: message.tool_calls as ToolCall[] | undefined,
      };
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const recordActivity = (label: string, before: AppState, after: AppState) => {
    if (sameAppState(before, after)) return;
    const createdAt = Date.now();
    setActivities((items) => [
      {
        id: `setup-activity-${createdAt}-${Math.random().toString(36).slice(2, 7)}`,
        label: activityLabel(label),
        createdAt,
        status: "active",
        before,
        after,
      },
      ...items,
    ]);
  };

  const executeTool = (toolName: string, args: Record<string, unknown> | null): ToolOutcome => {
    if (!args) return { ok: false, error: "Invalid tool arguments JSON." };
    const beforeState = cloneAppState(stateRef.current);
    const finishChange = (outcome: ToolOutcomeSuccess): ToolOutcomeSuccess => {
      recordActivity(outcome.result, beforeState, cloneAppState(stateRef.current));
      return outcome;
    };

    if (toolName === "add_fixed_cost") {
      const name = getNonEmptyString(args.name);
      const amount = getPositiveNumber(args.amount);
      const type = args.type;
      const category = args.category;

      if (!name) return { ok: false, error: "name must be a non-empty string." };
      if (!amount) return { ok: false, error: "amount must be a positive number." };
      if (type !== "one-time" && type !== "monthly") {
        return { ok: false, error: "type must be 'one-time' or 'monthly'." };
      }
      if (!FIXED_COST_CATEGORIES.includes(category as FixedCostCategory)) {
        return { ok: false, error: "category must be one of the supported fixed-cost categories." };
      }

      let monthsOfUse: number | "" = "";
      if (type === "one-time") {
        const months = getPositiveNumber(args.months);
        if (!months) {
          return { ok: false, error: "months must be a positive number when type is one-time." };
        }
        monthsOfUse = months;
      }

      const normalized = name.toLowerCase();
      const existing = stateRef.current.fixedCosts.find(
        (item) => item.name.trim().toLowerCase() === normalized
      );

      const updates: Partial<FixedCostItem> = {
        name,
        totalCost: amount,
        type,
        monthsOfUse,
        category: category as FixedCostCategory,
      };

      const action = existing ? "Updated" : "Added";
      if (existing) {
        updateFixedCost(existing.id, updates);
        stateRef.current = {
          ...stateRef.current,
          fixedCosts: stateRef.current.fixedCosts.map((item) =>
            item.id === existing.id ? { ...item, ...updates } : item
          ),
        };
      } else {
        const newId = addFixedCost();
        updateFixedCost(newId, updates);
        stateRef.current = {
          ...stateRef.current,
          fixedCosts: [
            ...stateRef.current.fixedCosts,
            {
              id: newId,
              name,
              totalCost: amount,
              type,
              monthsOfUse,
              category: category as FixedCostCategory,
            },
          ],
        };
      }
      emitStateHighlight("fixedCosts");

      const details =
        type === "one-time"
          ? `${action} ${name} - $${formatMoney(amount)} one-time over ${monthsOfUse} months.`
          : `${action} ${name} - $${formatMoney(amount)} per month.`;

      return finishChange({
        ok: true,
        result: details,
        toast: details,
      });
    }

    if (toolName === "add_variable_cost") {
      const name = getNonEmptyString(args.name);
      const pricePerPack = getPositiveNumber(args.pricePerPack);
      const unitsPerPack = getPositiveNumber(args.unitsPerPack);
      const unitsPerProduct = getPositiveNumber(args.unitsPerProduct);

      if (!name) return { ok: false, error: "name must be a non-empty string." };
      if (!pricePerPack) return { ok: false, error: "pricePerPack must be a positive number." };
      if (!unitsPerPack) return { ok: false, error: "unitsPerPack must be a positive number." };
      if (!unitsPerProduct) return { ok: false, error: "unitsPerProduct must be a positive number." };

      const normalized = name.toLowerCase();
      const existing = stateRef.current.variableCosts.find(
        (item) => item.name.trim().toLowerCase() === normalized
      );

      const updates: Partial<VariableCostItem> = {
        name,
        pricePerPack,
        unitsPerPack,
        unitsPerProduct,
      };

      const action = existing ? "Updated" : "Added";
      if (existing) {
        updateVariableCost(existing.id, updates);
        stateRef.current = {
          ...stateRef.current,
          variableCosts: stateRef.current.variableCosts.map((item) =>
            item.id === existing.id ? { ...item, ...updates } : item
          ),
        };
      } else {
        const newId = addVariableCost();
        updateVariableCost(newId, updates);
        stateRef.current = {
          ...stateRef.current,
          variableCosts: [
            ...stateRef.current.variableCosts,
            {
              id: newId,
              name,
              pricePerPack,
              unitsPerPack,
              unitsPerProduct,
              category: "Materials",
            },
          ],
        };
      }
      emitStateHighlight("variableCosts");

      const details = `${action} ${name} - $${formatMoney(pricePerPack)} for a pack of ${unitsPerPack}, uses ${unitsPerProduct} per product.`;
      return finishChange({
        ok: true,
        result: details,
        toast: details,
      });
    }

    if (toolName === "update_selling_price") {
      const price = getPositiveNumber(args.price);
      if (!price) return { ok: false, error: "price must be a positive number." };

      updatePricing({ sellingPrice: price });
      stateRef.current = {
        ...stateRef.current,
        pricing: {
          ...stateRef.current.pricing,
          sellingPrice: price,
        },
      };
      const details = `Updated selling price to $${formatMoney(price)}.`;
      emitStateHighlight("pricing");
      return finishChange({
        ok: true,
        result: details,
        toast: details,
      });
    }

    if (toolName === "update_monthly_sales") {
      const units = getPositiveNumber(args.units);
      if (!units || !Number.isInteger(units)) return { ok: false, error: "units must be a positive whole number." };

      updatePricing({ unitsPerMonth: units });
      stateRef.current = {
        ...stateRef.current,
        pricing: {
          ...stateRef.current.pricing,
          unitsPerMonth: units,
        },
      };
      const details = `Updated expected monthly sales to ${units} products.`;
      emitStateHighlight("pricing");
      return finishChange({ ok: true, result: details, toast: details });
    }

    if (toolName === "set_product_info") {
      const fieldMap = {
        name: "productName",
        description: "productDescription",
        targetCustomer: "targetCustomer",
        specialFeature: "specialFeature",
        category: "category",
      } as const;

      const fieldLabels = {
        name: "product name",
        description: "description",
        targetCustomer: "target customer",
        specialFeature: "special feature",
        category: "category",
      } as const;

      const field = args.field;
      if (typeof field !== "string" || !(field in fieldMap)) {
        return { ok: false, error: "field must be one of: name, description, targetCustomer, specialFeature, category." };
      }

      const rawValue = getNonEmptyString(args.value);
      const value = field === "name" && rawValue ? limitProductName(rawValue) : rawValue;
      if (!value) return { ok: false, error: "value must be a non-empty string." };

      const mappedField = fieldMap[field as keyof typeof fieldMap];
      const updates: Partial<ProductInfo> = {
        [mappedField]: value,
      };
      updateProductInfo(updates);
      stateRef.current = {
        ...stateRef.current,
        productInfo: {
          ...stateRef.current.productInfo,
          [mappedField]: value,
        },
      };

      const details = `Updated ${fieldLabels[field as keyof typeof fieldLabels]} to "${value}".`;
      emitStateHighlight("productInfo");
      return finishChange({
        ok: true,
        result: details,
        toast: details,
      });
    }

    return { ok: false, error: `Unknown tool: ${toolName}` };
  };

  const runLocalOrTemplateTurn = async (userInput: string, priorHistory: ChatMessage[], requestVersion: number) => {
    const fallback = setupAssistantTemplate(userInput, priorHistory);
    const prompt = `${SYSTEM_PROMPT}

Instead of calling tools directly, return ONLY one JSON object.
To make a change: {"tool":"tool_name","args":{...}}
To make several changes: {"tools":[{"tool":"tool_name","args":{...}},{"tool":"tool_name","args":{...}}]}
To ask a question or explain: {"response":"short kid-friendly message"}
Allowed tools and arguments:
- update_selling_price: {"price": number}
- update_monthly_sales: {"units": positive whole number}
- set_product_info: {"field":"name|description|targetCustomer|specialFeature|category","value": string}
- add_fixed_cost: {"name": string,"amount": number,"type":"one-time|monthly","months": number only when one-time,"category":"Equipment|Facility Rental|Instructor Fee|Rent|Supplies|Packaging|Other"}
- add_variable_cost: {"name": string,"pricePerPack": number,"unitsPerPack": number,"unitsPerProduct": number}

${buildStateSystemNote(stateRef.current)}
Recent conversation: ${JSON.stringify(priorHistory.slice(-6))}
User request: ${userInput}`;
    const result = await generateAI({
      messages: [{ role: "user", content: prompt }],
      template: () => JSON.stringify(fallback),
      maxTokens: 250,
      temperature: 0.2,
      seed: ASSISTANT_SEED,
      jsonMode: true,
      onProgress: setLocalAIProgress,
    });
    if (requestVersion !== requestVersionRef.current) return null;
    setLocalAIProgress(null);

    const parsed: Record<string, unknown> =
      extractJsonObject(result.text) ?? (fallback as unknown as Record<string, unknown>);
    if (typeof parsed.response === "string" && parsed.response.trim()) {
      return parsed.response.trim();
    }
    const parsedTools = Array.isArray(parsed.tools)
      ? parsed.tools.flatMap((candidate) => {
          const record = asRecord(candidate);
          const tool = typeof record?.tool === "string" ? record.tool : "";
          const args = asRecord(record?.args);
          return tool && args ? [{ tool, args }] : [];
        })
      : [];
    const toolName = typeof parsed.tool === "string" ? parsed.tool : "";
    const args = asRecord(parsed.args);
    const requested = parsedTools.length > 0 ? parsedTools : toolName && args ? [{ tool: toolName, args }] : [];
    if (requested.length === 0) {
      return fallback && "response" in fallback
        ? fallback.response
        : "Tell me one change you want to make, and I'll help!";
    }
    if (isCompoundActionRequest(userInput) && requested.length < 2) {
      return "I found more than one change in that request, but I could not safely identify all of them. Please send each change separately.";
    }
    const done: string[] = [];
    const failed: string[] = [];
    for (const request of requested) {
      const outcome = executeTool(request.tool, request.args);
      if (outcome.ok) {
        addToast(outcome.toast);
        done.push(outcome.result);
      } else {
        failed.push(outcome.error);
      }
    }
    if (done.length === 0) return `I couldn't make that change yet: ${failed[0]} Please add the missing detail and try again.`;
    return failed.length > 0 ? `${done.join(" ")} I could not do the rest: ${failed.join(" ")}` : done.join(" ");
  };

  const runAgentTurn = async (userInput: string, priorHistory: ChatMessage[], requestVersion: number) => {
    turnReportRef.current = [];
    const foodSafetyAnswer = foodSafetyBoundaryResponse(userInput);
    if (foodSafetyAnswer) return foodSafetyAnswer;

    const fixedCostsAnswer = fixedCostAnswer(userInput, stateRef.current);
    if (fixedCostsAnswer) return fixedCostsAnswer;

    const improvementAnswer = proactiveImprovementAdvice(userInput, {
      productName: stateRef.current.productInfo.productName,
      targetCustomer: stateRef.current.productInfo.targetCustomer,
    });
    if (improvementAnswer) return improvementAnswer;

    const groundedAction = setupAssistantTemplate(userInput, priorHistory);
    if ("tool" in groundedAction && !isCompoundActionRequest(userInput)) {
      const outcome = executeTool(groundedAction.tool, groundedAction.args);
      if (!outcome.ok) return `I couldn't make that change yet: ${outcome.error}`;
      addToast(outcome.toast);
      return outcome.result;
    }
    if (/\bfixed costs?\b/i.test(userInput) && "response" in groundedAction) {
      return groundedAction.response;
    }

    if (AI_PROVIDER !== "openrouter") {
      return runLocalOrTemplateTurn(userInput, priorHistory, requestVersion);
    }

    let workingMessages: ApiMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...priorHistory.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      { role: "system", content: buildStateSystemNote(stateRef.current) },
      { role: "user", content: userInput },
    ];

    for (let step = 0; step < MAX_AGENT_STEPS; step += 1) {
      const assistantMessage = await callApi(workingMessages);
      if (requestVersion !== requestVersionRef.current) return null;
      const toolCalls = extractToolCalls(assistantMessage);

      if (toolCalls.length === 0) {
        const content = assistantMessage.content?.trim();
        if (turnReportRef.current.length > 0) return turnReportRef.current.join(" ");
        return content && content.length > 0
          ? content
          : "I can help update your product setup. Tell me what you want to change.";
      }

      const toolResults: ApiMessage[] = [];

      const clarificationCall = toolCalls.find((call) => call.function?.name === "ask_clarification");
      if (clarificationCall) {
        const clarificationArgs = parseArgs(clarificationCall.function?.arguments);
        const clarificationQuestion = getNonEmptyString(clarificationArgs?.question);
        return clarificationQuestion ?? "Can you share one more detail so I can update it correctly?";
      }

      for (const call of toolCalls) {
        const toolName = call.function?.name;
        const toolId = call.id ?? `tool-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        if (!toolName) {
          turnReportRef.current.push("Failed: a requested action was missing its name.");
          toolResults.push({
            role: "tool",
            tool_call_id: toolId,
            name: "unknown",
            content: JSON.stringify({
              isError: true,
              error: "Tool call missing function name.",
            }),
          });
          continue;
        }

        const parsedArgs = parseArgs(call.function?.arguments);
        const outcome = executeTool(toolName, parsedArgs);

        if (outcome.ok) {
          addToast(outcome.toast);
          turnReportRef.current.push(`Succeeded: ${outcome.result}`);
          toolResults.push({
            role: "tool",
            tool_call_id: toolId,
            name: toolName,
            content: JSON.stringify({
              isError: false,
              result: outcome.result,
            }),
          });
        } else {
          turnReportRef.current.push(`Failed: ${outcome.error}`);
          toolResults.push({
            role: "tool",
            tool_call_id: toolId,
            name: toolName,
            content: JSON.stringify({
              isError: true,
              error: outcome.error,
            }),
          });
        }
      }

      workingMessages = [
        ...workingMessages,
        {
          role: "assistant",
          content: assistantMessage.content ?? "",
          tool_calls: toolCalls,
        },
        ...toolResults,
        { role: "system", content: buildStateSystemNote(stateRef.current) },
      ];
    }

    return turnReportRef.current.length > 0
      ? turnReportRef.current.join(" ")
      : "I need one more try. Please ask me again in one short sentence.";
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isResponding) return;

    const text = inputValue.trim();
    if (!text) return;

    const priorHistory = conversationRef.current;
    const requestVersion = requestVersionRef.current;
    const userMessage: ChatMessage = { role: "user", content: text };
    setConversation((prev) => [...prev, userMessage]);
    setInputValue("");
    lastInputRef.current = text;
    setRetryInput(null);
    setIsResponding(true);

    try {
      const assistantText = await runAgentTurn(text, priorHistory, requestVersion);
      if (assistantText && requestVersion === requestVersionRef.current) addAssistantMessage(assistantText);
    } catch {
      if (requestVersion === requestVersionRef.current) {
        addAssistantMessage(turnReportRef.current.length > 0
          ? `${turnReportRef.current.join(" ")} Failed: the helper could not finish the remaining action. Please try that action again.`
          : "Error with AI. Please try again.");
        setRetryInput(text);
      }
    } finally {
      if (requestVersion === requestVersionRef.current) setIsResponding(false);
    }
  };

  const handleRetry = async () => {
    if (!retryInput || isResponding) return;
    const priorHistory = conversationRef.current;
    const requestVersion = requestVersionRef.current;
    setIsResponding(true);
    try {
      const assistantText = await runAgentTurn(retryInput, priorHistory, requestVersion);
      if (assistantText && requestVersion === requestVersionRef.current) {
        addAssistantMessage(assistantText);
        setRetryInput(null);
      }
    } catch {
      if (requestVersion === requestVersionRef.current) addAssistantMessage(turnReportRef.current.length > 0
        ? `${turnReportRef.current.join(" ")} Failed: the helper could not finish the remaining action. Please try that action again.`
        : "Error with AI. Please try again.");
    } finally {
      if (requestVersion === requestVersionRef.current) setIsResponding(false);
    }
  };

  const latestActiveActivity = activities.find((item) => item.status === "active");
  const safetyActivities: AssistantActivityItem[] = activities.map((activity) => {
    const isLatest = activity.id === latestActiveActivity?.id;
    const matchesCurrentState = sameAppState(state, activity.after);
    return {
      id: activity.id,
      label: activity.label,
      createdAt: activity.createdAt,
      status: activity.status,
      canUndo: activity.status === "active" && isLatest && matchesCurrentState,
      undoUnavailableLabel:
        activity.status === "active" && !isLatest
          ? "Undo the newer AI change first."
          : activity.status === "active" && !matchesCurrentState
            ? "This change can't be undone because the plan was edited afterward."
          : undefined,
    };
  });

  const handleUndoActivity = (activityId: string) => {
    const activity = activities.find((item) => item.id === activityId);
    const newest = activities.find((item) => item.status === "active");
    if (!activity || activity.status !== "active" || newest?.id !== activity.id) return;
    if (!sameAppState(stateRef.current, activity.after)) return;

    const restored = cloneAppState(activity.before);
    hydrateState(restored);
    stateRef.current = restored;
    setActivities((items) => items.map((item) => (
      item.id === activity.id ? { ...item, status: "undone" } : item
    )));
    addAssistantMessage(`Undid: ${activity.label}.`);
    addToast(`Undid: ${activity.label}.`);
  };

  if (!isSetupRoute) return null;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-[45] bg-navy/35 md:hidden"
          aria-hidden="true"
          onMouseDown={() => setIsOpen(false)}
        />
      )}

      <div className="pointer-events-none fixed bottom-24 right-3 z-50 flex flex-col items-end gap-2 md:right-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="max-w-[320px] rounded-xl border border-sky-soft bg-white px-3 py-2 text-xs font-semibold text-ink shadow-[0_6px_18px_rgba(43,43,43,0.18)]"
          >
            {toast.text}
          </div>
        ))}
      </div>

      <div
        inert={!isOpen}
        aria-hidden={!isOpen}
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
        }}
        className={`fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] top-[max(0.5rem,env(safe-area-inset-top))] z-50 w-auto max-w-none transition-all duration-200 md:inset-x-auto md:bottom-24 md:right-6 md:top-auto md:w-[340px] md:max-w-[calc(100vw-1rem)] ${
          isOpen ? "translate-y-0 opacity-100 pointer-events-auto" : "translate-y-3 opacity-0 pointer-events-none"
        }`}
      >
        <div role="dialog" aria-modal="true" aria-label="LaunchPad Helper" className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-sky-soft bg-white shadow-[0_12px_28px_rgba(43,43,43,0.18)] md:block md:h-auto">
          <div className="flex flex-none items-center justify-between border-b border-sky-soft bg-aqua px-3 py-2.5">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-full bg-coral-dark text-white flex items-center justify-center">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-ink leading-tight">LaunchPad Helper</p>
                <p className="text-[11px] text-muted leading-tight">Ask me to update anything</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-coral text-white transition-colors hover:bg-coral-deeper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Close assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <AssistantSafety activities={safetyActivities} onUndo={handleUndoActivity} />

          <div className="min-h-0 flex-1 overflow-y-auto bg-white px-3 py-3 md:h-[340px] md:flex-none">
            {localAIProgress && (
              <div className="mb-2 rounded-xl border border-sky-soft bg-aqua px-3 py-2 text-xs text-ink">
                <p className="font-semibold">
                  {`${Math.round(localAIProgress.progress * 100)}% - ${localAIProgress.text}`}
                </p>
              </div>
            )}
            {conversation.length === 0 && (
              <div className="rounded-xl border border-muted-line bg-white px-3 py-2.5 text-xs text-muted">
                Ask me to add costs, update price, or fix product details.
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {conversation.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed shadow-sm ${
                      message.role === "user"
                        ? "bg-coral-dark text-white rounded-tr-sm"
                        : "bg-white border border-sky-soft text-ink rounded-tl-sm"
                    }`}
                  >
                    {message.role === "assistant" ? (
                      <MarkdownMessage>{message.content}</MarkdownMessage>
                    ) : (
                      message.content
                    )}
                  </div>
                </div>
              ))}

              {isResponding && (
                <div className="flex justify-start">
                  <div className="bg-white border border-sky-soft rounded-2xl rounded-tl-sm px-3 py-2 shadow-sm">
                    <div className="flex items-center gap-1">
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-coral-dark animate-bounce"
                        style={{ animationDelay: "0ms" }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-coral-dark animate-bounce"
                        style={{ animationDelay: "120ms" }}
                      />
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-coral-dark animate-bounce"
                        style={{ animationDelay: "240ms" }}
                      />
                    </div>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex-none border-t border-sky-soft bg-white p-2.5">
            <div className="flex items-center gap-2 rounded-full border border-sky-soft px-2 py-1.5">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (!isResponding && inputValue.trim()) event.currentTarget.form?.requestSubmit();
                }}
                placeholder={isResponding ? "LaunchPad is thinking..." : "Type a message..."}
                disabled={isResponding}
                className="flex-1 bg-white outline-none text-sm text-ink placeholder-muted-soft px-2"
              />
              <button
                type="submit"
                disabled={isResponding || inputValue.trim().length === 0}
                className="h-11 w-11 rounded-full bg-coral-dark text-white hover:bg-coral-deeper disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
                aria-label="Send message to helper"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            {retryInput && !isResponding && (
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-11 rounded-full bg-coral px-3 text-xs font-bold text-white hover:bg-coral-deeper transition-colors"
                >
                  Retry Last Message
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      <button
        ref={toggleButtonRef}
        type="button"
        onClick={() => {
          externalTriggerRef.current = null;
          setIsOpen((prev) => !prev);
        }}
        className="fixed bottom-6 right-6 z-50 hidden h-14 w-14 items-center justify-center rounded-full bg-coral-dark text-white shadow-[0_10px_22px_rgba(31,44,50,0.18)] transition-colors hover:bg-coral-deeper md:flex"
        aria-label={isOpen ? "Hide assistant chat" : "Open assistant chat"}
      >
        <MessageCircle className="h-6 w-6" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 h-3 w-3 rounded-full bg-coral border-2 border-white" />
        )}
      </button>
    </>
  );
}
