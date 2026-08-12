import { describe, expect, it } from "vitest";
import { quantityWithItemName } from "@/lib/tracker-copy";

describe("tracker material quantity copy", () => {
  it("does not repeat a unit already used as the material name", () => {
    expect(quantityWithItemName(50, "beads", "Beads")).toBe("50 Beads");
    expect(quantityWithItemName(3, "bags", "Gift bags")).toBe("3 Gift bags");
  });

  it("keeps the unit when it adds useful context", () => {
    expect(quantityWithItemName(25, "pieces", "Glow cord")).toBe("25 pieces of Glow cord");
  });
});
