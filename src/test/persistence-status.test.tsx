import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SaveStatus } from "@/components/ui/save-status";
import { PersistenceProvider, usePersistence } from "@/context/PersistenceContext";
import {
  markPersistenceLocal,
  markPersistencePaused,
  markPersistenceRetrying,
  markPersistenceSaved,
  markPersistenceSaving,
} from "@/lib/supabase/sync-status";

function PersistenceProbe() {
  const { retryVersion, retryMetadata, syncStatus } = usePersistence();
  return <output aria-label="Persistence context">{`${syncStatus}|${retryVersion}|${retryMetadata.retryCount}|${retryMetadata.nextRetryAt ? "scheduled" : "none"}`}</output>;
}

describe("paused cloud sync", () => {
  beforeEach(() => {
    act(() => markPersistenceLocal());
  });

  it("exposes retry metadata and offers a manual retry after exhaustion", async () => {
    const user = userEvent.setup();
    render(<PersistenceProvider><SaveStatus /><PersistenceProbe /></PersistenceProvider>);

    act(() => markPersistenceRetrying(new Error("offline"), 2, 4000));
    expect(screen.getByLabelText("Persistence context")).toHaveTextContent("saving|0|2|scheduled");

    act(() => markPersistencePaused(new Error("offline")));
    expect(screen.getByText("Sync paused — saved on this device")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toHaveClass("min-h-11");
    expect(screen.getByLabelText("Persistence context")).toHaveTextContent("sync-paused|0|2|none");

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.getByLabelText("Persistence context")).toHaveTextContent("sync-paused|1|2|none");
  });

  it("does not let another queue hide an exhausted sync failure", () => {
    render(<PersistenceProvider><PersistenceProbe /></PersistenceProvider>);

    act(() => markPersistencePaused(new Error("tracker failed")));
    act(() => markPersistenceSaving());
    act(() => markPersistenceSaved());
    expect(screen.getByLabelText("Persistence context")).toHaveTextContent("sync-paused|0|0|none");

    act(() => markPersistenceSaving({ resetPaused: true }));
    act(() => markPersistenceSaved());
    expect(screen.getByLabelText("Persistence context")).toHaveTextContent("saved|0|0|none");
  });
});
