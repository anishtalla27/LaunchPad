import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SettingsPage from "@/pages/SettingsPage";
import { AccountDeletionDialog } from "@/components/ui/account-deletion-dialog";

const auth = vi.hoisted(() => ({
  availability: "cloud",
  session: { user: { id: "account-user", email: "owner@example.test", is_anonymous: false, identities: [] } },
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
});
