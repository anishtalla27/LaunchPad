import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SettingsPage from "@/pages/SettingsPage";
import { AccountDeletionDialog } from "@/components/ui/account-deletion-dialog";

const auth = vi.hoisted(() => ({
  availability: "cloud",
  session: { user: { id: "account-user", email: "owner@example.test", is_anonymous: false, identities: [{ provider: "google" }] } },
  userId: "account-user",
  isAnonymous: false,
  isPermanent: true,
  busy: false,
  error: null,
  updatePassword: vi.fn(),
  sendPasswordReset: vi.fn(),
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
  clearError: vi.fn(),
}));

vi.mock("@/context/AuthContext", () => ({ useAuth: () => auth }));

describe("account deletion controls", () => {
  beforeEach(() => {
    auth.deleteAccount.mockReset().mockResolvedValue({ ok: true });
  });

  it("hides password controls for a Google-only account", () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    expect(screen.getByText(/signs in with Google/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /update password/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /password reset/i })).not.toBeInTheDocument();
  });

  it("requires an explicit DELETE confirmation before deleting", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    await user.click(screen.getByRole("button", { name: "Delete account and data" }));
    const deleteButton = screen.getByRole("button", { name: "Delete permanently" });
    expect(deleteButton).toBeDisabled();

    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    expect(deleteButton).toBeEnabled();
    await user.click(deleteButton);

    expect(auth.deleteAccount).toHaveBeenCalledTimes(1);
  });

  it("traps keyboard focus, closes with Escape, and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);

    const trigger = screen.getByRole("button", { name: "Delete account and data" });
    await user.click(trigger);

    const confirmation = screen.getByLabelText("Type DELETE to confirm");
    const cancel = screen.getByRole("button", { name: "Keep account" });
    expect(confirmation).toHaveFocus();

    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(confirmation).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("describes browser erasure without claiming that a cloud account exists", () => {
    render(
      <AccountDeletionDialog
        busy={false}
        deviceOnly
        isGuest={false}
        onCancel={() => undefined}
        onConfirm={async () => undefined}
      />
    );

    expect(screen.getByRole("dialog", { name: "Erase device data?" })).toHaveTextContent(/data saved in this browser/i);
    expect(screen.queryByText(/deletes this account/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep device data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Erase permanently" })).toBeDisabled();
  });

  it("returns to the home screen by default instead of sending home users to the tracker", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/" element={<p>Home destination</p>} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: "Back to home" }));
    expect(screen.getByText("Home destination")).toBeInTheDocument();
  });

  it("returns to the exact tracker view when settings was opened from the tracker", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[{ pathname: "/settings", state: { returnTo: "/tracker?tab=sales", returnLabel: "Track My Business" } }]}>
        <Routes>
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/tracker" element={<p>Sales destination</p>} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(screen.getByRole("button", { name: "Back to Track My Business" }));
    expect(screen.getByText("Sales destination")).toBeInTheDocument();
  });
});
