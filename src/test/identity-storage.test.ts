import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  activeStorageScope,
  clearStorageScope,
  rawStorageGetItem,
  rawStorageSetItem,
  scopedStorageKey,
  setActiveStorageScope,
  storageGetItem,
  storageSetItem,
} from "@/lib/identity-storage";

describe("identity-scoped device storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("copies legacy data once and isolates later account caches", () => {
    window.localStorage.setItem("launchpad_app_state_v1", JSON.stringify({ product: "guest" }));
    setActiveStorageScope("user:guest", { migrateLegacy: true });
    expect(activeStorageScope()).toBe("user:guest");
    expect(storageGetItem("launchpad_app_state_v1")).toContain("guest");

    storageSetItem("launchpad_app_state_v1", JSON.stringify({ product: "guest updated" }));
    setActiveStorageScope("user:account");
    expect(storageGetItem("launchpad_app_state_v1")).toBeNull();
    storageSetItem("launchpad_app_state_v1", JSON.stringify({ product: "account" }));

    expect(window.localStorage.getItem(scopedStorageKey("launchpad_app_state_v1", "user:guest"))).toContain("guest updated");
    expect(storageGetItem("launchpad_app_state_v1")).toContain("account");
  });

  it("keeps an in-session fallback for identity metadata when browser storage writes fail", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });

    expect(() => rawStorageSetItem("session-identity", "fallback-id")).not.toThrow();
    expect(rawStorageGetItem("session-identity")).toBe("fallback-id");
    setItem.mockRestore();
  });

  it("removes only the deleted account's scoped cache", () => {
    setActiveStorageScope("user:deleted");
    storageSetItem("launchpad_app_state_v1", "deleted data");
    window.localStorage.setItem(scopedStorageKey("launchpad_app_state_v1", "user:kept"), "kept data");

    clearStorageScope("user:deleted");

    expect(activeStorageScope()).toBeNull();
    expect(window.localStorage.getItem(scopedStorageKey("launchpad_app_state_v1", "user:deleted"))).toBeNull();
    expect(window.localStorage.getItem(scopedStorageKey("launchpad_app_state_v1", "user:kept"))).toBe("kept data");
  });
});
