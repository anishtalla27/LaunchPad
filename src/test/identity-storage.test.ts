import { beforeEach, describe, expect, it } from "vitest";
import {
  activeStorageScope,
  scopedStorageKey,
  setActiveStorageScope,
  storageGetItem,
  storageSetItem,
} from "@/lib/identity-storage";

describe("identity-scoped device storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("copies legacy data once and isolates later account caches", () => {
    window.localStorage.setItem("priceit_app_state_v1", JSON.stringify({ product: "guest" }));
    setActiveStorageScope("user:guest", { migrateLegacy: true });
    expect(activeStorageScope()).toBe("user:guest");
    expect(storageGetItem("priceit_app_state_v1")).toContain("guest");

    storageSetItem("priceit_app_state_v1", JSON.stringify({ product: "guest updated" }));
    setActiveStorageScope("user:account");
    expect(storageGetItem("priceit_app_state_v1")).toBeNull();
    storageSetItem("priceit_app_state_v1", JSON.stringify({ product: "account" }));

    expect(window.localStorage.getItem(scopedStorageKey("priceit_app_state_v1", "user:guest"))).toContain("guest updated");
    expect(storageGetItem("priceit_app_state_v1")).toContain("account");
  });
});
