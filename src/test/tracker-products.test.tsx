import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import { TrackerProvider } from "@/context/TrackerContext";
import { buildSampleSavedProducts } from "@/lib/sample-business";
import { writeSavedProducts } from "@/lib/saved-products";
import TrackerPage from "@/pages/TrackerPage";

function renderProducts() {
  return render(
    <AppStateProvider>
      <TrackerProvider>
        <MemoryRouter initialEntries={["/tracker?tab=products"]}>
          <Routes>
            <Route path="/tracker" element={<TrackerPage />} />
            <Route path="/setup" element={<div>Product editor</div>} />
            <Route path="/" element={<div>LaunchPad home</div>} />
          </Routes>
        </MemoryRouter>
      </TrackerProvider>
    </AppStateProvider>
  );
}

describe("Integrated tracker products tab", () => {
  beforeEach(() => {
    window.localStorage.clear();
    writeSavedProducts([buildSampleSavedProducts("2026-08-02")[0]]);
  });

  it("shows real saved-product details and repeat-safe management actions", () => {
    renderProducts();
    expect(screen.getByRole("heading", { name: "Products" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sunshine Friendship Bracelets" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /view details/i }));
    expect(screen.getByText(/kids and families shopping/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /duplicate/i }));
    expect(screen.getByRole("heading", { name: "Sunshine Friendship Bracelets Copy" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /delete sunshine friendship bracelets copy/i }));
    fireEvent.click(screen.getByRole("button", { name: "Delete?" }));
    expect(screen.queryByRole("heading", { name: "Sunshine Friendship Bracelets Copy" })).not.toBeInTheDocument();
  });

  it("opens the existing product editor from inside the tracker", () => {
    renderProducts();
    fireEvent.click(screen.getByRole("button", { name: /edit product/i }));
    expect(screen.getByText("Product editor")).toBeInTheDocument();
  });

  it("uses LaunchPad as the home button", () => {
    renderProducts();
    fireEvent.click(screen.getByRole("button", { name: "LaunchPad" }));
    expect(screen.getByText("LaunchPad home")).toBeInTheDocument();
  });

  it("keeps a login action visible for guests", () => {
    renderProducts();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
  });
});
