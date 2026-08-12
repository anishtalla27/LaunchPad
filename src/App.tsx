import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { AppStateProvider, useAppState } from "@/context/AppStateContext";
import { TrackerProvider } from "@/context/TrackerContext";
import type { JourneyMode } from "@/context/AppStateContext";
import { AuthProvider } from "@/context/AuthContext";
import { PersistenceProvider } from "@/context/PersistenceContext";
import { PersistenceBridge } from "@/components/PersistenceBridge";

const DemoBackgroundPaths = lazy(() =>
  import("@/components/ui/demo").then((module) => ({ default: module.DemoBackgroundPaths }))
);
const SetupPage = lazy(() => import("@/pages/SetupPage"));
const FixedCostsPage = lazy(() => import("@/pages/FixedCostsPage"));
const VariableCostsPage = lazy(() => import("@/pages/VariableCostsPage"));
const PricingPage = lazy(() => import("@/pages/PricingPage"));
const PricingLabPage = lazy(() => import("@/pages/PricingLabPage"));
const PricingStrategiesPage = lazy(() => import("@/pages/PricingStrategiesPage"));
const PricingStrategyPage = lazy(() => import("@/pages/PricingStrategyPage"));
const ResultsPage = lazy(() => import("@/pages/ResultsPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));
const TrackerAccessGate = lazy(() => import("@/components/TrackerAccessGate"));
const AuthCallbackPage = lazy(() => import("@/pages/AuthCallbackPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const LegalPage = lazy(() => import("@/pages/LegalPage"));
const SetupFlowAssistant = lazy(() =>
  import("@/components/ui/setup-flow-assistant").then((module) => ({ default: module.SetupFlowAssistant }))
);

function RouteLoadingScreen() {
  return (
    <main
      id="main-content"
      className="min-h-[100dvh] bg-[#F8FAFB] px-4 py-10 text-ink sm:px-6 lg:px-10"
      aria-busy="true"
      aria-label="Loading LaunchPad page"
    >
      <div className="mx-auto w-full max-w-[1180px]">
        <div className="inline-flex rounded-full bg-sky px-4 py-2 text-sm font-extrabold text-white">
          LaunchPad
        </div>
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(21rem,0.85fr)]">
          <section className="rounded-3xl border border-sky-soft bg-white p-6 shadow-[0_10px_30px_rgba(47,48,69,0.05)] sm:p-8">
            <div className="skeleton h-8 w-3/5 max-w-md" />
            <div className="skeleton mt-4 h-4 w-4/5 max-w-xl" />
            <div className="skeleton mt-2 h-4 w-2/3 max-w-lg" />
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <div className="skeleton h-28 rounded-2xl" />
              <div className="skeleton h-28 rounded-2xl" />
            </div>
          </section>
          <aside className="rounded-3xl border border-sky-soft bg-aqua-faint p-6">
            <div className="skeleton h-6 w-1/2" />
            <div className="skeleton mt-4 h-20 w-full rounded-2xl" />
            <p className="mt-5 text-sm font-bold text-muted" role="status" aria-live="polite">
              Getting your workspace ready...
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}

function RouteScopedAssistant() {
  const { pathname } = useLocation();
  if (!pathname.startsWith("/setup")) return null;
  return (
    <Suspense fallback={null}>
      <SetupFlowAssistant />
    </Suspense>
  );
}

function JourneyEntry({ mode }: { mode: JourneyMode }) {
  const navigate = useNavigate();
  const { beginJourney } = useAppState();

  useEffect(() => {
    beginJourney(mode);
    navigate("/setup", { replace: true });
  }, [beginJourney, mode, navigate]);

  return null;
}

function App() {
  return (
    <AuthProvider>
      <PersistenceProvider>
        <AppStateProvider>
          <TrackerProvider>
            <PersistenceBridge />
            <BrowserRouter>
              <a href="#main-content" className="skip-link">Skip to main content</a>
              <Suspense fallback={<RouteLoadingScreen />}>
                <Routes>
                  <Route path="/" element={<DemoBackgroundPaths />} />
                  <Route path="/create" element={<JourneyEntry mode="create" />} />
                  <Route path="/improve" element={<JourneyEntry mode="improve" />} />
                  <Route path="/setup" element={<SetupPage />} />
                  <Route path="/setup/costs" element={<FixedCostsPage />} />
                  <Route path="/setup/variable-costs" element={<VariableCostsPage />} />
                  <Route path="/setup/pricing" element={<PricingPage />} />
                  <Route path="/pricing" element={<PricingPage />} />
                  <Route path="/setup/pricing-lab" element={<PricingLabPage />} />
                  <Route path="/pricing-lab" element={<PricingLabPage />} />
                  <Route path="/setup/pricing-lab/strategies" element={<PricingStrategiesPage />} />
                  <Route path="/pricing-lab/strategies" element={<PricingStrategiesPage />} />
                  <Route path="/setup/pricing-lab/:strategy" element={<PricingStrategyPage />} />
                  <Route path="/pricing-lab/:strategy" element={<PricingStrategyPage />} />
                  <Route path="/results" element={<ResultsPage />} />
                  <Route path="/tracker" element={<TrackerAccessGate />} />
                  <Route path="/auth/callback" element={<AuthCallbackPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/privacy" element={<LegalPage />} />
                  <Route path="/terms" element={<LegalPage />} />
                  <Route path="/family-safety" element={<LegalPage />} />
                  <Route path="/products" element={<Navigate to="/tracker?tab=products" replace />} />
                  <Route path="/my-products" element={<Navigate to="/tracker?tab=products" replace />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
              <RouteScopedAssistant />
            </BrowserRouter>
          </TrackerProvider>
        </AppStateProvider>
      </PersistenceProvider>
    </AuthProvider>
  );
}

export default App;
