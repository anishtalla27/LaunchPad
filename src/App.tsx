import { useEffect } from "react";
import { BrowserRouter, Navigate, Routes, Route, useNavigate } from "react-router-dom";
import { DemoBackgroundPaths } from "@/components/ui/demo";
import SetupPage from "@/pages/SetupPage";
import FixedCostsPage from "@/pages/FixedCostsPage";
import VariableCostsPage from "@/pages/VariableCostsPage";
import PricingPage from "@/pages/PricingPage";
import PricingLabPage from "@/pages/PricingLabPage";
import PricingStrategiesPage from "@/pages/PricingStrategiesPage";
import PricingStrategyPage from "@/pages/PricingStrategyPage";
import ResultsPage from "@/pages/ResultsPage";
import NotFoundPage from "@/pages/NotFoundPage";
import TrackerAccessGate from "@/components/TrackerAccessGate";
import AuthCallbackPage from "@/pages/AuthCallbackPage";
import SettingsPage from "@/pages/SettingsPage";
import { AppStateProvider, useAppState } from "@/context/AppStateContext";
import { TrackerProvider } from "@/context/TrackerContext";
import type { JourneyMode } from "@/context/AppStateContext";
import { SetupFlowAssistant } from "@/components/ui/setup-flow-assistant";
import { AuthProvider } from "@/context/AuthContext";
import { PersistenceProvider } from "@/context/PersistenceContext";
import { PersistenceBridge } from "@/components/PersistenceBridge";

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
                <Route path="/products" element={<Navigate to="/tracker?tab=products" replace />} />
                <Route path="/my-products" element={<Navigate to="/tracker?tab=products" replace />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
              <SetupFlowAssistant />
            </BrowserRouter>
          </TrackerProvider>
        </AppStateProvider>
      </PersistenceProvider>
    </AuthProvider>
  );
}

export default App;
