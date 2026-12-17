import { TrendingUp } from "lucide-react";
import rudeRemindersLogo from '@assets/reems_logo_trimmed.png';

import { tr } from "@/i18n";
/**
 * AnalyticsLocked — the free plan's Analytics tab.
 *
 * A blurred, fake-data preview of the real analytics with an upgrade
 * overlay on top. Purely presentational: the only thing it needs from
 * the page is what to do when "Unlock Analytics" is pressed.
 *
 * The real (premium) version lives in AnalyticsPanel.tsx.
 */

interface AnalyticsLockedProps {
  /** Called when the user presses "Unlock Analytics". */
  onUpgrade: () => void;
}

export function AnalyticsLocked({ onUpgrade }: AnalyticsLockedProps) {
  return (
    <div className="relative">
      {/* Blurred analytics preview */}
      <div className="blur-sm pointer-events-none select-none opacity-60 space-y-4">
        {/* Fake graph card */}
        <div className="border border-reem-gold rounded-xl p-4 bg-app-white">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="h-4 w-4 text-reem-gold" />
            <span className="text-sm font-semibold text-app-gray-900">{tr("analyticsLocked.completions")}</span>
          </div>
          <div className="flex rounded-xl border-2 border-reem-gold overflow-hidden mb-4">
            {["This Week", "This Year", "10 Weeks"].map((label, i) => (
              <div key={label} className={`flex-1 py-1 text-center text-caption-sm font-semibold ${i === 0 ? "bg-reem-gold text-app-white" : "bg-app-white text-reem-gold"} ${i !== 0 ? "border-l border-reem-gold" : ""}`}>
                {label}
              </div>
            ))}
          </div>
          {/* Fake chart bars */}
          <div className="h-[140px] flex items-end justify-around gap-1 px-2">
            {[3, -1, 4, -2, 5, 1, -1].map((v, i) => (
              <div key={i} className="flex-1 flex flex-col items-center justify-center gap-0.5">
                {v > 0 && <div className="w-full rounded-sm bg-reem-red" style={{ height: `${v * 14}px` }} />}
                <div className="w-full h-[2px] bg-app-gray-800" />
                {v < 0 && <div className="w-full rounded-sm bg-reem-text-faint" style={{ height: `${Math.abs(v) * 14}px` }} />}
              </div>
            ))}
          </div>
        </div>
        {/* Fake encouragement */}
        <div className="border border-reem-gold bg-reem-cream-light rounded-xl p-3 text-center">
          <p className="text-sm text-app-gray-700 font-medium">{tr("analyticsLocked.youReCrushingItKeep")}</p>
        </div>
        {/* Fake stats grid */}
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Completion Rate", "72%", "13 of 18 done"],
            ["Current Streak", "5", "days in a row"],
            ["Best Day", "Wed", "most completions"],
            ["Total Done", "18", "all time"],
            ["Active", "4", "upcoming reminders"],
            ["Avg Rudeness", "3.6", "out of 5.0"],
          ].map(([label, value, sub]) => (
            <div key={label} className="border border-reem-gold rounded-xl p-3 bg-app-white">
              <p className="text-caption-sm text-app-gray-500 mb-1">{label}</p>
              <p className="text-2xl font-bold text-app-gray-900">{value}</p>
              <p className="text-tiny text-app-gray-400">{sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Upgrade overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="bg-app-white border-2 border-reem-gold rounded-2xl shadow-xl px-6 py-6 text-center max-w-xs mx-auto">
          <img src={rudeRemindersLogo} alt={tr("analyticsLocked.reemsRudeReminders")} className="w-12 h-12 mx-auto object-contain mb-3" />
          <h3 className="font-bold text-app-gray-900 text-base mb-1">{tr("analyticsLocked.analyticsLocked")}</h3>
          <p className="text-sm text-app-gray-500 mb-4">{tr("analyticsLocked.reemsRudeRemindersIsThe")}</p>
          <button
            onClick={onUpgrade}
            className="w-full bg-reem-red hover:bg-reem-red-dark text-app-white font-semibold py-2.5 px-6 rounded-full text-sm transition-colors"
          >
            {tr("analyticsLocked.unlockAnalytics")}
          </button>
        </div>
      </div>
    </div>
  );
}

export default AnalyticsLocked;
