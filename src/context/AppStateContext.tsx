import React, { createContext, useCallback, useContext, useState } from "react";
import type { SavedProduct } from "@/lib/saved-products";
import {
  clearActiveProductSidecarData,
  collectActiveProductSidecars,
  restoreProductSidecarData,
} from "@/lib/saved-products";
import { useAuth } from "@/context/AuthContext";
import { enqueueDraftSave } from "@/lib/supabase/product-repository";
import { usePersistence } from "@/context/PersistenceContext";
import { markDraftCachePending } from "@/lib/supabase/cache-meta";
import { DRAFT_CACHE_CHANGED_EVENT } from "@/lib/supabase/draft-cache";
import { STORAGE_SCOPE_CHANGED_EVENT, storageGetItem, storageSetItem } from "@/lib/identity-storage";

export interface ProductInfo {
  id: string;
  productName: string;
  productDescription: string;
  targetCustomer: string;
  specialFeature: string;
  category: string;
  currentChallenge: string;
  improvementGoal: string;
  inspiration: string;
}

export type JourneyMode = "create" | "improve";

export type FixedCostCategory =
  | "Equipment"
  | "Facility Rental"
  | "Instructor Fee"
  | "Rent"
  | "Supplies"
  | "Packaging"
  | "Other";
export type CostType = "one-time" | "monthly";

export interface FixedCostItem {
  id: string;
  name: string;
  totalCost: number | "";
  type: CostType;
  monthsOfUse: number | "";
  category: FixedCostCategory;
}

export type VariableCostCategory = "Materials" | "Ingredients" | "Packaging" | "Labor" | "Other";

export interface VariableCostItem {
  id: string;
  name: string;
  pricePerPack: number | "";
  unitsPerPack: number | "";
  unitsPerProduct: number | "";
  category: VariableCostCategory;
}

export interface PricingInfo {
  sellingPrice: number | "";
  unitsPerMonth: number | "";
}

// Deterministic "existing product" state captured during the Improve journey's
// intake wizard, kept separate from the "proposed" plan the user then builds
// with the normal costs/pricing pages (fixedCosts/variableCosts/pricing above).
// This is what powers the before/after comparison on the results page.
export interface ImprovementDraft {
  currentProblem: string;
  currentPrice: number | "";
  currentCosts: number | "";
  proposedChange: string;
  expectedBenefit: string;
}

export interface AppState {
  journeyMode: JourneyMode | null;
  activeSavedProductId: string | null;
  productInfo: ProductInfo;
  fixedCosts: FixedCostItem[];
  variableCosts: VariableCostItem[];
  pricing: PricingInfo;
  improvementDraft: ImprovementDraft;
}

function makeDefaultImprovementDraft(): ImprovementDraft {
  return {
    currentProblem: "",
    currentPrice: "",
    currentCosts: "",
    proposedChange: "",
    expectedBenefit: "",
  };
}

function makeDefaultProductInfo(): ProductInfo {
  return {
    id: `product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productName: "",
    productDescription: "",
    targetCustomer: "",
    specialFeature: "",
    category: "",
    currentChallenge: "",
    improvementGoal: "",
    inspiration: "",
  };
}

const defaultProductInfo: ProductInfo = makeDefaultProductInfo();

const defaultState: AppState = {
  journeyMode: null,
  activeSavedProductId: null,
  productInfo: defaultProductInfo,
  fixedCosts: [],
  variableCosts: [],
  pricing: { sellingPrice: "", unitsPerMonth: "" },
  improvementDraft: makeDefaultImprovementDraft(),
};

export const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function loadPersistedState(): AppState {
  if (typeof window === "undefined") return defaultState;
  try {
    const raw = storageGetItem(APP_STATE_STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as unknown;
    if (!isObject(parsed)) return defaultState;

    const productInfo = isObject(parsed.productInfo) ? parsed.productInfo : {};
    const pricing = isObject(parsed.pricing) ? parsed.pricing : {};
    const improvementDraft = isObject(parsed.improvementDraft) ? parsed.improvementDraft : {};
    return {
      journeyMode: parsed.journeyMode === "improve" ? "improve" : parsed.journeyMode === "create" ? "create" : null,
      activeSavedProductId: typeof parsed.activeSavedProductId === "string" ? parsed.activeSavedProductId : null,
      productInfo: {
        ...defaultState.productInfo,
        ...productInfo,
      },
      fixedCosts: Array.isArray(parsed.fixedCosts) ? parsed.fixedCosts as FixedCostItem[] : [],
      variableCosts: Array.isArray(parsed.variableCosts)
        ? parsed.variableCosts as VariableCostItem[]
        : [],
      pricing: {
        ...defaultState.pricing,
        ...pricing,
      },
      improvementDraft: {
        ...makeDefaultImprovementDraft(),
        ...improvementDraft,
      },
    };
  } catch {
    return defaultState;
  }
}

function makeFixedCostItem(): FixedCostItem {
  return {
    id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    totalCost: "",
    type: "one-time",
    monthsOfUse: "",
    category: "Equipment",
  };
}

function makeVariableCostItem(): VariableCostItem {
  return {
    id: `vc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    pricePerPack: "",
    unitsPerPack: "",
    unitsPerProduct: "",
    category: "Materials",
  };
}

