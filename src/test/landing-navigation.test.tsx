import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BackgroundPaths } from "@/components/ui/background-paths";
import { AppStateProvider } from "@/context/AppStateContext";
import { TrackerProvider } from "@/context/TrackerContext";

function renderLanding() {
  return render(
    <AppStateProvider>
      <TrackerProvider>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<BackgroundPaths />} />
            <Route path="/tracker" element={<div>Products destination</div>} />
            <Route path="/settings" element={<div>Settings destination</div>} />
          </Routes>
        </MemoryRouter>
      </TrackerProvider>
    </AppStateProvider>
  );
}

describe("landing account navigation", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps My Products and Settings available as subordinate 44px shortcuts", () => {
    const first = renderLanding();
    const products = screen.getByRole("button", { name: "My Products" });
    const settings = screen.getByRole("button", { name: "Settings" });
    expect(products).toHaveClass("h-11", "min-w-11");
    expect(settings).toHaveClass("h-11", "min-w-11");
    expect(products).not.toHaveClass("bg-coral-dark");
    fireEvent.click(products);
    expect(screen.getByText("Products destination")).toBeInTheDocument();
    first.unmount();

    renderLanding();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByText("Settings destination")).toBeInTheDocument();
  });

  it("does not expose internal sample shortcuts on the landing page", () => {
    renderLanding();
    expect(screen.queryByRole("button", { name: "Business sample" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Setup sample" })).not.toBeInTheDocument();
  });
});
