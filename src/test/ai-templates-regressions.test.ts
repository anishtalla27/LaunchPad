import { describe, expect, it } from "vitest";
import {
  businessRatingTemplate,
  getSetupExamples,
  setupConversationTemplate,
  setupAssistantTemplate,
  trackerAssistantTemplate,
  type TemplateChatMessage,
} from "@/lib/ai-templates";

describe("AI template regressions", () => {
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
      response: "I need the amount, monthly or one-time, the category before I can add that fixed cost.",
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
});
