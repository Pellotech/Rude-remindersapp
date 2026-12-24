// Create Reminder form: the Voice / Photo / Quotes buttons and their panels.
import { useRef, useState } from "react";
import { useLocation } from "wouter";
import type { UseFormReturn } from "react-hook-form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Volume2, Camera, Quote, Lock } from "lucide-react";
import { isFeatureDisabled } from "@/config/featureFlags";
import { palette } from "@/lib/theme";
import { getFullApiUrl } from "@/lib/queryClient";
import { MobileCamera } from "../MobileCamera";
import { motivationCategories, type ReminderFormData } from "./schema";
import type { useReminderAttachments } from "./useReminderAttachments";

import { tr } from "@/i18n";
export function FeatureTabs({
  form, voiceCharacters, setSelectedVoice, hasProAccess, isFreePlan, isMobileWithCamera,
  gateAttachments, gateQuotes, attachments, selectedCategory, onCategorySelect,
  onVoiceTap, onPhotoTap, onQuotesTap, freeQuoteLeft,
}: {
  form: UseFormReturn<ReminderFormData>;
  voiceCharacters: any[];
  setSelectedVoice: (id: string) => void;
  hasProAccess: boolean;
  isFreePlan: boolean;
  isMobileWithCamera: boolean;
  gateAttachments: (action: () => void) => void;
  gateQuotes: (action: () => void) => void;
  attachments: ReturnType<typeof useReminderAttachments>;
  selectedCategory: string;
  onCategorySelect: (categoryId: string) => void;
  onVoiceTap?: () => void;
  onPhotoTap?: () => void;
  onQuotesTap?: () => void;
  /** a free user's one free quote is still unused (Quotes opens for them, once) */
  freeQuoteLeft?: boolean;
}) {
  const quotesOpen = hasProAccess || !!freeQuoteLeft;
  const [, setLocation] = useLocation();
  const { selectedAttachments, setSelectedAttachments, fileInputRef, handleFileSelect, handlePhotoAttachment, removeAttachment } = attachments;

  // Which panel is open, and the short "Go Premium" bubble on locked tabs
  const [activeFeatureTab, setActiveFeatureTab] = useState<'voice' | 'photo' | 'quotes' | null>(null);
  const [lockedTooltip, setLockedTooltip] = useState<'photo' | 'quotes' | null>(null);
  const lockedTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showLockedTooltip = (which: 'photo' | 'quotes') => {
    if (lockedTooltipTimerRef.current) clearTimeout(lockedTooltipTimerRef.current);
    setLockedTooltip(which);
    lockedTooltipTimerRef.current = setTimeout(() => setLockedTooltip(null), 2000);
  };

  return (
    <>
      {/* Tab bar */}
      <div className="relative">
        {lockedTooltip && (
          <div style={{
            position: 'absolute',
            bottom: '105%',
            left: lockedTooltip === 'photo' ? '50%' : '83%',
            transform: 'translateX(-50%)',
            backgroundColor: palette.charcoal,
            color: 'white',
            fontSize: '12px',
            borderRadius: '8px',
            padding: '6px 12px',
            whiteSpace: 'nowrap',
            zIndex: 50,
            pointerEvents: 'none',
          }}>
            {tr("features.goPremium")}
          </div>
        )}
      <div className="flex rounded-xl overflow-hidden border app-feature-tabs">
        <button
          type="button"
          onClick={() => {
              const opening = activeFeatureTab !== 'voice';
              setActiveFeatureTab(opening ? 'voice' : null);
              if (opening) onVoiceTap?.();
            }}
          className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-sm font-bold transition-all focus:outline-none ${
            activeFeatureTab === 'voice' ? 'app-feature-tab-on' : 'app-feature-tab'
          }`}
        >
          <Volume2 className="h-5 w-5" />
          {tr("features.voice")}
          <span className={`h-1 w-5 rounded-full mt-0.5 transition-all duration-200 ${activeFeatureTab === 'voice' ? 'app-feature-tab-bar' : 'bg-transparent'}`} />
        </button>

        {!isFeatureDisabled('MEDIA_ATTACHMENTS') && (
          <button
            type="button"
            onClick={() => {
              if (!hasProAccess) { showLockedTooltip('photo'); return; }
              if (activeFeatureTab === 'photo') { setActiveFeatureTab(null); }
              else { gateAttachments(() => { setActiveFeatureTab('photo'); onPhotoTap?.(); }); }
            }}
            className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-sm font-bold border-l border-r app-feature-tab-split transition-all relative focus:outline-none ${
              activeFeatureTab === 'photo' ? 'app-feature-tab-on' : 'app-feature-tab'
            }`}
          >
            <Camera className="h-5 w-5" />
            {tr("features.photo")}{selectedAttachments.length > 0 ? ` (${selectedAttachments.length})` : ''}
            {!hasProAccess && <Lock className="h-2.5 w-2.5 absolute top-1 right-1 text-app-feature-tab-text/50" />}
            <span className={`h-1 w-5 rounded-full mt-0.5 transition-all duration-200 ${activeFeatureTab === 'photo' ? 'app-feature-tab-bar' : 'bg-transparent'}`} />
          </button>
        )}

        {!isFeatureDisabled('MOTIVATIONAL_QUOTES') && (
          <button
            type="button"
            onClick={() => {
              if (!quotesOpen) { showLockedTooltip('quotes'); return; }
              if (activeFeatureTab === 'quotes') { setActiveFeatureTab(null); }
              else { gateQuotes(() => { setActiveFeatureTab('quotes'); onQuotesTap?.(); }); }
            }}
            className={`flex-1 py-2.5 flex flex-col items-center gap-0.5 text-sm font-bold transition-all relative focus:outline-none ${
              activeFeatureTab === 'quotes' ? 'app-feature-tab-on' : 'app-feature-tab'
            }`}
          >
            <Quote className="h-5 w-5" />
            {tr("features.quotes")}
            {!quotesOpen && <Lock className="h-2.5 w-2.5 absolute top-1 right-1 text-app-feature-tab-text/50" />}
            <span className={`h-1 w-5 rounded-full mt-0.5 transition-all duration-200 ${activeFeatureTab === 'quotes' ? 'app-feature-tab-bar' : 'bg-transparent'}`} />
          </button>
        )}
      </div>
      </div>{/* end relative tooltip wrapper */}

      {/* Content panel — only shown when a tab is active */}
      {activeFeatureTab && (
        <div className="mt-2 border rounded-xl px-3 pt-3 pb-4 space-y-3 app-panel">

          {/* Voice panel */}
          {activeFeatureTab === 'voice' && (
            <div className="space-y-3">
              <p className="text-note font-semibold text-reem-charcoal uppercase tracking-wide">{tr("features.voiceCharacter")}</p>
              <Select
                value={form.watch("voiceCharacter")}
                onValueChange={(value) => {
                  const character = voiceCharacters.find((v: any) => v.id === value);
                  if (character?.premium && !hasProAccess) {
                    setLocation('/subscribe');
                  } else {
                    form.setValue("voiceCharacter", value);
                    setSelectedVoice(value);
                  }
                }}
              >
                <SelectTrigger className="w-full text-body-sm h-10 rounded-lg app-field">
                  <SelectValue placeholder={tr("features.selectVoice")}>
                    {voiceCharacters.find((v: any) => v.id === form.watch("voiceCharacter"))?.name || tr("features.selectVoice")}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {voiceCharacters.map((character: any) => {
                    const isLocked = character.premium && !hasProAccess;
                    const isSelected = form.watch("voiceCharacter") === character.id;
                    return (
                      <SelectItem key={character.id} value={character.id}>
                        <span className="flex items-center gap-2 text-body-sm text-reem-charcoal">
                          <span className="w-4 text-center text-xs">{isLocked ? '🔒' : ''}</span>
                          <span>{character.name}</span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Photo panel */}
          {activeFeatureTab === 'photo' && (
            <div className="space-y-3">
              <p className="text-note font-semibold text-reem-charcoal uppercase tracking-wide">
                {tr("features.addPhotos", { count: selectedAttachments.length, max: isFreePlan ? 1 : 5 })}
              </p>
              {isMobileWithCamera ? (
                <MobileCamera
                  onPhotoCaptured={(photoUrl) => {
                    const maxAttachments = isFreePlan ? 1 : 5;
                    setSelectedAttachments(prev => [...prev, photoUrl].slice(0, maxAttachments));
                  }}
                  maxFiles={isFreePlan ? 1 : 5}
                  currentCount={selectedAttachments.length}
                  onGatedAction={(action) => { gateAttachments(action); }}
                />
              ) : (
                <>
                  <input type="file" ref={fileInputRef} accept="image/*" multiple onChange={handleFileSelect} className="hidden" />
                  <button
                    type="button"
                    onClick={handlePhotoAttachment}
                    disabled={isFreePlan && selectedAttachments.length >= 1}
                    className="w-full h-16 rounded-xl border-2 border-dashed app-upload flex items-center justify-center gap-2 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    <Camera className="h-4 w-4" />
                    {tr("features.tapToAddPhoto")}
                  </button>
                </>
              )}
              <div className="grid grid-cols-5 gap-1.5">
                {selectedAttachments.map((attachment, index) => (
                  <div key={index} className="relative aspect-square">
                    <img src={getFullApiUrl(attachment)} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover rounded-lg" />
                    <button type="button" onClick={() => removeAttachment(index)} className="absolute -top-1.5 -right-1.5 bg-app-red-500 text-app-white rounded-full w-5 h-5 flex items-center justify-center text-xs hover:bg-app-red-600">×</button>
                  </div>
                ))}
                {Array.from({ length: (isFreePlan ? 1 : 5) - selectedAttachments.length }).map((_, i) => (
                  <div key={`empty-${i}`} className="aspect-square rounded-lg border border-dashed border-reem-gold/40 bg-reem-cream-deep/50" />
                ))}
              </div>
            </div>
          )}

          {/* Quotes panel (Dec 24): six small style cards in two rows, not a dropdown. Tap again to remove the quote. */}
          {activeFeatureTab === 'quotes' && (
            <div className="space-y-2">
              <p className="text-note font-semibold text-reem-charcoal uppercase tracking-wide">{tr("quotes.pickStyle")}</p>
              <div className="rr-qstyles" role="radiogroup" aria-label={String(tr("quotes.pickStyle"))}>
                {[...motivationCategories.map((c) => ({ id: c.id, emoji: c.emoji })), { id: "surprise", emoji: "🎲" }].map((c) => (
                  <button key={c.id} type="button" role="radio" aria-checked={selectedCategory === c.id}
                    className={`rr-qstyle${selectedCategory === c.id ? " rr-qstyle-on" : ""}`}
                    onClick={() => onCategorySelect(selectedCategory === c.id ? "" : c.id)}>
                    <span aria-hidden="true">{c.emoji}</span>
                    <b>{tr(`quotes.${c.id}`)}</b>
                  </button>
                ))}
              </div>
              <p className="text-caption text-reem-charcoal">{!hasProAccess ? tr("quotes.freeTry") : tr("quotes.realNote")}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
