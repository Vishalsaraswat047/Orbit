import { useState } from "react";
import { Menu, X, Satellite, BarChart3, FlaskConical, GitCompare, Upload } from "lucide-react";
import type { TabName } from "../types";

const TABS: { id: TabName; label: string; icon: any }[] = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  { id: "explorer", label: "Error Explorer", icon: Satellite },
  { id: "forecast-lab", label: "Forecast Lab", icon: FlaskConical },
  { id: "prediction-vs-actual", label: "Prediction vs Actual", icon: GitCompare },
  { id: "ingestion", label: "Data Ingestion", icon: Upload },
];

export default function Navbar({ activeTab, onTabChange }: { activeTab: TabName; onTabChange: (t: TabName) => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 bg-space-950/95 backdrop-blur-sm border-b border-space-800">
      <div className="max-w-full mx-auto px-4">
        <div className="flex h-14 items-center justify-between">
          <div className="flex items-center gap-3">
            <Satellite className="h-5 w-5 text-sky-400" />
            <span className="font-mono text-lg font-semibold text-space-50">GNSS-PREDICT</span>
            <span className="hidden sm:inline px-2 py-0.5 text-xs font-medium bg-sky-900/30 text-sky-300 rounded border border-sky-800">
              PS-117
            </span>
          </div>

          <div className={`flex items-center gap-1 ${mobileOpen ? "sm:hidden" : ""} sm:flex`}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { onTabChange(tab.id); setMobileOpen(false); }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                  ${activeTab === tab.id
                    ? "bg-sky-900/40 text-sky-200"
                    : "text-space-400 hover:text-space-100 hover:bg-space-800/50"
                  }`}
              >
                <tab.icon className="h-4 w-4" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            className="sm:hidden p-2 rounded-lg text-space-400 hover:text-space-100 hover:bg-space-800/50"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="sm:hidden py-2 border-t border-space-800 flex flex-col gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => { onTabChange(tab.id); setMobileOpen(false); }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
                  ${activeTab === tab.id
                    ? "bg-sky-900/40 text-sky-200"
                    : "text-space-400 hover:text-space-100 hover:bg-space-800/50"
                  }`}
              >
                <tab.icon className="h-5 w-5" />
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}