/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useMemo, useState } from "react";

interface PersistenceContextValue {
  cloudReady: boolean;
  setCloudReady: (ready: boolean) => void;
}

const PersistenceContext = createContext<PersistenceContextValue>({
  cloudReady: false,
  setCloudReady: () => undefined,
});

export function PersistenceProvider({ children }: { children: React.ReactNode }) {
  const [cloudReady, setCloudReady] = useState(false);
  const value = useMemo(() => ({ cloudReady, setCloudReady }), [cloudReady]);
  return <PersistenceContext.Provider value={value}>{children}</PersistenceContext.Provider>;
}

export function usePersistence() {
  return useContext(PersistenceContext);
}