interface AppStateContextValue {
  state: AppState;
  lastSavedAt: number;
  beginJourney: (mode: JourneyMode) => void;
  updateProductInfo: (updates: Partial<ProductInfo>) => void;
  addFixedCost: () => string;
  updateFixedCost: (id: string, updates: Partial<FixedCostItem>) => void;
  deleteFixedCost: (id: string) => void;
  addVariableCost: () => string;
  updateVariableCost: (id: string, updates: Partial<VariableCostItem>) => void;
  deleteVariableCost: (id: string) => void;
  updatePricing: (updates: Partial<PricingInfo>) => void;
  updateImprovementDraft: (updates: Partial<ImprovementDraft>) => void;
  setActiveSavedProductId: (id: string | null) => void;
  loadSavedProduct: (product: SavedProduct) => void;
  hydrateState: (state: AppState) => void;
  loadTestProject: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { userId } = useAuth();
  const { cloudReady } = usePersistence();
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const [lastSavedAt, setLastSavedAt] = useState<number>(0);
  const [sidecarRevision, setSidecarRevision] = useState(0);

  React.useEffect(() => {
    const handleScopeChange = () => setState(loadPersistedState());
    window.addEventListener(STORAGE_SCOPE_CHANGED_EVENT, handleScopeChange);
    return () => window.removeEventListener(STORAGE_SCOPE_CHANGED_EVENT, handleScopeChange);
  }, []);

  React.useEffect(() => {
    const handleSidecarChange = () => setSidecarRevision((value) => value + 1);
    window.addEventListener(DRAFT_CACHE_CHANGED_EVENT, handleSidecarChange);
    return () => window.removeEventListener(DRAFT_CACHE_CHANGED_EVENT, handleSidecarChange);
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    storageSetItem(APP_STATE_STORAGE_KEY, JSON.stringify(state));
    markDraftCachePending();
    setLastSavedAt(Date.now());
  }, [state]);

  React.useEffect(() => {
    if (!userId || !cloudReady || typeof window === "undefined") return;
    const timeoutId = window.setTimeout(() => {
      enqueueDraftSave(userId, state, collectActiveProductSidecars());
    }, 700);
    return () => window.clearTimeout(timeoutId);
  }, [cloudReady, sidecarRevision, state, userId]);

  const beginJourney = useCallback((mode: JourneyMode) => {
    clearActiveProductSidecarData();
    setState({
      ...defaultState,
      journeyMode: mode,
      activeSavedProductId: null,
      productInfo: makeDefaultProductInfo(),
      improvementDraft: makeDefaultImprovementDraft(),
    });
  }, []);

  const updateProductInfo = (updates: Partial<ProductInfo>) => {
    setState((prev) => ({
      ...prev,
      productInfo: { ...prev.productInfo, ...updates },
    }));
  };

  const addFixedCost = (): string => {
    const item = makeFixedCostItem();
    setState((prev) => ({ ...prev, fixedCosts: [...prev.fixedCosts, item] }));
    return item.id;
  };

