import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import LegalPage from "@/pages/LegalPage";

vi.mock("@/lib/release-safety", () => ({
  CHILD_DATA_MODE: "local-only",
}));

describe("publication policy pages", () => {
  it.each([
    ["/privacy", "Privacy notice", "Retention and deletion"],
    ["/terms", "Terms of use", "Ending use"],
    ["/family-safety", "Family safety guide", "Review and remove data"],
  ])("renders %s with publication and family guidance", (path, heading, safetySection) => {
    render(<MemoryRouter initialEntries={[path]}><LegalPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Legal and family information" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: safetySection })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/independent educational project/i);
    expect(screen.getByRole("heading", { name: "Contact and questions" })).toBeInTheDocument();
  });

  it("does not describe dormant cloud account or external AI features as available", () => {
    const { unmount } = render(<MemoryRouter initialEntries={["/privacy"]}><LegalPage /></MemoryRouter>);
    expect(screen.getByRole("note")).toHaveTextContent(/not as part of another organization/i);
    expect(screen.queryByText(/generate requested ai guidance/i)).not.toBeInTheDocument();

    unmount();
    render(<MemoryRouter initialEntries={["/terms"]}><LegalPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Device saving and security" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Calculations and built-in guidance" })).toBeInTheDocument();
    expect(screen.queryByText(/permanent account-deletion control/i)).not.toBeInTheDocument();
  });

  it("shows the Supabase-backed contact form only on the terms page and confirms submission", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const { unmount } = render(<MemoryRouter initialEntries={["/privacy"]}><LegalPage /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Send message" })).not.toBeInTheDocument();
    unmount();

    render(<MemoryRouter initialEntries={["/terms"]}><LegalPage /></MemoryRouter>);
    await user.type(screen.getByLabelText(/^Name/), "Jamie");
    await user.selectOptions(screen.getByLabelText(/^Message type/), "Feedback");
    await user.type(screen.getByLabelText(/^Message \*/), "This is a helpful planning tool.");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(screen.getByText("Message sent. Thank you!")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith("/api/contact", expect.objectContaining({ method: "POST" }));
  });

  it("does not claim an affiliation or publish another organization's contact details", () => {
    render(<MemoryRouter initialEntries={["/privacy"]}><LegalPage /></MemoryRouter>);
    const page = document.body.textContent?.toLowerCase() ?? "";
    expect(page).not.toContain("little ceos");
    expect(page).not.toContain("littleceos.org");
    expect(page).not.toContain("firestone");
    expect(page).not.toContain("571");
  });
});
