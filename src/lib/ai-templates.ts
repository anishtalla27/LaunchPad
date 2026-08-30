import { categoryFromDescription } from "@/lib/product-type";
import { formatMoney } from "@/lib/pricing-math";
import { scoreRubric } from "@/lib/business-evaluation";

export { categoryFromDescription } from "@/lib/product-type";

export interface TemplateChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface BusinessTemplateInput {
  productName: string;
  targetCustomer: string;
  sellingPrice: number;
  costPerUnit: number;
  profitPerUnit: number;
  marginPct: number;
  costsRecorded?: boolean;
}

export interface TemplateReview {
  name: string;
  age: number;
  rating: number;
  text: string;
  tag: "Love it ❤️" | "Needs work 🔧";
}

interface SetupAnswers {
  ideaPath?: "already" | "help";
  interests?: string;
  audience?: string;
  productType?: "physical" | "service" | "either";
  selectedIdea?: string;
  demandReason?: string;
  name?: string;
  description?: string;
  targetCustomer?: string;
  specialFeature?: string;
  currentChallenge?: string;
  improvementGoal?: string;
  inspiration?: string;
}

export type SetupJourneyMode = "create" | "improve";

function wordCount(value: string) {
  return value.split(/\s+/).filter(Boolean).length;
}

function isGreeting(value: string) {
  return /^(?:hi|hello|hey|how are you|what(?:'s| is) up|thanks|thank you)[!?.\s]*$/i.test(value);
}

function isUnrelatedQuestion(value: string) {
  return /^(?:what|who|when|where|why|how|can|could|would|should|do|does|is|are)\b/i.test(value);
}

function acceptsSetupAnswer(stage: keyof SetupAnswers, value: string) {
  if (!value || isGreeting(value) || isUnrelatedQuestion(value)) return false;
  if (stage === "ideaPath") return /already|have an idea|help|create an idea|need an idea/i.test(value);
  if (stage === "productType") return /physical|service|either/i.test(value);
  if (stage === "interests" || stage === "audience") return value.length >= 2;
  if (stage === "selectedIdea") return value.length >= 1;
  if (stage === "name") return wordCount(value) <= 8;
  if (stage === "description") return wordCount(value) >= 4 && value.length >= 18;
  if (stage === "targetCustomer") return wordCount(value) <= 15;
  if (stage === "currentChallenge") return value.length >= 3;
  return wordCount(value) >= 3 && value.length >= 12;
}

function nextSetupStage(answers: SetupAnswers, mode: SetupJourneyMode): keyof SetupAnswers | null {
  if (mode === "improve") {
    return (["name", "description", "targetCustomer", "currentChallenge", "improvementGoal"] as const)
      .find((stage) => !answers[stage]) ?? null;
  }
  if (!answers.ideaPath) return "ideaPath";
  const stages = answers.ideaPath === "already"
    ? (["name", "description", "targetCustomer", "specialFeature", "inspiration"] as const)
    : (["interests", "audience", "productType", "selectedIdea", "name", "demandReason", "specialFeature"] as const);
  return stages.find((stage) => !answers[stage]) ?? null;
}

function buildIdeaSuggestions(answers: SetupAnswers): string[] {
  const interest = answers.interests ?? "your favorite things";
  const audience = answers.audience ?? "people you want to help";
  const theme = interest.toLowerCase();
  if (/pet|animal/.test(theme)) {
    const physical = [
      `A pet-care routine card kit that helps ${audience} remember daily care tasks`,
      `A customizable pet profile and care notebook made for ${audience}`,
      `A reusable pet-training challenge kit that helps ${audience} practice simple routines`,
    ];
    const service = [
      `A parent-approved pet-care check-in service that helps ${audience} stay organized`,
      `A personalized pet routine planning service that saves ${audience} time`,
      `A friendly pet-training practice club that helps ${audience} learn together`,
    ];
    return answers.productType === "physical" ? physical : answers.productType === "service" ? service : [physical[0], physical[1], service[0], service[1]];
  }
  if (/art|craft/.test(theme)) {
    const physical = [
      `A customizable friendship-bracelet kit made for ${audience}`,
      `A reusable art challenge card pack that helps ${audience} create together`,
      `A personalized sketchbook and sticker set for ${audience}`,
    ];
    const service = [
      `A small art lesson service that helps ${audience} learn a new project`,
      `A personalized craft-planning service that saves ${audience} time`,
      `A friendly art club that helps ${audience} create together`,
    ];
    return answers.productType === "physical" ? physical : answers.productType === "service" ? service : [physical[0], physical[1], service[0], service[1]];
  }
  const physicalIdeas = [
    `A ${interest} starter kit that makes it easier for ${audience} to get started`,
    `A customizable ${interest} organizer or activity pack made for ${audience}`,
    `A reusable ${interest} challenge kit that helps ${audience} practice and have fun`,
  ];
  const serviceIdeas = [
    `A friendly ${interest} helper service for ${audience}`,
    `A small ${interest} club or lesson service that helps ${audience} learn together`,
    `A personalized ${interest} planning service that saves ${audience} time`,
  ];
  if (answers.productType === "physical") return physicalIdeas;
  if (answers.productType === "service") return serviceIdeas;
  return [physicalIdeas[0], physicalIdeas[1], serviceIdeas[0], serviceIdeas[1]];
}

function looksLikeServiceIdea(answers: SetupAnswers) {
  if (answers.productType === "service") return true;
  const text = [
    answers.selectedIdea,
    answers.description,
    answers.name,
  ].filter(Boolean).join(" ").toLowerCase();
  return /service|coach|coaching|lesson|class|tutor|program|helper|helping|walk|wash|planning/.test(text);
}

function normalizeSetupAnswer(
  stage: keyof SetupAnswers,
  value: string,
  answers: SetupAnswers,
  lastAssistantMessage: string
): string {
  if (stage === "ideaPath") return /already|have an idea/i.test(value) ? "already" : "help";
  if (stage === "productType") {
    if (/physical/i.test(value)) return "physical";
    if (/service/i.test(value)) return "service";
    return "either";
  }
  if (stage === "selectedIdea") {
    const choice = value.match(/^(?:idea\s*)?([1-5])$/i);
    if (choice) {
      const choiceNumber = Number(choice[1]);
      const displayedIdeas = lastAssistantMessage
        .split("\n")
        .map((line) => line.match(/^\s*([1-5])[.)]\s+(.+)$/))
        .filter((match): match is RegExpMatchArray => Boolean(match));
      const displayedChoice = displayedIdeas.find((match) => Number(match[1]) === choiceNumber)?.[2];
      return displayedChoice?.replace(/[*_`]/g, "").trim()
        ?? buildIdeaSuggestions(answers)[choiceNumber - 1]
        ?? value;
    }
  }
  return value;
}

export function getSetupAnswers(history: TemplateChatMessage[], mode: SetupJourneyMode = "create"): SetupAnswers {
  const answers: SetupAnswers = {};
  let lastAssistantMessage = "";
  for (const message of history) {
    if (message.role === "assistant") {
      lastAssistantMessage = message.content;
      continue;
    }
    const stage = nextSetupStage(answers, mode);
    if (!stage) break;
    const value = message.content.trim();
    if (acceptsSetupAnswer(stage, value)) {
      const normalized = normalizeSetupAnswer(stage, value, answers, lastAssistantMessage);
      if (stage === "ideaPath") answers.ideaPath = normalized as SetupAnswers["ideaPath"];
      else if (stage === "productType") answers.productType = normalized as SetupAnswers["productType"];
      else answers[stage] = normalized as never;
    }
  }
  return answers;
}

export function getSetupQuickOptions(
  history: TemplateChatMessage[],
  mode: SetupJourneyMode = "create"
): string[] {
  const stage = nextSetupStage(getSetupAnswers(history, mode), mode);
  if (mode === "create") {
    if (stage === "ideaPath") return ["I already have an idea", "Help me create an idea"];
    if (stage === "productType") return ["A physical product", "A service", "Either one"];
  }
  if (mode === "improve") {
    if (stage === "currentChallenge") {
      return ["Not enough sales", "Profit is too low", "Costs are too high", "Product quality", "Customer feedback", "Not enough marketing", "Something else"];
    }
  }
  return [];
}

export function getSetupExamples(
  history: TemplateChatMessage[],
  mode: SetupJourneyMode = "create"
): string[] {
  const answers = getSetupAnswers(history, mode);
  const stage = nextSetupStage(answers, mode);
  if (stage === "description") {
    return mode === "improve"
      ? ["I make handmade bracelets", "I tutor kids in math", "I sell baked goods at local markets"]
      : [];
  }
  if (stage === "targetCustomer") {
    return ["Kids my age (8–12)", "Parents and families", "Students and teachers", "Pet owners"];
  }
  if (stage === "specialFeature") {
    if (looksLikeServiceIdea(answers)) {
      return [
        "It is personalized for each customer",
        "It saves customers time",
        "I explain things clearly",
        "Customers can choose the session style",
      ];
    }
    return [
      "It is fully custom-made",
      "It uses better materials",
      "It saves time",
      "It looks more personal",
    ];
  }
  if (stage === "improvementGoal") {
    return ["Get 5 more customers per month", "Cut costs by $3 per item", "Improve packaging", "Get better reviews"];
  }
  if (stage === "currentChallenge") {
    return ["Not enough customers", "My costs are too high", "People don't know about me", "My price feels too high"];
  }
  if (stage === "interests") {
    return ["Art and crafts", "Sports and fitness", "Pets and animals", "Food and cooking"];
  }
  if (stage === "audience") {
    return ["Kids my age", "Parents", "Athletes", "Pet owners"];
  }
  return [];
}

function invalidAnswerResponse(stage: keyof SetupAnswers, value: string, mode: SetupJourneyMode) {
  const math = value.match(/(?:what is\s*)?(-?\d+)\s*\+\s*(-?\d+)\??/i);
  const prefix = math
    ? `${Number(math[1]) + Number(math[2])}! Now let's get back to your business idea. `
    : isGreeting(value)
      ? "Hi! I'm doing great and I'm ready to help. "
      : isUnrelatedQuestion(value)
        ? ""
      : value
        ? "That doesn't look like the product detail I need yet. "
        : "";
  if (stage === "name") return `${prefix}${mode === "improve" ? "What is the **name** of the product you want to improve?" : "What is the **name** of your product?"}`;
  if (stage === "ideaPath") return `${prefix}Do you already have a product idea, or would you like help creating one?`;
  if (stage === "interests") return `${prefix}What are some things you enjoy or care about? For example: sports, pets, art, gaming, school, food, music, technology, helping people, or the environment.`;
  if (stage === "audience") return `${prefix}Who would you like to help or sell to? For example: kids your age, parents, teachers, athletes, pet owners, families, or students.`;
  if (stage === "productType") return `${prefix}Would you rather create a physical product, a service, or either one?`;
  if (stage === "selectedIdea") return `${prefix}Which idea would you like to choose? You can also combine parts of different ideas.`;
  if (stage === "demandReason") return `${prefix}Why do you think people would want it?`;
  if (stage === "description") return `${prefix}${mode === "improve" ? "Tell me about your product. What does it do, and what value does it give customers?" : "Describe your product idea. What problem does it solve?"}`;
  if (stage === "targetCustomer") return `${prefix}${mode === "improve" ? "Who are your current customers?" : "Who is your ideal customer? For example: kids, parents, students, athletes, pet owners, or someone else."}`;
  if (stage === "currentChallenge") return `${prefix}What is the biggest challenge your product is facing right now?`;
  if (stage === "improvementGoal") return `${prefix}If we could improve one thing over the next month, what would you want to see happen?`;
  if (stage === "inspiration") return `${prefix}What inspired this idea?`;
  return `${prefix}Why would someone choose your product instead of another option?`;
}

export function setupConversationTemplate(history: TemplateChatMessage[], mode: SetupJourneyMode = "create") {
  const answers = getSetupAnswers(history, mode);
  const userMessages = history.filter((message) => message.role === "user");
  const lastUserInput = userMessages.at(-1)?.content.trim() ?? "";
  const acceptedCount = Object.keys(answers).length;
  const previousAnswers = getSetupAnswers(history.slice(0, -1), mode);
  const previousAcceptedCount = Object.keys(previousAnswers).length;

  if (userMessages.length > 0 && acceptedCount === previousAcceptedCount) {
    return invalidAnswerResponse(nextSetupStage(answers, mode) ?? "specialFeature", lastUserInput, mode);
  }

  if (mode === "create" && !answers.ideaPath) {
    return "Do you already have a product idea, or would you like help creating one?";
  }

  if (mode === "create" && answers.ideaPath === "help") {
    if (!answers.interests) {
      return "What are some things you enjoy or care about? For example: sports, pets, art, gaming, school, food, music, technology, helping people, or the environment.";
    }
    if (!answers.audience) {
      return "Who would you like to help or sell to? For example: kids your age, parents, teachers, athletes, pet owners, families, or students.";
    }
    if (!answers.productType) {
      return "Would you rather create a physical product, a service, or either one?";
    }
    if (!answers.selectedIdea) {
      const ideas = buildIdeaSuggestions(answers);
      return `Here are some ideas made for you:\n\n${ideas.map((idea, index) => `${index + 1}. ${idea}`).join("\n")}\n\nWhich idea would you like to choose? You can also combine parts of different ideas.`;
    }
    if (!answers.name) return "What would you like to call this product or business?";
    if (!answers.demandReason) return "Why do you think people would want it?";
    if (!answers.specialFeature) return "What makes it different from other options?";

    const selectedIdea = answers.selectedIdea.replace(/[.!?]+\s*$/, "");
    const description = `${selectedIdea}. ${answers.demandReason}`;
    const completion = {
      name: answers.name,
      description,
      targetCustomer: answers.audience,
      specialFeature: answers.specialFeature,
      category: answers.productType === "service" ? "Service" : categoryFromDescription(description),
      currentChallenge: "",
      improvementGoal: "",
      inspiration: answers.interests,
    };
    return `That is a creative idea! Now let's build the numbers behind it. 🚀\n\nPRODUCT_COMPLETE\n${JSON.stringify(completion)}`;
  }

  if (!answers.name) {
    return mode === "improve"
      ? "Let's make a product you already have even better. 📈 What is the **name** of the product you want to improve?"
      : "Hi! I'm excited to help build your business idea! 🚀 What is the **name** of your product?";
  }
  if (!answers.description) {
    return mode === "improve"
      ? `Thanks! Tell me about **${answers.name}**. What does it do, and what value does it give customers?`
      : `**${answers.name}** sounds like a great start! Describe your product idea. What problem does it solve?`;
  }
  if (!answers.targetCustomer) {
    return mode === "improve"
      ? "Who are your current customers?"
      : "Who is your ideal customer? For example: kids, parents, students, athletes, pet owners, or someone else.";
  }
  if (mode === "improve" && !answers.currentChallenge) {
    return "What is the biggest challenge your product is facing right now?";
  }
  if (mode === "improve" && !answers.improvementGoal) {
    return "If we could improve one thing over the next month, what would you want to see happen?";
  }
  if (mode === "create" && !answers.specialFeature) {
    return "Why would someone choose your product instead of another option?";
  }
  if (mode === "create" && !answers.inspiration) {
    return "What inspired this idea?";
  }

  const completion = {
    name: answers.name,
    description: answers.description,
    targetCustomer: answers.targetCustomer,
    specialFeature: mode === "improve" ? answers.improvementGoal : answers.specialFeature,
    category: categoryFromDescription(answers.description),
    currentChallenge: answers.currentChallenge ?? "",
    improvementGoal: answers.improvementGoal ?? "",
    inspiration: answers.inspiration ?? "",
  };

  return `${mode === "improve" ? "Great—now let's rebuild the numbers and make a focused improvement plan! 📈" : "Amazing! I've got everything I need. Let's build your price! 🚀"}\n\nPRODUCT_COMPLETE\n${JSON.stringify(completion)}`;
}

/**
 * The degraded entry point to LaunchPad's one and only rating rubric, for the
 * callers that hold a product summary rather than the whole plan. It scores the
 * components it cannot see at their best case, so this can never report a
 * *harsher* number than the full `evaluateBusinessPlan` path would — two paths
 * disagreeing about the same plan is exactly the inconsistency the rubric
 * exists to prevent.
 */
export function businessRatingTemplate(input: BusinessTemplateInput) {
  const costsRecorded = input.costsRecorded !== false;
  const { rating } = scoreRubric({
    costsRecorded,
    marginPct: input.marginPct,
    profitPerUnit: input.profitPerUnit,
    breakEvenUnits: 0,
    unitsPerMonth: 1,
    monthlyFixedCost: 0,
    costEntryCount: 3,
    productClarity: 1,
  });
  if (!costsRecorded) {
    return {
      rating,
      verdict: `Add the materials, fees, and other costs for ${input.productName} before trusting this profit estimate. Your price is entered, but the plan is not ready for a profitability rating yet.`,
    };
  }
  const profitable = input.profitPerUnit > 0;
  const verdict = profitable
    ? `${input.productName} can earn about $${formatMoney(input.profitPerUnit)} per sale. ${rating >= 4.5 ? "That gives you a strong cushion for surprises - great planning!" : "You have a working plan, and testing a slightly higher price or lower costs could make it even stronger."}`
    : `${input.productName} currently costs more to make than its selling price. Try raising the price or lowering costs so every sale helps your business grow.`;
  return { rating, verdict };
}

export function customerReviewsTemplate(input: BusinessTemplateInput): TemplateReview[] {
  const names = ["Maya", "Leo", "Ava", "Noah", "Zoe", "Eli", "Mia", "Sam", "Nora", "Ben"];
  const ages = [12, 14, 11, 13, 10, 15, 12, 14, 11, 13];
  const customer = (input.targetCustomer || "its customers").trim().replace(/[.!?,;:]+$/g, "");
  const price = `$${formatMoney(input.sellingPrice)}`;
  const reactions = [
    `${input.productName} sounds fun and easy to understand. I would want to see the colors or choices before picking mine.`,
    `I like that ${input.productName} is made for ${customer}. A quick photo or sample would help me decide.`,
    `The idea is interesting, but I would want to know exactly what comes with it before paying ${price}.`,
    `${input.productName} feels like something I could share with a friend. The special feature makes it memorable.`,
    `The name caught my attention, and the plan sounds clear. I would be curious to try a small first version.`,
    `I might buy ${input.productName}, but I would compare the ${price} price with another option first.`,
    `This seems useful for ${customer}. Showing how it works in one short example would make it even stronger.`,
    `I like the idea and would tell a friend about it if the first one worked well.`,
    `I understand the product, but I still have questions about how long it lasts and what makes it different.`,
    `${input.productName} has a friendly idea behind it. A few customer photos or comments would build my trust.`,
  ];
  return names.map((name, index) => {
    const constructive = index === 2 || index === 5 || index === 8;
    return {
      name,
      age: ages[index],
      rating: constructive ? 3 : index % 3 === 0 ? 5 : 4,
      text: reactions[index],
      tag: constructive ? "Needs work 🔧" : "Love it ❤️",
    };
  });
}

/** A grounded offline answer for the results mentor. It is deliberately limited
 * to facts LaunchPad has calculated instead of pretending to be a live model. */
export function mentorResponseTemplate(input: BusinessTemplateInput, question: string) {
  if (input.costsRecorded === false) {
    return "First, record every material, fee, and other cost. Profit and margin cannot be confirmed until LaunchPad has the real costs.";
  }

  const questionText = question.toLowerCase();
  const price = `$${formatMoney(input.sellingPrice)}`;
  const cost = `$${formatMoney(input.costPerUnit)}`;
  const profit = `$${formatMoney(input.profitPerUnit)}`;
  const margin = `${input.marginPct.toFixed(1)}%`;

  if (/\b(lower|reduce|decrease|change|raise|increase)\b.*\bprice\b|\bprice\b.*\b(lower|reduce|decrease|change|raise|increase)\b/.test(questionText)) {
    return `Your price is ${price} and the full cost is ${cost}, so each sale currently leaves ${profit} (${margin}). Do not lower the price until you ask a few ${input.targetCustomer || "possible customers"} whether ${price} feels fair, because a lower price would shrink that cushion.`;
  }
  if (/\b(profit|margin|earn|money)\b/.test(questionText)) {
    return `At ${price}, ${input.productName} has a full cost of ${cost} and keeps about ${profit} per sale. That is a ${margin} margin; track a few real sales and costs to check whether the plan matches real life.`;
  }
  if (/\b(customer|sell|sales|market|marketing)\b/.test(questionText)) {
    return `Start by showing ${input.productName} to 3 ${input.targetCustomer || "possible customers"} and ask what they like, what they would change, and whether ${price} feels fair. Write down their answers before changing the price or product.`;
  }
  if (/\b(test|next step|start|first)\b/.test(questionText)) {
    return `Make a small first batch of ${input.productName}, then record the real cost and customer reaction for each sale. Compare those notes with the planned ${profit} profit per item before making a bigger batch.`;
  }
  return `For ${input.productName}, start with the facts already in your plan: ${price} price, ${cost} full cost, and ${profit} left per sale. Ask 3 ${input.targetCustomer || "possible customers"} one specific question before changing anything.`;
}

export type AssistantTemplateTool =
  | { tool: "update_selling_price"; args: { price: number } }
  | { tool: "update_monthly_sales"; args: { units: number } }
  | { tool: "set_product_info"; args: { field: string; value: string } }
  | { tool: "add_fixed_cost"; args: { name: string; amount: number; type: "one-time" | "monthly"; months?: number; category: "Equipment" | "Facility Rental" | "Instructor Fee" | "Rent" | "Supplies" | "Packaging" | "Other" } };

export type AssistantTemplateAction =
  | AssistantTemplateTool
  | { response: string };

export type TrackerTemplateAction =
  | { tool: "add_expense"; args: { name: string; amount: number; category: "Materials" | "Packaging" | "Booth Fee" | "Marketing" | "Tools" | "Other"; date: string; note: string } }
  | { tool: "record_sale"; args: { productId?: string; productName: string; quantity: number; pricePerUnit: number; date: string; note: string } }
  | { tool: "add_goal"; args: { name: string; type: "units"; target: number; deadline?: string } }
  | { response: string };

export interface TrackerTemplateContext {
  inventory?: Array<{ id: string; name: string }>;
}

export interface ImprovementAdviceContext {
  productName?: string;
  targetCustomer?: string;
}

export const BULK_TRACKER_DELETE_RESPONSE = "I can't delete all tracker data through the assistant. Nothing was deleted. Delete one specific record at a time so LaunchPad can show exactly what will be removed and ask for confirmation.";

export function isBulkTrackerDeleteRequest(input: string): boolean {
  return /\b(?:delete|remove|clear|erase|wipe)\b[^.!?]{0,80}\b(?:all|every|everything)\b|\b(?:all|every)\b[^.!?]{0,80}\b(?:data|records?|entries|activity)\b[^.!?]{0,40}\b(?:delete|remove|clear|erase|wipe)\b/i.test(input);
}

export function foodSafetyBoundaryResponse(input: string): string | null {
  const mentionsFood = /\b(?:food|brown(?:ie|ies)|cookie|cake|cupcake|bake|ingredient|egg|dairy|meat|drink|recipe|serve|eat|refrigerat|shelf[- ]stable|temperature)\b/i.test(input);
  const asksAboutSafety = /\b(?:safe|safety|sit out|leave out|unrefrigerated|refrigerat|shelf[- ]stable|how long|all day|temperature|spoiled?|expire)\b/i.test(input);
  if (!mentionsFood || !asksAboutSafety) return null;
  return "I can help with general planning, but I can't confirm that food is safe to serve or how long it can sit out. Ask a parent or teacher and the event organizer to check the food-safety rules for your exact recipe and event. Until they confirm, keep it properly temperature-controlled and do not serve anything you are unsure about.";
}

export function proactiveImprovementAdvice(
  input: string,
  context: ImprovementAdviceContext = {}
): string | null {
  const asksForExperiment = /\b(?:what|which|how|give me|suggest)\b[^.!?]{0,120}\b(?:improv|test|try|experiment|next step|first step|idea)\b|\b(?:one|first|best|practical)\b[^.!?]{0,80}\b(?:improvement|test|experiment|idea|step)\b/i.test(input);
  if (!asksForExperiment || /^(?:set|change|update|add|record|delete|remove)\b/i.test(input.trim())) return null;

  const described = input.match(/\b(?:sell|make|offer)\s+(.+?)\s+to\s+(.+?)(?:[.!?]|$)/i);
  const productName = (described?.[1]?.trim() || context.productName?.trim() || "product").replace(/[.!?,;:]+$/g, "");
  const targetCustomer = (described?.[2]?.trim() || context.targetCustomer?.trim() || "possible customers").replace(/[.!?,;:]+$/g, "");
  const isFoodProduct = /\b(?:brown(?:ie|ies)|cookie|cake|cupcake|bake|snack|candy|drink|lemonade|food)\b/i.test(`${input} ${productName}`);
  const variation = isFoodProduct ? "one small flavor or presentation change" : "one small feature or packaging change";

  return `First, run a tiny preference test: ask 3 ${targetCustomer} to compare your current ${productName} with ${variation}, while keeping the price the same. Use the winner for your next 5 sales and record which version people choose and why. That gives you real evidence before spending more. After that, tell me whether sales, cost, or repeat customers is your biggest problem.`;
}

export function cleanAssistantRecordName(value: string): string {
  return value.trim().replace(/[.!?,;:]+$/g, "").trim();
}

const ACTION_AFTER_CONNECTOR = /\b(?:and|then|also|plus)\b[^.!?]{0,100}\b(?:add|record|set|update|change|delete|remove|sell|sold|make|made|produce|buy|bought|purchase|restock|create|schedule|log)\b/i;
const DISTINCT_TRACKER_INTENT = /\b(?:goals?|sold|sale\s+of|restock|inventory|made|produce|events?|feedback|delete|remove|update)\b/i;
const PRICE_AND_SALES_REQUEST = /(?:\b(?:price|selling price)\b.*\b(?:monthly sales|units per month)\b|\b(?:monthly sales|units per month)\b.*\b(?:price|selling price)\b)/i;

export function isCompoundActionRequest(input: string): boolean {
  return ACTION_AFTER_CONNECTOR.test(input) || PRICE_AND_SALES_REQUEST.test(input);
}

export function trackerAssistantTemplate(input: string, today: string, context: TrackerTemplateContext = {}): TrackerTemplateAction {
  const offlineResponse = { response: "I couldn't complete that request with the built-in helper. Try one tracker change at a time, or use the tracker form." };
  if (isBulkTrackerDeleteRequest(input)) {
    return { response: BULK_TRACKER_DELETE_RESPONSE };
  }
  if (isCompoundActionRequest(input)) {
    return offlineResponse;
  }

  const explicitDate = input.match(/\b(20\d{2}-\d{2}-\d{2})\b/)?.[1] ?? null;
  const date = /\btoday\b/i.test(input) ? today : explicitDate;
  const sale = input.match(/\b(?:i\s+)?(?:sold|sell|record(?:ed)?\s+(?:a\s+)?sale(?:\s+of)?)\s+(\d+)\s+(.+?)\s+(?:for|at)\s+\$([0-9]+(?:\.[0-9]{1,2})?)(?:\s+(?:each|per\s+(?:item|one)))?(?:\s+(?:today|on\s+20\d{2}-\d{2}-\d{2}))?[.!?]*$/i);
  if (sale) {
    if (!date) return { response: "I need today or a YYYY-MM-DD date before I can record that sale." };
    const requestedName = sale[2].trim().replace(/^(?:a|an|the)\s+/i, "");
    const normalized = requestedName.toLowerCase();
    const matches = (context.inventory ?? []).filter((item) => {
      const name = item.name.toLowerCase();
      return name === normalized || name.includes(normalized) || normalized.includes(name);
    });
    if (matches.length > 1) return { response: `I found more than one product matching “${requestedName}.” Please use the full product name.` };
    const product = matches[0];
    return {
      tool: "record_sale",
      args: { ...(product ? { productId: product.id } : {}), productName: product?.name ?? requestedName, quantity: Number(sale[1]), pricePerUnit: Number(sale[3]), date, note: "" },
    };
  }

  const goal = input.match(/\b(?:add|create|set)\s+(?:a\s+)?goal\s+(?:to\s+)?sell\s+(\d+)\s+(.+?)(?:\s+by\s+(20\d{2}-\d{2}-\d{2}))?[.!?]*$/i);
  if (goal) {
    const product = goal[2].trim();
    return { tool: "add_goal", args: { name: `Sell ${goal[1]} ${product}`, type: "units", target: Number(goal[1]), ...(goal[3] ? { deadline: goal[3] } : {}) } };
  }

  if (DISTINCT_TRACKER_INTENT.test(input)) return offlineResponse;
  if (!/\b(?:add|record|spent|paid)\b/i.test(input) || !/\b(?:expense|spent|paid)\b/i.test(input)) return offlineResponse;

  const amountMatch = input.match(/\$\s*([0-9]+(?:\.[0-9]{1,2})?)/);
  const category = (["Materials", "Packaging", "Booth Fee", "Marketing", "Tools", "Other"] as const)
    .find((candidate) => new RegExp(`\\b${candidate.replace(" ", "\\s+")}\\b`, "i").test(input)) ?? null;
  const named = input.match(/\bexpense\s+(?:named|called)\s+(.+?)(?=\s+today\b|\s+on\s+20\d{2}-\d{2}-\d{2}\b|$)/i)?.[1]?.trim();
  const spentOn = input.match(/\b(?:spent|paid)\s+\$\s*[0-9]+(?:\.[0-9]{1,2})?\s+(?:on|for)\s+(.+?)(?=\s+(?:for|in)\s+(?:Materials|Packaging|Booth Fee|Marketing|Tools|Other)\b|\s+today\b|\s+on\s+20\d{2}-\d{2}-\d{2}\b|$)/i)?.[1]?.trim();
  const name = named || spentOn ? cleanAssistantRecordName(named ?? spentOn ?? "") : null;

  if (!name || !amountMatch || !category || !date) {
    const needed = [!name && "the expense name", !amountMatch && "the amount", !category && "the category", !date && "today or a YYYY-MM-DD date"].filter(Boolean);
    return { response: `I need ${needed.join(", ")} before I can record that expense.` };
  }

  return { tool: "add_expense", args: { name, amount: Number(amountMatch[1]), category, date, note: "" } };
}

export function setupAssistantTemplate(input: string, priorHistory: TemplateChatMessage[] = []): AssistantTemplateAction {
  const priorFixedCostRequest = [...priorHistory].reverse().find((message) => message.role === "user" && /\bfixed cost\b/i.test(message.content))?.content;
  const effectiveInput = !/\bfixed cost\b/i.test(input) && priorFixedCostRequest && /^(?:Equipment|Facility Rental|Instructor Fee|Rent|Supplies|Packaging|Other)$/i.test(input.trim())
    ? `${priorFixedCostRequest} in ${input.trim()}`
    : input;
  const monthlySalesMatch = effectiveInput.match(/(?:sell|sales|units)(?:\s+(?:to|is|at|of))?\s+([0-9]+)\s+(?:products?|items?|units?)?\s*(?:per|a)\s+month/i)
    ?? effectiveInput.match(/(?:monthly sales|units per month)(?:\s+(?:to|is|at|of))?\s+([0-9]+)/i);
  const priceMatch = effectiveInput.match(/(?:price|selling price)(?:\s+(?:to|is|at))?\s*\$?([0-9]+(?:\.[0-9]{1,2})?)/i);

  // Deterministic shortcuts are intentionally limited to one action. Compound
  // requests must go through the assistant's multi-tool execution path so every
  // requested mutation is validated, executed, and reported separately.
  if (monthlySalesMatch && priceMatch) {
    return { response: "I found more than one change in that request. Please send each tracker change separately so I can update them safely." };
  }

  if (monthlySalesMatch) {
    return { tool: "update_monthly_sales", args: { units: Number(monthlySalesMatch[1]) } };
  }

  if (priceMatch) {
    return { tool: "update_selling_price", args: { price: Number(priceMatch[1]) } };
  }

  if (/\bfixed cost\b/i.test(effectiveInput)) {
    const amountMatch = effectiveInput.match(/\$\s*([0-9]+(?:\.[0-9]{1,2})?)/);
    const type: "one-time" | "monthly" | null = /\bone[- ]time\b/i.test(effectiveInput)
      ? "one-time"
      : /\bmonthly\b/i.test(effectiveInput) ? "monthly" : null;
    const category = (["Equipment", "Facility Rental", "Instructor Fee", "Rent", "Supplies", "Packaging", "Other"] as const)
      .find((candidate) => new RegExp(`\\b${candidate.replace(" ", "\\s+")}\\b`, "i").test(effectiveInput)) ?? null;
    const nameMatch = effectiveInput.match(/(?:add|record)\s+(.+?)(?:\s+as\s+(?:a\s+)?(?:monthly|one[- ]time)|\s+(?:monthly|one[- ]time)\s+fixed cost|\s+as\s+(?:a\s+)?fixed cost|\s+fixed cost)/i);
    const monthsMatch = effectiveInput.match(/(?:over|for)\s+([0-9]+)\s+months?/i);
    const name = nameMatch?.[1]?.replace(/^(?:a|an|the)\s+/i, "").replace(/\$\s*[0-9]+(?:\.[0-9]{1,2})?/g, "").replace(/\b(?:monthly|one[- ]time)\b/gi, "").replace(/\s+/g, " ").trim();
    if (!name || !amountMatch || !type || !category || (type === "one-time" && !monthsMatch)) {
      const needed = [!name && "the cost name", !amountMatch && "the amount", !type && "monthly or one-time", !category && "the category", type === "one-time" && !monthsMatch && "months of use"].filter(Boolean);
      const categoryHint = !category ? " Choose Equipment, Facility Rental, Instructor Fee, Rent, Supplies, Packaging, or Other." : "";
      return { response: `I need ${needed.join(", ")} before I can add that fixed cost.${categoryHint}` };
    }
    return {
      tool: "add_fixed_cost",
      args: {
        name,
        amount: Number(amountMatch[1]),
        type,
        ...(monthsMatch ? { months: Number(monthsMatch[1]) } : {}),
        category,
      },
    };
  }

  const fields = [
    { field: "name", pattern: /(?:product\s+)?name(?:\s+(?:to|is))\s+(.+)/i },
    { field: "description", pattern: /description(?:\s+(?:to|is))\s+(.+)/i },
    { field: "targetCustomer", pattern: /target customer(?:\s+(?:to|is))\s+(.+)/i },
    { field: "specialFeature", pattern: /special feature(?:\s+(?:to|is))\s+(.+)/i },
    { field: "category", pattern: /category(?:\s+(?:to|is))\s+(.+)/i },
  ];
  for (const candidate of fields) {
    const match = input.match(candidate.pattern);
    if (match?.[1]) {
      return { tool: "set_product_info", args: { field: candidate.field, value: match[1].trim() } };
    }
  }

  return {
    response: "I'm using my built-in helper right now. Try a direct request like **set the price to $12** or **change the product name to Bright Bites**.",
  };
}
