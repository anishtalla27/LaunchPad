import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ChronicleButton } from "@/components/ui/chronicle-button";
import { HelpTooltip } from "@/components/ui/help-tooltip";

describe("shared control accessibility", () => {
  it("gives ChronicleButton one name and hides both animated text layers", () => {
    const { container } = render(<ChronicleButton text="Continue" />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument();
    expect(container.querySelectorAll("button > span[aria-hidden='true']")).toHaveLength(2);
  });

  it("keeps a stable tooltip description, opens on focus, and dismisses on Escape", () => {
    render(<HelpTooltip term="Profit margin" />);
    const button = screen.getByRole("button", { name: /what is profit margin/i });
    const describedBy = button.getAttribute("aria-describedby");
    const tooltip = screen.getByRole("tooltip", { hidden: true });

    expect(describedBy).toBe(tooltip.id);
    expect(button).toHaveClass("h-11", "w-11");
    expect(tooltip).not.toBeVisible();

    fireEvent.focus(button);
    expect(screen.getByRole("tooltip")).toBeVisible();
    expect(button).toHaveAttribute("aria-describedby", describedBy);

    fireEvent.keyDown(button, { key: "Escape" });
    expect(tooltip).not.toBeVisible();
  });
});
