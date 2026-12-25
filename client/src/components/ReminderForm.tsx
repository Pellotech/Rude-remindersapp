import { flushSync } from "react-dom";
import { useState, useEffect, useRef, isValidElement, cloneElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { toZoned, zonedNow, formValueToInstant } from "@/lib/timeZone";
import { ReemCarryAnimation } from "@/components/ReemCarryAnimation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { getFullApiUrl } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RudenessSlider } from "./RudenessSlider";
import { RudenessCanvas } from "./RudenessCanvas";
import { useModeCanvas, lookFor } from "@/lib/modeCanvas";
import { Card, CardContent } from "@/components/ui/card";
import { BookDatePicker } from "./BookDatePicker";
import { format } from "date-fns";
import { formatDate } from "@/i18n/dates";
import { getPlatformInfo, supportsCamera } from "@/utils/platformDetection";
import { useAuth } from "@/hooks/useAuth";
import { usePaywallGate } from "@/components/PaywallGate";
import RoseSpinner from "@/components/RoseSpinner";
// The pieces of this screen live in ./reminder-form/
import { formSchema, QUICK_TIMES, getFreeReminderCount, MESSAGE_MAX, type ReminderFormData as FormData } from "./reminder-form/schema";
import { reminderExtras, fetchMotivationalQuote } from "./reminder-form/payload";
import { useReminderAttachments } from "./reminder-form/useReminderAttachments";
import { useCreateReminder } from "./reminder-form/useCreateReminder";
import { ScheduleSummary } from "./reminder-form/ScheduleSummary";
import { FeatureTabs } from "./reminder-form/FeatureTabs";
import { FreeLimitModal } from "./reminder-form/FreeLimitModal";
import { QuickReminder } from "./reminder-form/QuickReminder";
import { RolodexDeck } from "./RolodexDeck";
import type { BookSelection } from "./BookDatePicker";
import { TimeRuler } from "./layouts/TimeRuler";
import { PopupStylePicker } from "./layouts/PopupStylePicker";
import { setPopupStyle, type PopupStyle } from "@/lib/popupStyle";
import { isAdminEmail } from "@/lib/admin";
import { looksLikeGibberish } from "@/lib/gibberish";
import { trList } from "@/i18n";
import { MiniBoard, type MiniPiece, type PieceId } from "./layouts/MiniBoard";
import { FitBox } from "./layouts/FitBox";
import type { HomeLayout } from "./layouts/layoutPrefs";
import type { RudyEventType } from "./RudyWidget";
import { RUDENESS_COLORS, RUDE_RELOCK_EVENT } from "./RudenessSlider";
import { getTextSize, TEXT_SIZE_EVENT, type TextSize } from "@/lib/textSize";
import bookClosedImg from "@assets/book-closed.png";
import bookCoverLogo from "@assets/rr-icon-blonde.png";

import { tr } from "@/i18n";
// ─────────────────────────────────────────────────────────────────────────────
// The Create Reminder card on Home. This file puts the pieces together:
//   message box → book date picker → (rudeness slider) → summary bar →
//   Voice / Photo / Quotes → Create Reminder button → Quick Reminder.
// Saving, photos, quotes and each section are in ./reminder-form/.
// ─────────────────────────────────────────────────────────────────────────────

interface ReminderFormProps {
  isFreePlan?: boolean;
  currentReminderCount?: number;
  maxReminders?: number;
  onReminderCreated?: () => void;
  onTitleChange?: (title: string) => void;
  onDateSelected?: (type: 'date_today' | 'date_tomorrow' | 'date_future') => void;
  onVoiceTap?: () => void;
  onPhotoTap?: () => void;
  onQuotesTap?: () => void;
  onRudenessChange?: (level: number) => void;
  onMultiDayToggle?: (on: boolean) => void;
  /** When provided, the page owns the rudeness level: the in-form slider is hidden and the form follows this value. */
  externalRudenessLevel?: number;
  /** The page's rudeness slider, shown as the first widget of the rolodex. */
  rudenessSlot?: React.ReactNode;
  /** Space kept free at the bottom of the screen for the ad banner / nav bar. */
  bottomInset?: number;
  /** Which home layout to draw: the widget deck (main), the puzzle board (mini) or the short column (quick). */
  layout?: HomeLayout;
  /** Reem reacts to layout actions (Clear all). */
  onRudyEvent?: (e: RudyEventType) => void;
  /** Mini layout: put the page's mode back when "Back" closes the Mode window. */
  onRudenessRestore?: (level: number) => void;
}


export default function ReminderForm({
  isFreePlan = false,
  currentReminderCount = 0,
  maxReminders = 5,
  onReminderCreated,
  onTitleChange,
  onDateSelected,
  onVoiceTap,
  onPhotoTap,
  onQuotesTap,
  onRudenessChange,
  onMultiDayToggle,
  externalRudenessLevel,
  rudenessSlot,
  bottomInset,
  layout = "main",
  onRudenessRestore,
  onRudyEvent,
}: ReminderFormProps = {}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  const hasProAccess = !isFreePlan && user?.subscriptionPlan === 'premium';
  const { gate: gateAttachments, modal: attachmentsModal } = usePaywallGate('MEDIA_ATTACHMENTS', 'Media Attachments', hasProAccess, 'Attach a photo to your reminder — your gym bag, meal prep, a sticky note, anything that makes it real. A picture really is worth a thousand words of nudging. Upgrade to unlock photo attachments.');
  // Free users get one quote on the house to try Quotes; after a reminder goes out with it, Quotes locks again
  const FREE_QUOTE_KEY = "rr_free_quote_used";
  const [freeQuoteLeft, setFreeQuoteLeft] = useState(() => { try { return localStorage.getItem(FREE_QUOTE_KEY) !== "1"; } catch { return false; } });
  const spendFreeQuote = () => { if (hasProAccess) return; try { localStorage.setItem(FREE_QUOTE_KEY, "1"); } catch {} setFreeQuoteLeft(false); };
  const { gate: gateQuotes, modal: quotesModal } = usePaywallGate('MOTIVATIONAL_QUOTES', 'Motivational Quotes', hasProAccess || freeQuoteLeft, 'Add a hand-picked motivational quote from history\'s greatest minds to each reminder. The right words at the right time can light a fire under you. Upgrade to unlock motivational quotes.');

  // Get user settings for simplified interface
  const { data: userSettings } = useQuery({
    queryKey: ["/api/auth/user"],
    enabled: !!user,
  });

  // Get user notification preferences from settings
  const { data: userNotificationSettings } = useQuery({
    queryKey: ["/api/auth/user"],
    enabled: !!user,
  });

  const isSimplifiedInterface = (userSettings as any)?.simplifiedInterface || false;

  // Fetch voice characters from backend
  const { data: voiceCharacters = [], isLoading: voicesLoading } = useQuery({
    queryKey: ["/api/voices"],
    queryFn: async () => {
      const response = await fetch(getFullApiUrl("/api/voices"), { credentials: "include" });
      if (!response.ok) throw new Error("Failed to fetch voices");
      return response.json();
    }
  });

  // Voice character state - use user's default or random selection
  const [selectedVoice, setSelectedVoice] = useState(() => {
    // First try to use user's saved preference
    if ((userNotificationSettings as any)?.defaultVoiceCharacter) {
      return (userNotificationSettings as any).defaultVoiceCharacter;
    }
    // Fallback to random selection if no preference saved
    const randomIndex = Math.floor(Math.random() * voiceCharacters.length);
    return voiceCharacters[randomIndex]?.id || "default";
  });
  const [selectedCategory, setSelectedCategory] = useState("");
  const [todayIsSelected, setTodayIsSelected] = useState(false);
  const [scheduleValid, setScheduleValid] = useState(false);
  const [showLimitModal, setShowLimitModal] = useState(false);

  // ── layouts ──
  // The book's picks, so it can be put back after a remount (layout switch, Mini "Back")
  const bookSelRef = useRef<BookSelection | null>(null);
  const [bookKey, setBookKey] = useState(0);
  const [rulerKey, setRulerKey] = useState(0);
  const rulerDayRef = useRef<string | null>(null);
  // Newspaper pop-up: dev accounts only for now (not in 1.3.0)
  const isDevAccount = isAdminEmail((user as any)?.email);
  const [popupStyle, setPopupStyleState] = useState<PopupStyle>("popup");
  // the style choice slides out once you start writing, and tucks away again after a pick
  const [styleTucked, setStyleTucked] = useState(false);
  const popupStyleRef = useRef<PopupStyle>("popup");
  popupStyleRef.current = popupStyle;
  const [openPiece, setOpenPiece] = useState<PieceId | null>(null);
  const pieceSnap = useRef<any>(null);
  const extLevelRef = useRef(externalRudenessLevel);
  extLevelRef.current = externalRudenessLevel;
  const [textSize, setTextSizeState] = useState<TextSize>(() => getTextSize());
  useEffect(() => {
    const h = (e: Event) => setTextSizeState((e as CustomEvent).detail);
    window.addEventListener(TEXT_SIZE_EVENT, h);
    return () => window.removeEventListener(TEXT_SIZE_EVENT, h);
  }, []);

  // Detect if we're on mobile platform
  const platformInfo = getPlatformInfo();
  const isMobileWithCamera = platformInfo.isNative && supportsCamera();

  // Photos attached to this reminder
  const attachments = useReminderAttachments({ isFreePlan, hasProAccess, gateAttachments });
  const { selectedAttachments, setSelectedAttachments } = attachments;

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      originalMessage: "",
      context: "",
      scheduledFor: "",
      rudenessLevel: parseInt(localStorage.getItem('default_rudeness_level') || '2'),
      voiceCharacter: "default", // Will be updated when user data loads
      attachments: [],
      motivationalQuote: "",
      selectedDays: [],
      isMultiDay: false,
    },
  });

  // When the page owns the slider, keep the form's rudeness in sync with it
  useEffect(() => {
    if (externalRudenessLevel != null) {
      form.setValue("rudenessLevel", externalRudenessLevel);
    }
  }, [externalRudenessLevel, form]);

  // Update form defaults when user settings change
  useEffect(() => {
    if (userNotificationSettings) {
      const userData = userNotificationSettings as any;
      const defaultRudeness = userData?.defaultRudenessLevel || parseInt(localStorage.getItem('default_rudeness_level') || '2');
      const defaultVoice = userData?.defaultVoiceCharacter || "default";

      // Update form values with user's saved preferences
      // (skip rudeness when the page owns the slider — the page handles settings sync)
      if (externalRudenessLevel == null) {
        form.setValue("rudenessLevel", defaultRudeness);
      }
      form.setValue("voiceCharacter", defaultVoice);
      setSelectedVoice(defaultVoice);
    }
  }, [userNotificationSettings, form]);

  // Live-sync form rudeness when default changes from settings page
  useEffect(() => {
    if (externalRudenessLevel != null) return; // page owns the slider
    const handler = (e: Event) => {
      form.setValue("rudenessLevel", (e as CustomEvent).detail);
    };
    window.addEventListener('default_rudeness_changed', handler);
    return () => window.removeEventListener('default_rudeness_changed', handler);
  }, [form, externalRudenessLevel]);

  // Live-sync voice character when default changes from settings page
  useEffect(() => {
    const handler = (e: Event) => {
      const newVoice = (e as CustomEvent).detail;
      form.setValue("voiceCharacter", newVoice);
      setSelectedVoice(newVoice);
    };
    window.addEventListener('default_voice_changed', handler);
    return () => window.removeEventListener('default_voice_changed', handler);
  }, [form]);

  const rudenessLevel = form.watch("rudenessLevel");
  const voiceCharacter = form.watch("voiceCharacter");

  // Update selectedVoice when form voiceCharacter changes
  useEffect(() => {
    setSelectedVoice(voiceCharacter);
  }, [voiceCharacter]);

  const originalMessage = form.watch("originalMessage");
  const scheduledForValue = form.watch("scheduledFor");

  // Dev style picker: cleared box (after saving or by hand) = it may slide out again next time
  useEffect(() => { if (!originalMessage?.trim()) setStyleTucked(false); }, [originalMessage]);

  // Notify parent of title changes for Rudy widget reactions
  useEffect(() => {
    onTitleChange?.(originalMessage ?? "");
  }, [originalMessage, onTitleChange]);


  // Reem carries the Create Reminder button away after each new reminder
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const [carryRect, setCarryRect] = useState<DOMRect | null>(null);

  const createReminderMutation = useCreateReminder({
    isFreePlan,
    getAttachments: () => selectedAttachments,
    onReminderCreated,
    startCarry: () => {
    const btn = createButtonRef.current;
    if (btn) {
      const r = btn.getBoundingClientRect();
      const onScreen = r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight;
      if (onScreen) {
        setCarryRect(r);
      } else if (r.width > 0) {
        // e.g. scrolled down in Quick Reminder — bring the button into view, then play
        btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          if (createButtonRef.current) setCarryRect(createButtonRef.current.getBoundingClientRect());
        }, 500);
      }
    }
    },
    onResult: (result) => {
      if (!isDevAccount || popupStyleRef.current !== "newspaper") return;
      const list = Array.isArray(result?.reminders) ? result.reminders : [result];
      setPopupStyle(list.map((r: any) => r?.id).filter((x: any) => x != null), "newspaper");
    },
    onSaved: () => {
    form.reset({
      originalMessage: "",
      context: "",
      scheduledFor: "",
      // the mode stays as chosen (it is shared by every layout)
      rudenessLevel: extLevelRef.current ?? ((userNotificationSettings as any)?.defaultRudenessLevel || 3),
      voiceCharacter: (userNotificationSettings as any)?.defaultVoiceCharacter || "default",
      attachments: [],
      motivationalQuote: "",
      selectedDays: [],
      isMultiDay: false,
    });

    // Reset all custom state variables but preserve user defaults
    const defaultVoice = (userNotificationSettings as any)?.defaultVoiceCharacter || "default";
    setSelectedVoice(defaultVoice);
    setSelectedAttachments([]);
    setSelectedCategory("");
    setScheduleValid(false);
    // clean slate: the book closes, the ruler goes back to "next 15 minutes", any Mini window closes
    bookSelRef.current = null;
    setBookKey((k) => k + 1);
    setRulerKey((k) => k + 1);
    rulerDayRef.current = null;
    setOpenPiece(null);
    // Rude Mode asks for the hold again for the next reminder
    window.dispatchEvent(new CustomEvent(RUDE_RELOCK_EVENT));
    },
  });

  // Handle category selection - gated behind premium
  const handleCategorySelection = (categoryId: string) => {
    console.log('[FeatureGate] handleCategorySelection tapped, hasProAccess:', hasProAccess);
    gateQuotes(() => {
      console.log('[FeatureGate] Quote gate PASSED, selecting category:', categoryId);
      setSelectedCategory(categoryId);
    });
  };

  // Keyboard mash / pocket-dial: Reem asks what on earth that was, once. Tapping again with the
  // same words makes it anyway (names, brands and short-hand can look odd but be real).
  const gibberishWarned = useRef<string | null>(null);
  const passesGibberishCheck = (msg: string): boolean => {
    const m = (msg || "").trim();
    if (!looksLikeGibberish(m) || gibberishWarned.current === m) return true;
    gibberishWarned.current = m;
    const lines = trList("reem.gibberish");
    const line = lines.length ? lines[Math.floor(Math.random() * lines.length)] : "What are you even talking about?";
    window.dispatchEvent(new CustomEvent("rr-reem-say", { detail: { text: line, pose: "standingArmsCrossedSideways" } }));
    toast({ title: line, description: String(tr("reem.gibberishHint")) });
    return false;
  };

  const onSubmit = async (data: FormData) => {
    if (!passesGibberishCheck(data.originalMessage)) return;
    if (isFreePlan && getFreeReminderCount() >= 30) {
      setShowLimitModal(true);
      return;
    }

    const isMultiDay = form.getValues("isMultiDay");
    const scheduledForRaw = form.getValues("scheduledFor");
    const scheduledDateTime = scheduledForRaw
      ? formValueToInstant(scheduledForRaw).toISOString()
      : undefined;

    // Generate quote if category is selected
    let finalMotivationalQuote = "";
    if (selectedCategory) {
      try {
        // Generate quote based on selected category
        const generatedQuote = await fetchMotivationalQuote(selectedCategory, userSettings);
        finalMotivationalQuote = generatedQuote || "";
        if (finalMotivationalQuote && !hasProAccess) { spendFreeQuote(); setSelectedCategory(""); }
      } catch (error) {
        console.error("Failed to generate quote on submission:", error);
      }
    }

    // Include all the new features in the submission along with user notification preferences
    const submissionData = {
      ...data,
      scheduledFor: scheduledDateTime,
      voiceCharacter: selectedVoice,
      attachments: selectedAttachments,
      motivationalQuote: finalMotivationalQuote,
      selectedDays: form.getValues("selectedDays") || [],
      isMultiDay: form.getValues("isMultiDay") || false,
      // Apply user's notification preferences from settings (+ time zone)
      ...reminderExtras(userNotificationSettings),
    };

    console.log('Submitting reminder data:', submissionData);
    createReminderMutation.mutate(submissionData);
  };

  // Quick Reminder: make a reminder for N seconds/minutes from now, no date needed
  const handleQuickReminder = async ({ seconds, minutes, shortLabel }: (typeof QUICK_TIMES)[number]) => {
    const currentMessage = form.watch("originalMessage");
    if (!currentMessage || currentMessage.trim() === "") {
      toast({
        title: tr("form.messageRequired"),
        description: tr("form.pleaseEnterWhatYouNeed"),
        variant: "destructive",
      });
      return;
    }
    if (!passesGibberishCheck(currentMessage)) return;

    const newTime = new Date();
    if (seconds) {
      newTime.setSeconds(newTime.getSeconds() + seconds);
    } else if (minutes) {
      newTime.setMinutes(newTime.getMinutes() + minutes);
    }
    const formattedDateTime = newTime.toISOString();
    form.setValue("scheduledFor", formattedDateTime);

    const quickReminderData = {
      originalMessage: currentMessage,
      context: form.watch("context") || "",
      scheduledFor: formattedDateTime,
      rudenessLevel: form.watch("rudenessLevel"),
      voiceCharacter: selectedVoice,
      attachments: selectedAttachments,
      motivationalQuote: selectedCategory ? (await fetchMotivationalQuote(selectedCategory, userSettings)) || undefined : undefined,
      selectedDays: [],
      isMultiDay: false,
      ...reminderExtras(userNotificationSettings),
    };

    createReminderMutation.mutate(quickReminderData);

    toast({
      title: tr("form.quickReminderCreated"),
      description: tr("form.quickReminderSetFor", { time: formatDate(newTime, "h:mm a"), when: tr(`quick.t.${shortLabel}`) }),
    });
  };

  const widgetClass =
    "border-2 rounded-[28px] p-[18px] shadow-[var(--rr-card-shadow)] app-widget";

  // Switching layout keeps the words, mode and extras but clears the time (each layout picks it its own way)
  const firstLayout = useRef(true);
  useEffect(() => {
    if (firstLayout.current) { firstLayout.current = false; return; }
    form.setValue("scheduledFor", "");
    form.setValue("isMultiDay", false);
    form.setValue("selectedDays", []);
    setScheduleValid(false);
    bookSelRef.current = null;
    setBookKey((k) => k + 1);
    setRulerKey((k) => k + 1);
    setOpenPiece(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  // The Create screen is a rolodex of floating widgets (see RolodexDeck):
  //   1 rudeness slider · 2 the main piece (message + book + hours) · 3 Voice/Photo/Quotes · 4 Create + Quick Reminder
  const widgetNames = [
    ...(rudenessSlot ? [tr("rudeness.title")] : []),
    tr("form.whatDoYouNeedTo"),
    ...(!isSimplifiedInterface ? [tr("form.createReminder")] : []),
    tr("form.createReminder"),
  ];

  // Faint, smaller copy of the rudeness picture — fills the empty space under the short widgets (3 and 4)
  const filler = (
    <div aria-hidden="true" className="rolodex-top-slot" style={{ height: "clamp(90px, 14vh, 140px)", opacity: 0.3, pointerEvents: "none", borderRadius: 36, overflow: "hidden", WebkitMaskImage: "radial-gradient(ellipse 70% 72% at 50% 50%, #000 62%, transparent 100%)", maskImage: "radial-gradient(ellipse 70% 72% at 50% 50%, #000 62%, transparent 100%)" }}>
      <RudenessCanvas level={externalRudenessLevel ?? 3} />
    </div>
  );

  // ── pieces shared by the layouts (each layout shows every piece at most once) ──
  const messageField = renderMessageField(false);
  function renderMessageField(hideLabel: boolean) { return (
    <FormField
      control={form.control}
      name="originalMessage"
      render={({ field }) => (
        <FormItem data-tour="title">
          <FormLabel className={hideLabel ? "sr-only" : "app-widget-label"}>{tr("form.whatDoYouNeedTo")}</FormLabel>
          <FormControl>
            <div className="relative">
              <Input
                placeholder={tr("form.writeYourReminderHere")}
                className="border-2 focus-visible:ring-0 rounded-[14px] h-[61px] py-3 app-input rr-lined"
                maxLength={MESSAGE_MAX}
                {...field}
              />
              {/* about two sentences max: a small counter shows up only near the limit (no layout change) */}
              {(field.value?.length ?? 0) >= MESSAGE_MAX - 30 && (
                <span className={cn("rr-count", (field.value?.length ?? 0) >= MESSAGE_MAX && "rr-count-full")} aria-live="polite">
                  {field.value?.length ?? 0}/{MESSAGE_MAX}
                </span>
              )}
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  ); }

  const bookPicker = (
    <FormItem data-deck-control data-tour="date">
      <FormControl>
        <BookDatePicker
          key={bookKey}
          initial={bookSelRef.current}
          onSelection={(sel) => { bookSelRef.current = sel; }}
          rudenessLevel={rudenessLevel}
          // Main (puzzle): tapping the time closes the When window, keeping it
          onTimeConfirm={() => { if (layout === "mini") doneMini(); }}
          onScheduleChange={(result) => {
            setScheduleValid(result.hasValidSchedule);
            if (result.scheduledFor) {
              form.setValue(
                "scheduledFor",
                format(toZoned(result.scheduledFor), "yyyy-MM-dd'T'HH:mm")
              );
            } else {
              form.setValue("scheduledFor", "");
            }
            form.setValue("isMultiDay", result.isMultiDay);
            form.setValue("selectedDays", result.selectedDays);
            // Detect if today is selected (with or without a time chosen yet)
            const todayName = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][zonedNow().getDay()];
            if (result.scheduledFor) {
              const d = toZoned(result.scheduledFor);
              setTodayIsSelected(d.toDateString() === zonedNow().toDateString());
            } else if (!result.isMultiDay && result.selectedDays.length > 0) {
              setTodayIsSelected(result.selectedDays.includes(todayName));
            } else {
              setTodayIsSelected(false);
            }
          }}
          onDateEventFired={onDateSelected}
        />
      </FormControl>
    </FormItem>
  );

  const summary = scheduleValid ? (
    <ScheduleSummary
      form={form}
      selectedVoice={selectedVoice}
      voiceCharacters={voiceCharacters as any[]}
      attachmentsCount={selectedAttachments.length}
      selectedCategory={selectedCategory}
    />
  ) : null;

  const featureTabs = (
    <FeatureTabs
      form={form}
      voiceCharacters={voiceCharacters as any[]}
      setSelectedVoice={setSelectedVoice}
      hasProAccess={hasProAccess}
      isFreePlan={isFreePlan}
      isMobileWithCamera={isMobileWithCamera}
      gateAttachments={gateAttachments}
      gateQuotes={gateQuotes}
      attachments={attachments}
      selectedCategory={selectedCategory}
      onCategorySelect={handleCategorySelection}
      onVoiceTap={onVoiceTap}
      onPhotoTap={onPhotoTap}
      onQuotesTap={onQuotesTap}
      freeQuoteLeft={freeQuoteLeft}
    />
  );

  const createButton = (label: ReactNode) => (
    <Button
      ref={createButtonRef}
      data-tour="create"
      type="submit"
      className="w-full border-2 app-create-btn font-semibold py-8 px-6 text-lg disabled:opacity-100 disabled:cursor-default"
      style={{
        // Hidden while Reem "has" it, then pops back in
        opacity: carryRect ? 0 : 1,
        transform: carryRect ? 'scale(0.9)' : 'scale(1)',
        transition: carryRect ? 'none' : 'opacity 0.35s ease, transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)',
      }}
      disabled={createReminderMutation.isPending || !scheduleValid || !!carryRect}
    >
      {createReminderMutation.isPending ? (
        <>
          <RoseSpinner size={20} className="mr-2" />
          {tr("form.creatingReminder")}
        </>
      ) : (
        label
      )}
    </Button>
  );

  // Height of the mode picture comes from the console's "Mode pictures" page (on iPad it scales up)
  const { data: modeCanvas } = useModeCanvas();
  const isTabletWide = typeof window !== "undefined" && window.innerWidth >= 768;
  const modePicHeight = Math.round(lookFor(modeCanvas?.settings, externalRudenessLevel ?? 3).height * (isTabletWide ? 1.4 : 1));

  // The page's mode reel with its picture (Main widget 1, and the Mini "Mode" window)
  const modeWidget = rudenessSlot ? (
    <div className="space-y-3">
      <div className="rolodex-top-slot" style={{ height: modePicHeight }}>
        <RudenessCanvas level={externalRudenessLevel ?? 3} />
      </div>
      <div className={widgetClass} data-tour="slider">
        {/* ~2 mm wider wheel on Main (puzzle) and the Full page */}
        {isValidElement(rudenessSlot) ? cloneElement(rudenessSlot as any, { wide: true }) : rudenessSlot}
      </div>
    </div>
  ) : null;

  const modeLevel = externalRudenessLevel ?? rudenessLevel;
  const modeColor = RUDENESS_COLORS[modeLevel] ?? RUDENESS_COLORS[3];

  // ── Mini: open / Back / Done / Clear all ──
  const openMini = (id: PieceId) => {
    pieceSnap.current = {
      message: form.getValues("originalMessage"),
      scheduledFor: form.getValues("scheduledFor"),
      isMultiDay: form.getValues("isMultiDay"),
      selectedDays: form.getValues("selectedDays"),
      scheduleValid,
      book: bookSelRef.current,
      voice: selectedVoice,
      attachments: selectedAttachments,
      category: selectedCategory,
      level: modeLevel,
    };
    // Show the window right away (in the same tap), so the writing box can take the focus now: the phone only
    // opens the keyboard for a focus that happens inside the tap itself (Dec 24: the first tap felt slow)
    flushSync(() => setOpenPiece(id));
    if (id === "remind" && !(window as any).__rrTour) { // not during the tour (no keyboard over Reem)
      const box = document.querySelector('[data-tour="win-remind"] input, [data-tour="win-remind"] textarea') as HTMLInputElement | null;
      box?.focus({ preventScroll: true });
    }
  };
  const backMini = (id: PieceId) => {
    const s = pieceSnap.current;
    if (s) {
      if (id === "mode") onRudenessRestore?.(s.level);
      if (id === "remind") form.setValue("originalMessage", s.message);
      // Back throws away what changed in the window (Dec 24): the days and time go back to how they were
      if (id === "when") {
        form.setValue("scheduledFor", s.scheduledFor);
        form.setValue("isMultiDay", s.isMultiDay);
        form.setValue("selectedDays", s.selectedDays);
        setScheduleValid(s.scheduleValid);
        bookSelRef.current = s.book;
        setBookKey((k) => k + 1);
      }
      if (id === "extras") {
        setSelectedVoice(s.voice);
        form.setValue("voiceCharacter", s.voice);
        setSelectedAttachments(s.attachments);
        setSelectedCategory(s.category);
      }
    }
    pieceSnap.current = null;
    setOpenPiece(null);
  };
  // When: a time but no day yet → Done (or tapping the time) stays put; the week strip shakes and says to stamp a day
  const whenNeedsDay = () => {
    const sel = bookSelRef.current;
    return openPiece === "when" && !!sel && sel.hour !== null && sel.dates.length === 0;
  };
  const doneMini = () => {
    if (whenNeedsDay()) { window.dispatchEvent(new CustomEvent("rr-book-need-day")); return; }
    pieceSnap.current = null; setOpenPiece(null);
  };
  // Tapping outside the window keeps what changed, like Done. A time with no day is nothing on its own, so it's dropped
  const outsideMini = () => {
    if (whenNeedsDay()) window.dispatchEvent(new CustomEvent("rr-book-clear"));
    pieceSnap.current = null; setOpenPiece(null);
  };
  const clearMini = () => {
    form.setValue("originalMessage", "");
    form.setValue("scheduledFor", "");
    form.setValue("isMultiDay", false);
    form.setValue("selectedDays", []);
    setScheduleValid(false);
    bookSelRef.current = null;
    setBookKey((k) => k + 1);
    setSelectedAttachments([]);
    setSelectedCategory("");
    onRudyEvent?.("clear_all");
  };

  const voiceName = (voiceCharacters as any[]).find((v: any) => v.id === selectedVoice)?.name?.split(" ")[0];
  const schedDate = scheduleValid && scheduledForValue ? new Date(scheduledForValue) : null;
  const miniPieces: MiniPiece[] = layout !== "mini" ? [] : [
    {
      id: "mode",
      label: String(tr("layout.pieceMode")),
      filled: true,
      snapshot: (
        <FitBox fx={0.94} fy={0.86}>
          <div style={{ width: 330 }}>
            <RudenessSlider value={modeLevel} onChange={() => {}} title={null} disableHaptics isPremium={hasProAccess} wide />
          </div>
        </FitBox>
      ),
      window: modeWidget,
    },
    {
      id: "remind",
      label: String(tr("layout.pieceRemind")),
      filled: !!originalMessage?.trim(),
      // a lined notepad covering the whole piece; the words sit in the tall column
      snapshot: (
        <div className="rr-note">
          <div className={cn("rr-note-tx", !originalMessage?.trim() && "rr-mini-hint")}>
            {originalMessage?.trim() || tr("layout.tapToWrite")}
          </div>
          <span className="rr-note-pen" aria-hidden="true">✏️</span>
        </div>
      ),
      window: (
        <div className={`${widgetClass} space-y-3`}>
          {messageField}
          {/* dev only: how it pops up, slides out once you start writing */}
          {isDevAccount && (
            <PopupStylePicker
              open={!!originalMessage?.trim() && !styleTucked}
              value={popupStyle}
              onChange={(v) => { setPopupStyleState(v); setStyleTucked(true); }}
              text={originalMessage || ""}
            />
          )}
        </div>
      ),
    },
    {
      id: "when",
      label: String(tr("layout.pieceWhen")),
      filled: scheduleValid,
      snapshot: (
        <div className="rr-mini-book">
          <img src={bookClosedImg} alt="" className="rr-mini-book-cover" draggable={false} />
          <img src={bookCoverLogo} alt="" className="rr-mini-book-logo" draggable={false} />
          {schedDate && (
            <span className="rr-mini-stamp">
              {tr("layout.lockedIn")}
              <small>{formatDate(schedDate, "EEE d · h:mm a")}</small>
            </span>
          )}
        </div>
      ),
      window: <div className={`${widgetClass} space-y-3`}>{bookPicker}{summary}</div>,
    },
    {
      id: "extras",
      label: String(tr("layout.pieceExtras")),
      filled: selectedAttachments.length > 0 || !!selectedCategory,
      // keepsakes: a photo polaroid, a voice cassette and a quote card, each with its name under it
      snapshot: (
        <div className="rr-keep">
          <div className="rr-keep-item">
            <div className={cn("rr-keep-pol", selectedAttachments.length > 0 && "rr-keep-pol-on")}>
              <span>{selectedAttachments.length > 0 ? `×${selectedAttachments.length}` : "📷"}</span>
            </div>
            <small>{tr("features.photo")}</small>
          </div>
          <div className="rr-keep-item">
            <div className="rr-keep-tape"><b>{voiceName || "—"}</b><i>◉ ◉</i></div>
            <small>{tr("features.voice")}</small>
          </div>
          <div className="rr-keep-item">
            <div className={cn("rr-keep-quote", !!selectedCategory && "rr-keep-quote-on")}>“{selectedCategory ? "✓" : "…"}”</div>
            <small>{tr("features.quotes")}</small>
          </div>
        </div>
      ),
      window: isSimplifiedInterface ? <div className={widgetClass}>{featureTabs}</div> : <div className={`${widgetClass} space-y-3`} data-tour="extras">{featureTabs}</div>,
    },
  ];
  const textScale = { normal: 1, large: 1.15, xlarge: 1.3 }[textSize] ?? 1;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="mt-4">
        {layout === "main" && (
          <RolodexDeck
            bottomInset={bottomInset}
            names={widgetNames}
            lockedTitle={tr("header.hey", { name: (user as any)?.nickname || (user as any)?.firstName || (user as any)?.username || tr("header.there") })}
          >
            {/* Widget 1 — the rudeness art and the slider, locked together (the slider is owned by the page) */}
            {modeWidget}

            {/* Widget 2 — the main piece */}
            <div className={`${widgetClass} space-y-3`}>
              {messageField}

              {/* Select Date Section */}
              {bookPicker}

              {/* Rudeness slider inside the form only when the page does not own one */}
              {externalRudenessLevel == null && !rudenessSlot && (
                <FormField
                  control={form.control}
                  name="rudenessLevel"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RudenessSlider
                          isPremium={hasProAccess}
                          value={field.value}
                          onChange={(newLevel) => {
                            field.onChange(newLevel);
                            onRudenessChange?.(newLevel);
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Summary bubble */}
              {summary}

              {/* Hidden context field — value set programmatically if needed */}
              <input type="hidden" {...form.register("context")} />
            </div>

            {/* Widget 3 — Voice / Photo / Quotes */}
            {!isSimplifiedInterface ? (
              <div className="space-y-3">
              <div className={`${widgetClass} space-y-3`} data-deck-control data-tour="extras">
                {summary}
                {featureTabs}
              </div>
              {filler}
              </div>
            ) : null}

            {/* Widget 4 — Create Reminder + Quick Reminder */}
            <div className="space-y-3">
            <div className={`${widgetClass} space-y-3`}>
              {summary}
              {createButton(tr("form.createReminder"))}

              {/* Quick Reminder — always available (fires from right now, no date needed) */}
              <QuickReminder onPick={handleQuickReminder} />
            </div>
            {filler}
            </div>
          </RolodexDeck>
        )}

        {/* Quick: one widget — mode reel (titled "Quick") · what · day chips + time ruler · summary — then Lock it in */}
        {layout === "quick" && (
          <div className="space-y-3" style={{ paddingBottom: bottomInset }}>
            <div className={`${widgetClass} space-y-3 rr-quick-card relative`} data-tour="quick-card">
              {/* Clear all (top right, beside the "Quick" title): the words, days and time go; the mode stays */}
              <button type="button" className="rr-quick-clear" onClick={() => {
                form.setValue("originalMessage", "");
                form.setValue("scheduledFor", "");
                form.setValue("isMultiDay", false);
                form.setValue("selectedDays", []);
                setScheduleValid(false);
                setRulerKey((k) => k + 1); // the day squares and quick picks start over
                onRudyEvent?.("clear_all");
              }}>{tr("layout.clearAll")}</button>
              {isValidElement(rudenessSlot) ? cloneElement(rudenessSlot as any, { title: String(tr("layout.quick")), flush: true }) : rudenessSlot}
              {renderMessageField(true)}
              {isDevAccount && (
                <PopupStylePicker
                  open={!!originalMessage?.trim() && !styleTucked}
                  value={popupStyle}
                  onChange={(v) => { setPopupStyleState(v); setStyleTucked(true); }}
                  text={originalMessage || ""}
                />
              )}
              <TimeRuler
                key={rulerKey}
                modeColor={modeColor}
                onChange={(r) => {
                  setScheduleValid(r.valid);
                  form.setValue("scheduledFor", r.scheduledFor ? format(toZoned(r.scheduledFor), "yyyy-MM-dd'T'HH:mm") : "");
                  // several days (held on the Quick squares) go out like the date book's multi-day reminders
                  form.setValue("isMultiDay", !!r.isMultiDay);
                  form.setValue("selectedDays", (r.selectedDays || []) as any);
                  if (r.scheduledFor) {
                    const d = toZoned(r.scheduledFor), now = zonedNow();
                    const tmr = new Date(now); tmr.setDate(now.getDate() + 1);
                    const kind = d.toDateString() === now.toDateString() ? "date_today" : d.toDateString() === tmr.toDateString() ? "date_tomorrow" : "date_future";
                    // Reem reacts when the day changes, not on every slide of the ruler (and not to the starting time)
                    if (rulerDayRef.current !== null && rulerDayRef.current !== d.toDateString()) onDateSelected?.(kind);
                    rulerDayRef.current = d.toDateString();
                  }
                }}
              />
              {summary}
              <input type="hidden" {...form.register("context")} />
            </div>
            {createButton(tr("layout.lockIn"))}
            {/* Quick Reminder: only the words are needed (10s / 5m / 15m / 30m from now, no day or time) */}
            <QuickReminder onPick={handleQuickReminder} />
          </div>
        )}

        {/* Mini: four interlocking pieces · Lock it in · quick timers */}
        {layout === "mini" && (
          <div style={{ paddingBottom: bottomInset }}>
            <input type="hidden" {...form.register("context")} />
            <MiniBoard
              pieces={miniPieces}
              modeColor={modeColor}
              textScale={textScale}
              openId={openPiece}
              onOpen={openMini}
              onBack={backMini}
              onDone={doneMini}
              onOutside={outsideMini}
              onClearAll={clearMini}
              bottomInset={bottomInset}
              footer={
                <div className="space-y-3 mt-3">
                  {createButton(tr("layout.lockIn"))}
                  <QuickReminder onPick={handleQuickReminder} />
                </div>
              }
            />
          </div>
        )}

        {/* Pop-ups live outside the deck so the deck's movement never shifts them */}
        {attachmentsModal}
        {quotesModal}

        {/* Free reminder limit modal */}
        {showLimitModal && (
          <FreeLimitModal
            onClose={() => setShowLimitModal(false)}
            onUpgrade={() => { setShowLimitModal(false); setLocation('/subscribe'); }}
          />
        )}

        {carryRect && <ReemCarryAnimation rect={carryRect} onDone={() => setCarryRect(null)} />}
      </form>
    </Form>
  );
}
