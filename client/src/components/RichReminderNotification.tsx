import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { ScrollHint } from "./ScrollHint";
import { tr } from "@/i18n";
import { toZoned } from "@/lib/timeZone";
import { getTextSize, POPUP_MESSAGE_PX, TEXT_SIZE_EVENT, type TextSize } from "@/lib/textSize";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useAuth } from "@/hooks/useAuth";
import { useModeCanvas, lookFor, pictureSrc } from "@/lib/modeCanvas";
import { RUDENESS_LABELS, RUDENESS_COLORS } from "./RudenessSlider";
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Volume2, VolumeX, Clock, X, ChevronDown } from "lucide-react";
import { stop as stopSpeaking } from "@/services/ttsService";
import { Reminder } from "@shared/schema";
import { ShareButton } from "./ShareButton";
import { ItHitToggle } from "./ItHitToggle";
import logoImage from "@assets/reems_logo_trimmed.png";
import { getFullApiUrl } from "@/lib/queryClient";
import { getPlatformInfo } from "@/utils/platformDetection";
import { getRudyAvatarSrc } from "@/lib/rudyAvatar";

import { palette, appColor } from "@/lib/theme";
import { quoteForDisplay } from "@/lib/utils";
import { getPopupStyle, newsHeadline } from "@/lib/popupStyle";
import { formatDate } from "@/i18n/dates";
const isImagePath = (path: string): boolean => {
  if (!path) return false;
  if (path.startsWith('blob:') || path.startsWith('data:image')) return true;
  const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.svg', '.bmp'];
  const lowerPath = path.toLowerCase();
  const pathWithoutQuery = lowerPath.split('?')[0];
  return imageExtensions.some(ext => pathWithoutQuery.endsWith(ext));
};

const isAudioPath = (path: string): boolean => /\.(m4a|mp3|ogg|wav|aac|weba)$/i.test((path || '').split('?')[0]);

const getImageSrc = (attachment: string): string => {
  if (attachment.startsWith('blob:') ||
      attachment.startsWith('data:') ||
      attachment.startsWith('http') ||
      attachment.startsWith('file://') ||
      attachment.startsWith('capacitor://')) {
    return attachment;
  }
  if (attachment.startsWith('/')) {
    return getFullApiUrl(attachment);
  }
  return getFullApiUrl(`/${attachment}`);
};

const getRudenessStyle = (level: number): { bg: string; color: string } => {
  const map: Record<number, { bg: string; color: string }> = {
    1: { bg: palette.sky, color: appColor('levelBadgeText') },
    2: { bg: palette.green, color: appColor('levelBadgeText') },
    3: { bg: palette.yellow, color: palette.charcoal },
    4: { bg: palette.slate, color: appColor('levelBadgeText') },
    5: { bg: palette.redDeep, color: appColor('levelBadgeText') },
  };
  return map[level] ?? { bg: palette.gold, color: appColor('levelBadgeText') };
};

interface RichReminderNotificationProps {
  isOpen: boolean;
  onClose: () => void;
  reminder: Reminder;
  isPremium?: boolean;
  features?: {
    aiGeneratedResponses?: boolean;
    aiGeneratedQuotes?: boolean;
  };
  onComplete?: () => void;
  onMissed?: () => void;
  onPlayVoice?: () => void;
  isPlayingVoice?: boolean;
  /** Stop reading the reminder out loud (the Stop pill, Share, closing) */
  onStopVoice?: () => void;
  /** Hide the Got it done / Let you know later / Didn't do it row — used for
   * the admin review view, where those actions don't apply to someone else's
   * reminder. Defaults to true (shown) for the normal user-facing dialog. */
  showActionButtons?: boolean;
}

