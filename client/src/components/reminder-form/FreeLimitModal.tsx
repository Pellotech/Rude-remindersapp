// Create Reminder form: the "Free Limit Reached" pop-up.
import rudeRemindersLogo from '@assets/reems_logo_trimmed.png';

import { tr } from "@/i18n";
export function FreeLimitModal({ onClose, onUpgrade }: { onClose: () => void; onUpgrade: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-app-black/50" onClick={onClose}>
      <div className="bg-app-white rounded-[20px] p-6 mx-4 max-w-sm w-full shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="text-center space-y-4">
          <img src={rudeRemindersLogo} alt={tr("freeLimit.reemsRudeReminders")} className="w-16 h-16 mx-auto object-contain" />
          <h2 className="text-xl font-bold text-reem-ink">{tr("freeLimit.freeLimitReached")}</h2>
          <p className="text-reem-text-muted text-sm">{tr("freeLimit.youVeUsedAllYour")}</p>
          <div className="space-y-2 pt-2">
            <button
              onClick={onUpgrade}
              className="w-full bg-reem-red hover:bg-reem-red-dark text-app-white font-semibold rounded-[14px] h-[48px] flex items-center justify-center gap-2 transition-colors"
            >
              {tr("freeLimit.upgradeToPremium")}
            </button>
            <button
              onClick={onClose}
              className="w-full text-reem-text-muted h-[44px] text-sm"
            >
              {tr("freeLimit.maybeLater")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
