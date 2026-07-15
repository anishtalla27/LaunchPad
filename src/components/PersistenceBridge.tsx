import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAppState } from "@/context/AppStateContext";
import { usePersistence } from "@/context/PersistenceContext";
import { useTracker } from "@/context/TrackerContext";
import { supabase } from "@/lib/supabase/client";
import {
  markPersistenceLocal,
  markPersistenceSaved,
  markPersistenceSaving,
} from "@/lib/supabase/sync-status";
import {
  listProductsRemote,
  loadDraftRemote,
  mergeRemoteAndCachedProducts,
  replaceSavedProductsCache,
  saveDraftRemote,
  saveProductRemote,
} from "@/lib/supabase/product-repository";
import { loadTrackerRemote, saveTrackerRemote } from "@/lib/supabase/tracker-repository";
import { migrateLocalStorageOnce } from "@/lib/supabase/migration";
import {
  markDraftCacheSynced,
  markTrackerCacheSynced,
  readDraftCacheMeta,
  readTrackerCacheMeta,
} from "@/lib/supabase/cache-meta";
import {
  collectActiveProductSidecars,
  readSavedProducts,
  restoreActiveProductSidecars,
} from "@/lib/saved-products";

export function PersistenceBridge() {
  const { availability, userId } = useAuth();
  const { state, hydrateState } = useAppState();
  const { data, hydrateData } = useTracker();
  const { setCloudReady } = usePersistence();
  const [retry, setRetry] = useState(0);
  const stateRef = useRef(state);
  const trackerRef = useRef(data);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    trackerRef.current = data;
  }, [data]);

  useEffect(() => {
    if (availability !== "cloud" || !userId || !supabase) {
      if (availability === "local-only") markPersistenceLocal();
      return;
    }
    let active = true;
    let retryId: number | undefined;
    setCloudReady(false);
    markPersistenceSaving();

    void (async () => {
      await migrateLocalStorageOnce(supabase, userId);

      if (readDraftCacheMeta().pending) {
        await saveDraftRemote(userId, stateRef.current, collectActiveProductSidecars(), supabase);
        markDraftCacheSynced();
      }
      if (readTrackerCacheMeta().pending) {
        await saveTrackerRemote(trackerRef.current, supabase);
        markTrackerCacheSynced();
      }

      const [remoteProducts, remoteDraft, remoteTracker] = await Promise.all([
        listProductsRemote(supabase),
        loadDraftRemote(userId, supabase),
        loadTrackerRemote(supabase),
      ]);
      const mergedProducts = mergeRemoteAndCachedProducts(remoteProducts);
      const remoteById = new Map(remoteProducts.map((product) => [product.id, product]));
      const localById = new Map(readSavedProducts().map((product) => [product.id, product]));
      for (const product of mergedProducts) {
        const remote = remoteById.get(product.id);
        const local = localById.get(product.id);
        if (local && (!remote || local.updatedAt > remote.updatedAt)) {
          await saveProductRemote(product, supabase);
        }
      }

      if (!active) return;
      replaceSavedProductsCache(mergedProducts);
      if (remoteDraft) {
        restoreActiveProductSidecars(remoteDraft.sidecars);
        hydrateState(remoteDraft.state);
      }
      hydrateData(remoteTracker);
      setCloudReady(true);
      markPersistenceSaved();
    })().catch(() => {
      if (!active) return;
      setCloudReady(false);
      markPersistenceLocal();
      retryId = window.setTimeout(() => setRetry((value) => value + 1), 5000);
    });

    return () => {
      active = false;
      if (retryId !== undefined) window.clearTimeout(retryId);
    };
  }, [availability, hydrateData, hydrateState, retry, setCloudReady, userId]);

  return null;
}