/** "Quote text" - Author → the quote, with the author on its own line (falls back to the plain quote) */
function QuoteBlock({ text }: { text: string }) {
  const m = text.trim().match(/^["“«„]?([\s\S]+?)["”»“]?\s+[-–—]\s+([^"“”]{2,80})$/);
  const body = m ? m[1].trim() : text.trim();
  return (
    <div className="rr-sheet-q">
      <span className="rr-sheet-q-rail" aria-hidden="true" />
      <div>
        <blockquote>{quoteForDisplay(body)}</blockquote>
        {m && <cite>— {m[2].trim()}</cite>}
      </div>
    </div>
  );
}

export function RichReminderNotification({
  isOpen,
  onClose,
  reminder,
  isPremium = false,
  features = {},
  onComplete,
  onMissed,
  onPlayVoice,
  isPlayingVoice = false,
  onStopVoice,
  showActionButtons = true
}: RichReminderNotificationProps) {
  // Reem stops talking when you tap Stop, open Share, or close the reminder
  const stopVoice = () => { if (onStopVoice) onStopVoice(); else void stopSpeaking(); };
  // Only when THIS card was open and closes (Dec 25): a closed copy of the card mounting somewhere else
  // used to call stop() and cut Reem off mid-sentence
  const wasOpen = useRef(false);
  useEffect(() => {
    if (isOpen) { wasOpen.current = true; return; }
    if (wasOpen.current) { wasOpen.current = false; void stopSpeaking(); }
  }, [isOpen]);
  useEffect(() => () => { if (wasOpen.current) void stopSpeaking(); }, []);
  const stopPill = isPlayingVoice ? (
    <button type="button" className="rr-voice-stop" onPointerDown={(e) => e.stopPropagation()} onClick={stopVoice} aria-label={String(tr("sheet.stop"))}>
      <VolumeX className="h-3.5 w-3.5" /> {tr("sheet.stop")}
    </button>
  ) : null;
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { isAndroid, isIOS } = getPlatformInfo();

  // Same Text Size setting as the rest of the app (lib/textSize.ts)
  const [textSize, setTextSizeState] = useState<TextSize>(getTextSize);

  useEffect(() => {
    const handler = (e: Event) => setTextSizeState((e as CustomEvent).detail);
    window.addEventListener(TEXT_SIZE_EVENT, handler);
    return () => window.removeEventListener(TEXT_SIZE_EVENT, handler);
  }, []);

  const notifFontSize = POPUP_MESSAGE_PX[textSize] ?? 14;

  // ── bottom sheet state: half open (top a quarter down the screen) or pulled up full ──
  const { user } = useAuth();
  const { data: modeCanvas } = useModeCanvas();
  const [sheetFull, setSheetFull] = useState(false);
  const [sheetDragY, setSheetDragY] = useState<number | null>(null);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const drag = useRef({ y0: 0, base: 0, moved: false });
  useEffect(() => {
    if (!isOpen) return;
    setSheetFull(false); setSheetDragY(null); setShowHint(true);
    const t = setTimeout(() => setShowHint(false), 5000); // the arrows are only a hint
    return () => clearTimeout(t);
  }, [isOpen, reminder?.id]);
  // Half open = top a quarter down the screen, unless that would push the buttons under the
  // ad banner / nav bar on a short phone: then it opens a bit higher (measured on open).
  const sheetRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const [peek, setPeek] = useState(() => (typeof window !== "undefined" ? window.innerHeight * 0.19 : 140));
  useLayoutEffect(() => {
    if (!isOpen) return;
    const fit = () => {
      const sh = sheetRef.current, act = actionsRef.current;
      const want = window.innerHeight * 0.19;
      if (!sh || !act) { setPeek(want); return; }
      const banner = isAndroid ? 112 : isIOS ? 96 : 16; // room for the banner ad + system bar
      const top = window.innerHeight - sh.offsetHeight + want;
      const bottom = top + act.offsetTop + act.offsetHeight;
      const over = bottom - (window.innerHeight - banner);
      setPeek(Math.max(0, want - Math.max(0, over)));
    };
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [isOpen, reminder?.id, textSize, isAndroid, isIOS]);
  const peekPx = () => peek; // distance between full and half open
  // Long translations shrink a little to stay on one line, so the buttons keep their size
  const fitPx = (label: string, room: number) => (label.length > room ? Math.max(11, Math.round(14 * room / label.length)) : undefined);
  const onHeadDown = (e: React.PointerEvent) => {
    drag.current = { y0: e.clientY, base: sheetFull ? 0 : peekPx(), moved: false };
    setSheetDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onHeadMove = (e: React.PointerEvent) => {
    if (!sheetDragging) return;
    const dy = e.clientY - drag.current.y0;
    if (Math.abs(dy) > 4) drag.current.moved = true;
    if (drag.current.moved) setSheetDragY(Math.max(-12, drag.current.base + dy));
  };
  const onHeadUp = (e: React.PointerEvent) => {
    if (!sheetDragging) return;
    setSheetDragging(false);
    const y = sheetDragY;
    setSheetDragY(null);
    if (!drag.current.moved || y === null) return;
    if (y > peekPx() + window.innerHeight * 0.22) { onClose(); return; } // big pull down = later
    setSheetFull(y < peekPx() / 2);
    if (y < peekPx() / 2) setShowHint(false);
    void e;
  };

  const rudenessStyle = getRudenessStyle(reminder.rudenessLevel);

  // Keep dialog clear of the ad banner + nav bar at the bottom
  // Android: ad banner ~50px + nav bar ~56px + buffer = 220px total
  // iOS: ad banner ~50px + home indicator ~34px + buffer = 140px total
  const dialogMaxHeight = isAndroid
    ? 'calc(100vh - 220px)'
    : isIOS
    ? 'calc(100vh - 140px)'
    : '85vh';

  // Dev only (not in 1.3.0): a reminder made with the Newspaper style arrives as a front page that spins in
  if (getPopupStyle(reminder.id) === "newspaper") {
    const when = reminder.scheduledFor ? toZoned(reminder.scheduledFor) : new Date();
    return (
      <Dialog open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-w-md p-0 bg-transparent border-0 shadow-none overflow-visible" style={{ maxHeight: dialogMaxHeight }}>
          <DialogHeader className="sr-only"><DialogTitle>{reminder.title}</DialogTitle></DialogHeader>
          <div className="rr-news rr-news-spin" style={{ maxHeight: dialogMaxHeight }}>
            <div className="rr-news-top">
              <div onClickCapture={() => { if (isPlayingVoice) stopVoice(); }}><ShareButton reminder={reminder} /></div>
              {stopPill}
            </div>
            <div className="rr-news-extra">EXTRA! EXTRA!</div>
            <div className="rr-news-mast">The Bold Box Times</div>
            <div className="rr-news-dateline">
              <span>{formatDate(when, "EEEE, MMM d")}</span>
              <span>{tr(`rudeness.l${reminder.rudenessLevel}`)} Edition</span>
              <span>5¢</span>
            </div>
            <h2 className="rr-news-headline" style={{ fontSize: newsHeadline(reminder.title).length > 45 ? 18 : newsHeadline(reminder.title).length > 28 ? 22 : 26 }}>{newsHeadline(reminder.title)}</h2>
            {reminder.rudeMessage && <p className="rr-news-body" style={{ fontSize: notifFontSize - 1 }}>{reminder.rudeMessage}</p>}
            {showActionButtons && (
              <div className="rr-news-actions">
                <Button onClick={onComplete} className="w-full h-10 text-sm font-semibold bg-reem-green hover:bg-app-green-600 text-app-white">{tr("sheet.gotItDone")}</Button>
                <Button onClick={onClose} className="w-full h-10 text-sm font-semibold bg-reem-cream hover:bg-reem-cream-deep text-reem-navy border border-reem-gold">{tr("sheet.later")}</Button>
                <Button onClick={onMissed} className="w-full h-9 text-sm font-semibold bg-app-yellow-400 hover:bg-app-yellow-500 text-app-gray-900">{tr("sheet.didnt")}</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // ── The reminder slides up as a bottom sheet (Dec 22) ──
  // Opens with its top a quarter of the way down the screen; pull it up (or tap More) for
  // Reem's other responses, voice, photos, quote and details. A big pull down or a tap outside
  // = "Let you know later" (nothing logged).
  const userName = (user as any)?.nickname || (user as any)?.firstName || (user as any)?.username || "";
  const level = reminder.rudenessLevel ?? 3;
  const modeLabel = RUDENESS_LABELS.find((l) => l.level === level);
  const modeColor = RUDENESS_COLORS[level] ?? RUDENESS_COLORS[3];
  const look = lookFor(modeCanvas?.settings, level);
  const heroSrc = pictureSrc(level, modeCanvas?.pictures);
  const otherResponses = (reminder.responses || []).filter((r: string) => r && r !== reminder.rudeMessage).slice(0, 3);
  const photos = (reminder.attachments || []).filter((a: string) => !isAudioPath(a));
  const voices = (reminder.attachments || []).filter((a: string) => isAudioPath(a));
  const bannerRoom = isAndroid ? 120 : isIOS ? 96 : 24; // keep the buttons clear of the ad banner / home bar

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="rr-sheet-dim" />
        <DialogPrimitive.Content
          className={cn("rr-sheet", sheetFull && "rr-sheet-full", sheetDragging && "rr-sheet-drag")}
          ref={sheetRef}
          style={{ transform: `translateY(${sheetDragY !== null ? sheetDragY : sheetFull ? 0 : peek}px)`, ["--rr-mode" as any]: modeColor }}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          // during the guided tour the pop-up is only shown: Reem's Back / Next take it away, taps elsewhere don't
          onPointerDownOutside={(e) => { if ((window as any).__rrTour) e.preventDefault(); }}
          onInteractOutside={(e) => { if ((window as any).__rrTour) e.preventDefault(); }}
          onEscapeKeyDown={(e) => { if ((window as any).__rrTour) e.preventDefault(); }}
        >
          <DialogPrimitive.Title className="sr-only">{reminder.title}</DialogPrimitive.Title>

          {/* Top: the mode picture behind the name and the reminder (drag here to pull up or down) */}
          <div className="rr-sheet-head" onPointerDown={onHeadDown} onPointerMove={onHeadMove} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
            <img className="rr-sheet-bg-blur" src={heroSrc} alt="" draggable={false} style={{ filter: `blur(${Math.max(4, look.blur)}px)` }} />
            <img className="rr-sheet-bg" src={heroSrc} alt="" draggable={false} />
            <div className="rr-sheet-grab" aria-hidden="true" />
            {!sheetFull && showHint && (
              <div className="rr-sheet-hint" aria-hidden="true"><span /><span /><span /></div>
            )}
            <span className="rr-sheet-chip">{modeLabel?.emoji} {tr(`rudeness.l${level}`)}</span>
            <div className="rr-sheet-share" onPointerDown={(e) => e.stopPropagation()} onClickCapture={() => { if (isPlayingVoice) stopVoice(); }}>
              <ShareButton reminder={reminder} />
            </div>
            {stopPill && <div className="rr-sheet-stop">{stopPill}</div>}
            <div className="rr-sheet-title">
              <div className="rr-sheet-glow">
                {(reminder as any).fromCreator ? (
                  <div className="rr-sheet-name rr-creator-from">
                    <span className="rr-creator-star-inline" aria-hidden="true">★</span>{" "}
                    {tr("creator.from", { name: (reminder as any).creatorLabel || tr("creator.team") })}
                  </div>
                ) : userName ? (
                  <div className="rr-sheet-name">{userName},</div>
                ) : null}
                <h2 className="rr-sheet-h">{reminder.title}</h2>
                {reminder.scheduledFor && (
                  <div className="rr-sheet-time">{formatDate(toZoned(reminder.scheduledFor), "EEE, MMM d · h:mm a")}</div>
                )}
              </div>
            </div>
          </div>

          <div ref={scrollRef} className="rr-sheet-body" style={{ paddingBottom: bannerRoom }}>
            {reminder.rudeMessage && (
              <p className="rr-sheet-msg" style={{ fontSize: notifFontSize }}>{reminder.rudeMessage}</p>
            )}

            {showActionButtons && (
              <div className="space-y-1.5" ref={actionsRef}>
                <Button onClick={onComplete} className="w-full h-11 text-sm font-semibold bg-reem-green hover:bg-app-green-600 text-app-white" data-testid="button-complete">
                  <span className="rr-fit" style={{ fontSize: fitPx(String(tr("sheet.gotItDone")), 30) }}>{tr("sheet.gotItDone")}</span>
                </Button>
                <div className="flex gap-1.5">
                  <Button onClick={onClose} className="flex-1 h-10 text-sm font-semibold bg-reem-cream hover:bg-reem-cream-deep text-reem-navy border border-reem-gold" data-testid="button-dismiss">
                    <span className="rr-fit" style={{ fontSize: fitPx(String(tr("sheet.later")), 16) }}>{tr("sheet.later")}</span>
                  </Button>
                  <Button onClick={onMissed} className="flex-1 h-10 text-sm font-semibold bg-app-yellow-400 hover:bg-app-yellow-500 text-app-gray-900" data-testid="button-missed">
                    <span className="rr-fit" style={{ fontSize: fitPx(String(tr("sheet.didnt")), 16) }}>{tr("sheet.didnt")}</span>
                  </Button>
                </div>
              </div>
            )}

            <button type="button" className="rr-sheet-more" onClick={() => setSheetFull((f) => !f)} aria-expanded={sheetFull}>
              {sheetFull ? tr("sheet.less") : tr("sheet.more")} <ChevronDown className={cn("h-4 w-4 transition-transform", !sheetFull && "rotate-180")} />
            </button>

            {otherResponses.length > 0 && (
              <section className="rr-sheet-sec">
                <h4>{tr("sheet.otherResponses")}</h4>
                {otherResponses.map((r: string, i: number) => <p key={i} className="rr-sheet-resp">{r}</p>)}
              </section>
            )}

            {voices.map((a: string, i: number) => (
              <section key={`voice-${i}`} className="rr-sheet-sec" data-testid={`voice-note-${i}`}>
                <h4>{tr("sheet.voiceNote")}</h4>
                <audio controls preload="auto" src={getImageSrc(a)} className="w-full" />
              </section>
            ))}

            {photos.length > 0 && (
              <section className="rr-sheet-sec">
                <h4>{tr("sheet.photos")}</h4>
                <div className="flex gap-1.5 overflow-x-auto">
                  {photos.slice(0, 6).map((attachment: string, index: number) => {
                    const isImage = isImagePath(attachment);
                    const imageSrc = getImageSrc(attachment);
                    return (
                      <button key={index} type="button" className="relative flex-shrink-0" onClick={() => isImage && setViewingImage(imageSrc)} data-testid={`attachment-${index}`}>
                        <div className="w-20 h-20 rounded-lg border overflow-hidden">
                          {isImage ? <img src={imageSrc} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center bg-app-gray-100 text-lg">📁</div>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {reminder.motivationalQuote && (
              <section className="rr-sheet-sec">
                <h4>{tr("sheet.quote")}</h4>
                <QuoteBlock text={reminder.motivationalQuote} />
              </section>
            )}

            <section className="rr-sheet-sec">
              <ItHitToggle reminderId={reminder.id} hitConfirmed={reminder.hitConfirmed} hitAt={reminder.hitAt} />
            </section>

            <section className="rr-sheet-sec">
              <h4>{tr("sheet.details")}</h4>
              <div className="rr-sheet-row">
                <span className="flex items-center gap-1"><Volume2 className="h-3.5 w-3.5" />
                  {({ 'default': 'Scarlett', 'confident-leader': 'Will', 'british-butler': 'Gerald', 'karen-nag': 'Karen' } as Record<string, string>)[reminder.voiceCharacter || 'default'] || reminder.voiceCharacter?.replace('-', ' ') || 'Scarlett'}
                </span>
                {onPlayVoice && (
                  <Button onClick={isPlayingVoice ? stopVoice : onPlayVoice} variant="outline" size="sm" className="h-7 text-xs px-3">
                    {isPlayingVoice ? tr("sheet.stop") : tr("sheet.play")}
                  </Button>
                )}
              </div>
              {reminder.scheduledFor && (
                <div className="rr-sheet-row">
                  <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {tr("sheet.setFor")}</span>
                  <span>{formatDate(toZoned(reminder.scheduledFor), "EEE, MMM d, yyyy · h:mm a")}</span>
                </div>
              )}
              <div className="rr-sheet-row"><span>{tr("sheet.mode")}</span><span>{modeLabel?.emoji} {tr(`rudeness.l${level}`)}</span></div>
            </section>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>

      {/* Full-size image viewer */}
      <Dialog open={!!viewingImage} onOpenChange={() => setViewingImage(null)}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] p-2 bg-app-black/95">
          <DialogHeader className="sr-only">
            <DialogTitle>Image Viewer</DialogTitle>
          </DialogHeader>
          <Button variant="ghost" size="sm" onClick={() => setViewingImage(null)} className="absolute top-2 right-2 z-10 text-app-white hover:bg-app-white/20" data-testid="button-close-image">
            <X className="h-6 w-6" />
          </Button>
          {viewingImage && (
            <div className="flex items-center justify-center w-full h-full min-h-[50vh]">
              <img src={viewingImage} alt="Full size attachment" className="max-w-full max-h-[85vh] object-contain rounded-lg" data-testid="image-fullsize" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DialogPrimitive.Root>
  );
}
