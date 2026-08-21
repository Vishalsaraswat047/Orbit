import { useState } from "react";
import Navbar from "./components/Navbar";
import DashboardView from "./components/DashboardView";
import SatelliteExplorerView from "./components/SatelliteExplorerView";
import ForecastLabView from "./components/ForecastLabView";
import PredictionVsActualView from "./components/PredictionVsActualView";
import DataIngestionView from "./components/DataIngestionView";

type TabName = "dashboard" | "explorer" | "forecast-lab" | "prediction-vs-actual" | "ingestion";

const TAB_COMPONENTS: Record<TabName, React.FC> = {
  dashboard: DashboardView,
  explorer: SatelliteExplorerView,
  "forecast-lab": ForecastLabView,
  "prediction-vs-actual": PredictionVsActualView,
  ingestion: DataIngestionView,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabName>("dashboard");

  return (
    <div className="min-h-screen bg-space-950 text-space-50 flex flex-col">
      <Navbar activeTab={activeTab} onTabChange={setActiveTab} />
      <main className="flex-1">
        {(() => {
          const Component = TAB_COMPONENTS[activeTab];
          return <Component />;
        })()}
      </main>
      <footer className="border-t border-space-800 py-3 px-6 text-xs text-space-500 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>GNSS-PREDICT v1.0.0 — PS-117: AI/ML Satellite Clock & Ephemeris Error Forecasting</span>
        <span className="font-mono">Reference/prototype dataset — Not operational ISRO data</span>
      </footer>
    </div>
  );
}