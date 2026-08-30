import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import TrackerAccessGate, { TRACKER_GUEST_ACCESS_KEY } from "@/components/TrackerAccessGate";

const authState = vi.hoisted(() => ({
  isPermanent: false,
  isAnonymous: true,
  availability: "cloud",
  busy: false,
  error: null,
  clearError: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithEmail: vi.fn(),
  continueWithGoogle: vi.fn(),
  sendPasswordReset: vi.fn(),
}));

vi.mock("@/context/AuthContext", () => ({ useAuth: () => authState }));
vi.mock("@/pages/TrackerPage", () => ({ default: () => <div>Tracker loaded</div> }));

describe("Track My Business account gate", () => {
  beforeEach(() => {
    window.localStorage.clear();
    authState.isPermanent = false;
    authState.availability = "cloud";
  });

  it("offers optional account choices on first tracker entry", () => {
    render(<MemoryRouter><TrackerAccessGate /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /keep your progress safe/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue with google/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue without an account/i })).toBeEnabled();
  });

  it("remembers guest continuation on the device", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><TrackerAccessGate /></MemoryRouter>);
    await user.click(screen.getByRole("button", { name: /continue without an account/i }));
    expect(window.localStorage.getItem(TRACKER_GUEST_ACCESS_KEY)).toBe("1");
    expect(screen.getByText("Tracker loaded")).toBeInTheDocument();
  });

  it("opens directly for permanent accounts", () => {
    authState.isPermanent = true;
    render(<MemoryRouter><TrackerAccessGate /></MemoryRouter>);
    expect(screen.getByText("Tracker loaded")).toBeInTheDocument();
  });

  it("opens directly when the published release is device-only", () => {
    authState.availability = "local-only";
    render(<MemoryRouter><TrackerAccessGate /></MemoryRouter>);
    expect(screen.getByText("Tracker loaded")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /keep your progress safe/i })).not.toBeInTheDocument();
  });
});
