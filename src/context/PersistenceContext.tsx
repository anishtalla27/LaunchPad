/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useMemo, useState, useSyncExternalStore } from "react";
import {
  getPersistenceSnapshot,
  subscribeToPersistence,
  type PersistenceStatus,
} from "@/lib/supabase/sync-status";

export interface RetryMetadata {
  retryCount: number;
  lastAttemptAt: number;
  nextRetryAt: number | null;
  error: string | null;
}

interface PersistenceContextValue {
  cloudReady: boolean;
  setCloudReady: (ready: boolean) => void;
  retryVersion: number;
  retrySync: () => void;
  syncStatus: PersistenceStatus;
  retryMetadata: RetryMetadata;
}

const PersistenceContext = createContext<PersistenceContextValue>({
  cloudReady: false,
  setCloudReady: () => undefined,
  retryVersion: 0,
  retrySync: () => undefined,
  syncStatus: "local",
  retryMetadata: { retryCount: 0, lastAttemptAt: 0, nextRetryAt: null, error: null },
});

export function PersistenceProvider({ children }: { children: React.ReactNode }) {
  const [cloudReady, setCloudReady] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const snapshot = useSyncExternalStore(
    subscribeToPersistence,
    getPersistenceSnapshot,
    getPersistenceSnapshot
  );
  const value = useMemo(() => ({
    cloudReady,
    setCloudReady,
    retryVersion,
    retrySync: () => setRetryVersion((value) => value + 1),
    syncStatus: snapshot.status,
    retryMetadata: {
      retryCount: snapshot.retryCount,
      lastAttemptAt: snapshot.lastAttemptAt,
      nextRetryAt: snapshot.nextRetryAt,
      error: snapshot.error,
    },
  }), [cloudReady, retryVersion, snapshot]);
  return <PersistenceContext.Provider value={value}>{children}</PersistenceContext.Provider>;
}

export function usePersistence() {
  return useContext(PersistenceContext);
}
