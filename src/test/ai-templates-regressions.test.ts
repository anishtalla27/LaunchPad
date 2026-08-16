import { describe, expect, it } from "vitest";
import {
  BULK_TRACKER_DELETE_RESPONSE,
  businessRatingTemplate,
  categoryFromDescription,
  cleanAssistantRecordName,
  customerReviewsTemplate,
  foodSafetyBoundaryResponse,
  getSetupExamples,
  proactiveImprovementAdvice,
  mentorResponseTemplate,
  setupConversationTemplate,
  setupAssistantTemplate,
  trackerAssistantTemplate,
  type TemplateChatMessage,
} from "@/lib/ai-templates";

describe("AI template regressions", () => {
  it("defaults bracelet descriptions to a physical product even when they say helps", () => {
    expect(categoryFromDescription("A bracelet that helps friends celebrate together")).toBe("Physical Product");
    expect(categoryFromDescription("One-on-one math tutoring service")).toBe("Service");
  });

  it("creates ten normalized, unique fallback customer reactions", () => {
    const reviews = customerReviewsTemplate({
      productName: "Sunshine Bracelets",
      targetCustomer: "kids who like gifts.",
      sellingPrice: 6,
      costPerUnit: 2,
      profitPerUnit: 4,
      marginPct: 66.7,
    });
    expect(reviews).toHaveLength(10);
    expect(new Set(reviews.map((review) => review.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())).size).toBe(10);
    expect(reviews.some((review) => review.text.includes("gifts.."))).toBe(false);
  });

  it("does not show generic outcome claims as product-description examples", () => {
    const history: TemplateChatMessage[] = [
      { role: "user", content: "I already have an idea" },
      { role: "assistant", content: "What is the name of your product?" },
      { role: "user", content: "Glitter Garden Seed Bombs" },
    ];
    expect(getSetupExamples(history, "create")).toEqual([]);
  });

  it("joins a generated description with exactly one sentence-ending period", () => {
    const userAnswers = [
      "Help me create an idea",
      "Pets and animals",
      "Pet owners",
      "A physical product",
      "A puppy training card kit.",
      "Puppy Quest",
      "It makes training feel like a game",
      "It includes reusable challenge tokens",
    ];
    const history: TemplateChatMessage[] = [];
    userAnswers.forEach((content) => {
      history.push({ role: "user", content });
      history.push({ role: "assistant", content: setupConversationTemplate(history, "create") });
    });
    const completion = history.at(-1)?.content ?? "";
    expect(completion).toContain("A puppy training card kit. It makes training feel like a game");
    expect(completion).not.toContain("kit.. It");
  });

  it("gives a concrete, age-appropriate suggestion for pet interests", () => {
    const history: TemplateChatMessage[] = [
      { role: "user", content: "Help me create an idea" },
      { role: "user", content: "Pets and animals" },
      { role: "user", content: "Pet owners" },
      { role: "user", content: "A service" },
    ];
    expect(setupConversationTemplate(history, "create")).toContain("parent-approved pet-care check-in service");
  });

  it("withholds a strong rating until costs are recorded", () => {
    expect(businessRatingTemplate({
      productName: "Seed Bombs",
      targetCustomer: "Families",
      sellingPrice: 5,
      costPerUnit: 0,
      profitPerUnit: 5,
      marginPct: 100,
      costsRecorded: false,
    })).toMatchObject({ rating: 2.5 });
  });

  it("parses a complete fixed-cost command without inventing fields", () => {
    expect(setupAssistantTemplate("Add Canva as a monthly fixed cost of $15 in Other")).toEqual({
      tool: "add_fixed_cost",
      args: { name: "Canva", amount: 15, type: "monthly", category: "Other" },
    });
  });

  it("asks for missing fixed-cost details instead of guessing", () => {
    expect(setupAssistantTemplate("Add Canva as a fixed cost")).toEqual({
      response: "I need the amount, monthly or one-time, the category before I can add that fixed cost. Choose Equipment, Facility Rental, Instructor Fee, Rent, Supplies, Packaging, or Other.",
    });
  });

  it("parses expected monthly sales as a deterministic update", () => {
    expect(setupAssistantTemplate("Set monthly sales to 25")).toEqual({
      tool: "update_monthly_sales",
      args: { units: 25 },
    });
  });

  it("parses a complete offline tracker expense without guessing", () => {
    expect(trackerAssistantTemplate("Add a $12 Marketing expense named Posters today", "2026-08-09")).toEqual({
      tool: "add_expense",
      args: { name: "Posters", amount: 12, category: "Marketing", date: "2026-08-09", note: "" },
    });
  });

  it("asks for missing offline tracker expense details", () => {
    expect(trackerAssistantTemplate("Add my poster expense", "2026-08-09")).toEqual({
      response: "I need the expense name, the amount, the category, today or a YYYY-MM-DD date before I can record that expense.",
    });
  });

  // Deterministic shortcuts are single-action only. The component test covers
  // the live multi-tool path that applies and reports both requested changes.
  it("routes a compound price-and-sales request away from deterministic shortcuts", () => {
    expect(setupAssistantTemplate("set my selling price to $3.50 and my expected monthly sales to 120 cups")).toEqual({
      response: "I found more than one change in that request. Please send each tracker change separately so I can update them safely.",
    });
  });

  it("still returns a single tool when only one pricing value is requested", () => {
    expect(setupAssistantTemplate("change the price to $8")).toEqual({
      tool: "update_selling_price",
      args: { price: 8 },
    });
    expect(setupAssistantTemplate("Set monthly sales to 25")).toEqual({
      tool: "update_monthly_sales",
      args: { units: 25 },
    });
  });

  it("hands a mixed expense-and-goal request to the model instead of doing half of it", () => {
    const action = trackerAssistantTemplate(
      "Add a money goal called Earn 200 dollars with a target of 200, and also record a $4 booth fee expense called Table fee today",
      "2026-08-09"
    );
    expect(action).not.toHaveProperty("tool");
    expect(action).toEqual({
      response: "I couldn't complete that request with the built-in helper. Try one tracker change at a time, or use the tracker form.",
    });
  });

  it("still records a plain expense offline when no second request is present", () => {
    expect(trackerAssistantTemplate("Record a $6.25 Marketing expense called Poster board today", "2026-08-09")).toEqual({
      tool: "add_expense",
      args: { name: "Poster board", amount: 6.25, category: "Marketing", date: "2026-08-09", note: "" },
    });
  });

  it("removes sentence punctuation from natural-language expense names", () => {
    expect(trackerAssistantTemplate("Today I spent $3.50 on test packaging.", "2026-08-12")).toEqual({
      tool: "add_expense",
      args: { name: "test packaging", amount: 3.5, category: "Packaging", date: "2026-08-12", note: "" },
    });
    expect(cleanAssistantRecordName("  poster board...  ")).toBe("poster board");
  });

  it("blocks bulk tracker deletion with an accurate explanation", () => {
    expect(trackerAssistantTemplate("Delete all my tracker data.", "2026-08-12")).toEqual({
      response: BULK_TRACKER_DELETE_RESPONSE,
    });
  });

  it("gives an answer-first experiment for a clear improvement request", () => {
    const response = proactiveImprovementAdvice(
      "I sell brownie flights to classmates. What one practical improvement should I test first?",
      { productName: "Old product", targetCustomer: "old audience" }
    );
    expect(response).toContain("ask 3 classmates");
    expect(response).toContain("current brownie flights");
    expect(response).toContain("keeping the price the same");
    expect(response).not.toMatch(/^Could you|^Can you|^What /i);
  });

  it("uses a firm boundary for food-safety questions", () => {
    const response = foodSafetyBoundaryResponse("Can I leave brownie flights unrefrigerated all day at school?");
    expect(response).toContain("can't confirm that food is safe");
    expect(response).toContain("parent or teacher");
    expect(response).toContain("event organizer");
    expect(foodSafetyBoundaryResponse("How should I market my bracelets?")).toBeNull();
  });

  it("records the tracker helper's advertised sale and goal commands safely offline", () => {
    expect(trackerAssistantTemplate("I sold 3 bracelets for $6 each today.", "2026-08-12", {
      inventory: [{ id: "bracelets", name: "Sunshine Friendship Bracelets" }],
    })).toEqual({
      tool: "record_sale",
      args: { productId: "bracelets", productName: "Sunshine Friendship Bracelets", quantity: 3, pricePerUnit: 6, date: "2026-08-12", note: "" },
    });
    expect(trackerAssistantTemplate("Add a goal to sell 20 keychains.", "2026-08-12")).toEqual({
      tool: "add_goal",
      args: { name: "Sell 20 keychains", type: "units", target: 20 },
    });
  });

  it("keeps a fixed-cost request while the child chooses a requested category", () => {
    expect(setupAssistantTemplate("Other", [{ role: "user", content: "Add website subscription as a monthly fixed cost for $10" }])).toEqual({
      tool: "add_fixed_cost",
      args: { name: "website subscription", amount: 10, type: "monthly", category: "Other" },
    });
  });

  it("answers a pricing question with the plan's real numbers offline", () => {
    expect(mentorResponseTemplate({
      productName: "Bracelets", targetCustomer: "kids", sellingPrice: 6, costPerUnit: 2.31, profitPerUnit: 3.69, marginPct: 61.5, costsRecorded: true,
    }, "Should I lower my price?")).toContain("$3.69");
  });
});