  const updateFixedCost = (id: string, updates: Partial<FixedCostItem>) => {
    setState((prev) => ({
      ...prev,
      fixedCosts: prev.fixedCosts.map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
  };

  const deleteFixedCost = (id: string) => {
    setState((prev) => ({
      ...prev,
      fixedCosts: prev.fixedCosts.filter((item) => item.id !== id),
    }));
  };

  const addVariableCost = (): string => {
    const item = makeVariableCostItem();
    setState((prev) => ({ ...prev, variableCosts: [...prev.variableCosts, item] }));
    return item.id;
  };

  const updateVariableCost = (id: string, updates: Partial<VariableCostItem>) => {
    setState((prev) => ({
      ...prev,
      variableCosts: prev.variableCosts.map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
  };

  const deleteVariableCost = (id: string) => {
    setState((prev) => ({
      ...prev,
      variableCosts: prev.variableCosts.filter((item) => item.id !== id),
    }));
  };

  const updatePricing = (updates: Partial<PricingInfo>) => {
    setState((prev) => ({
      ...prev,
      pricing: { ...prev.pricing, ...updates },
    }));
  };

  const updateImprovementDraft = (updates: Partial<ImprovementDraft>) => {
    setState((prev) => ({
      ...prev,
      improvementDraft: { ...prev.improvementDraft, ...updates },
    }));
  };

  const setActiveSavedProductId = useCallback((id: string | null) => {
    setState((prev) => ({ ...prev, activeSavedProductId: id }));
  }, []);

  const loadSavedProduct = useCallback((product: SavedProduct) => {
    restoreProductSidecarData(product);
    setState({
      journeyMode: product.journeyMode,
      activeSavedProductId: product.id,
      productInfo: product.productInfo,
      fixedCosts: product.fixedCosts,
      variableCosts: product.variableCosts,
      pricing: product.pricing,
      improvementDraft: { ...makeDefaultImprovementDraft(), ...product.improvementDraft },
    });
  }, []);

  const hydrateState = useCallback((nextState: AppState) => {
    setState(nextState);
  }, []);

  const loadTestProject = useCallback(() => {
    clearActiveProductSidecarData();
    setState({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "test-product-friendship-bracelets",
        productName: "Sunshine Friendship Bracelets",
        productDescription:
          "Handmade colorful friendship bracelets with custom color patterns and a small initial charm.",
        targetCustomer:
          "Kids ages 8 to 13 who want affordable gifts for friends, birthdays, camp, and school events.",
        specialFeature:
          "Customers can choose their colors and add one initial charm, so each bracelet feels personal.",
        category: "Handmade accessories",
        currentChallenge:
          "Figuring out a price that is still affordable but leaves enough profit after supplies and booth costs.",
        improvementGoal:
          "Test a price and bundle offer that can earn at least $100 profit in one month.",
        inspiration:
          "Bright summer colors, friendship gifts, craft fairs, and custom bracelets kids can trade.",
      },
      fixedCosts: [
        {
          id: "test-fc-starter-kit",
          name: "Bracelet tool starter kit",
          totalCost: 24,
          type: "one-time",
          monthsOfUse: 6,
          category: "Equipment",
        },
        {
          id: "test-fc-fair-table",
          name: "Craft fair table fee",
          totalCost: 15,
          type: "monthly",
          monthsOfUse: "",
          category: "Rent",
        },
        {
          id: "test-fc-signs",
          name: "Display signs and price cards",
          totalCost: 12,
          type: "one-time",
          monthsOfUse: 4,
          category: "Supplies",
        },
      ],
      variableCosts: [
        {
          id: "test-vc-thread",
          name: "Embroidery thread",
          pricePerPack: 9,
          unitsPerPack: 30,
          unitsPerProduct: 3,
          category: "Materials",
        },
        {
          id: "test-vc-charms",
          name: "Initial charms",
          pricePerPack: 12,
          unitsPerPack: 40,
          unitsPerProduct: 1,
          category: "Materials",
        },
        {
          id: "test-vc-bags",
          name: "Small gift bags",
          pricePerPack: 6,
          unitsPerPack: 50,
          unitsPerProduct: 1,
          category: "Packaging",
        },
        {
          id: "test-vc-labor",
          name: "Making time",
          pricePerPack: 6,
          unitsPerPack: 12,
          unitsPerProduct: 1,
          category: "Labor",
        },
      ],
      pricing: {
        sellingPrice: 6,
        unitsPerMonth: 45,
      },
      improvementDraft: makeDefaultImprovementDraft(),
    });
  }, []);

  return (
    <AppStateContext.Provider
      value={{
        state,
        lastSavedAt,
        beginJourney,
        updateProductInfo,
        addFixedCost,
        updateFixedCost,
        deleteFixedCost,
        addVariableCost,
        updateVariableCost,
        deleteVariableCost,
        updatePricing,
        updateImprovementDraft,
        setActiveSavedProductId,
        loadSavedProduct,
        hydrateState,
        loadTestProject,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used within AppStateProvider");
  return ctx;
}
