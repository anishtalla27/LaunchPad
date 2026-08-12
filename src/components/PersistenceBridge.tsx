import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useAppState } from "@/context/AppStateContext";
import { usePersistence } from "@/context/PersistenceContext";
import { useTracker } from "@/context/TrackerContext";
import { supabase } from "@/lib/supabase/client";
import {
  markPersistenceLocal,
  markPersistencePaused,
  markPersistenceRetrying,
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
import {
  buildGuestImport,
  finishPendingGuestImport,
  guestImportAlreadyFinished,
  readPendingGuestImport,
} from "@/lib/guest-import";
import { withPersistenceRetry } from "@/lib/supabase/retry-policy";
import { touchUserActivity } from "@/lib/supabase/user-activity";

export function PersistenceBridge() {
  const { availability, userId, isPermanent } = useAuth();
  const { state, hydrateState } = useAppState();
  const { data, hydrateData } = useTracker();
  const { retryVersion, setCloudReady } = usePersistence();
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
      setCloudReady(false);
      if (availability === "local-only") markPersistenceLocal();
      return;
    }
    const client = supabase;
    let active = true;
    setCloudReady(false);
    markPersistenceSaving({ resetPaused: true });

    void withPersistenceRetry(async () => {
      if (!active) return;
      await touchUserActivity(client);
      if (!active) return;
      await migrateLocalStorageOnce(client, userId);
      if (!active) return;

      // Products are relationship parents for drafts and tracker records. Sync
      // every newer cached product first so a previously-offline sample or import
      // cannot fail its dependent tracker write with a foreign-key error.
      const remoteProducts = await listProductsRemote(client);
      if (!active) return;
      const cachedProducts = readSavedProducts();
      const cachedById = new Map(cachedProducts.map((product) => [product.id, product]));
      const remoteById = new Map(remoteProducts.map((product) => [product.id, product]));
      const initiallyMergedProducts = mergeRemoteAndCachedProducts(remoteProducts);
      for (const product of initiallyMergedProducts) {
        const remote = remoteById.get(product.id);
        const cached = cachedById.get(product.id);
        if (cached && (!remote || cached.updatedAt > remote.updatedAt)) {
          await saveProductRemote(product, client);
          if (!active) return;
        }
      }
      replaceSavedProductsCache(initiallyMergedProducts);

      if (readDraftCacheMeta().pending) {
        await saveDraftRemote(userId, stateRef.current, collectActiveProductSidecars(), client);
        if (!active) return;
        markDraftCacheSynced();
      }
      if (readTrackerCacheMeta().pending) {
        await saveTrackerRemote(trackerRef.current, client);
        if (!active) return;
        markTrackerCacheSynced();
      }

      const [remoteDraft, remoteTracker] = await Promise.all([
        loadDraftRemote(userId, client),
        loadTrackerRemote(client),
      ]);
      if (!active) return;
      let finalRemoteProducts = initiallyMergedProducts;
      let finalRemoteDraft = remoteDraft;
      let finalRemoteTracker = remoteTracker;
      const pendingImport = isPermanent ? readPendingGuestImport() : null;
      if (pendingImport && !guestImportAlreadyFinished(userId, pendingImport.importId)) {
        const imported = buildGuestImport(pendingImport, userId, initiallyMergedProducts, remoteTracker, Boolean(remoteDraft));
        if (imported.imported) {
          finalRemoteProducts = imported.products;
          finalRemoteTracker = imported.tracker;
          for (const product of imported.products.filter((item) => item.id.startsWith(`import-${pendingImport.importId.slice(0, 8)}-`))) {
            await saveProductRemote(product, client);
            if (!active) return;
          }
          await saveTrackerRemote(finalRemoteTracker, client);
          if (!active) return;
          if (imported.draft) {
            await saveDraftRemote(userId, imported.draft, pendingImport.sidecars, client);
            if (!active) return;
            finalRemoteDraft = { state: imported.draft, sidecars: pendingImport.sidecars };
          }
        }
        finishPendingGuestImport(userId, pendingImport.importId);
      }

      const mergedProducts = mergeRemoteAndCachedProducts(finalRemoteProducts);
      if (!active) return;
      replaceSavedProductsCache(mergedProducts);
      if (finalRemoteDraft) {
        restoreActiveProductSidecars(finalRemoteDraft.sidecars);
        hydrateState(finalRemoteDraft.state);
      }
      hydrateData(finalRemoteTracker);
      setCloudReady(true);
      markPersistenceSaved();
    }, ({ error, retryCount, delayMs }) => {
      if (active) markPersistenceRetrying(error, retryCount, delayMs);
    }).catch((error) => {
      if (!active) return;
      setCloudReady(false);
      markPersistencePaused(error);
    });

    return () => {
      active = false;
    };
  }, [availability, hydrateData, hydrateState, isPermanent, retryVersion, setCloudReady, userId]);

  return null;
}
