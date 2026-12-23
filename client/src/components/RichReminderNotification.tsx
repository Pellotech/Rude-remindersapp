import { useState, useEffect, useRef } from "react";
import { ScrollHint } from "./ScrollHint";
import { tr } from "@/i18n";
import { toZoned } from "@/lib/timeZone";
import { getTextSize, POPUP_MESSAGE_PX, TEXT_SIZE_EVENT, type TextSize } from "@/lib/textSize";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Volume2, Clock, X, ChevronDown } from "lucide-react";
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
  /** Hide the Got it done / Let you know later / Didn't do it row — used for
   * the admin review view, where those actions don't apply to someone else's
   * reminder. Defaults to true (shown) for the normal user-facing dialog. */
  showActionButtons?: boolean;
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
  showActionButtons = true
}: RichReminderNotificationProps) {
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
                <Button onClick={onComplete} className="w-full h-10 text-sm font-semibold bg-reem-green hover:bg-app-green-600 text-app-white">Got it done 👊</Button>
                <Button onClick={onClose} className="w-full h-10 text-sm font-semibold bg-reem-cream hover:bg-reem-cream-deep text-reem-navy border border-reem-gold">Let you know later</Button>
                <Button onClick={onMissed} className="w-full h-9 text-sm font-semibold bg-app-yellow-400 hover:bg-app-yellow-500 text-app-gray-900">Didn't do it.</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent
        className="max-w-md p-0 overflow-hidden flex flex-col bg-app-white border-[6px] border-reem-gold rounded-[16px]"
        style={{ maxHeight: dialogMaxHeight }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Reminder</DialogTitle>
        </DialogHeader>

        {/* Header bar */}
        <div className="sticky top-0 z-10 bg-app-white border-b border-reem-gold/30 px-3 py-2 flex items-center justify-between">
          <img src={logoImage} alt="Rude Box Reminders" className="h-12 w-auto" />
          <ShareButton
            reminder={reminder}
            className="h-8 px-3 text-xs font-bold text-reem-gold bg-app-white border-2 border-reem-gold rounded-full hover:bg-reem-cream"
          />
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
          {/* Rudy avatar */}
          <div className="flex justify-center">
            <div className="h-20 w-20 rounded-full overflow-hidden border-2 border-reem-gold bg-reem-cream p-1">
              <img
                src={getRudyAvatarSrc(reminder.rudenessLevel)}
                alt="Rudy"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          {/* Title + badge */}
          <div className="text-center">
            {(reminder as any).fromCreator && (
              <div className="rr-creator-from text-note mb-1">
                <span className="rr-creator-star-inline" aria-hidden="true">★</span>{" "}
                {tr("creator.from", { name: (reminder as any).creatorLabel || tr("creator.team") })}
              </div>
            )}
            <h2 className="text-lg font-bold text-app-gray-900 leading-tight">{reminder.title}</h2>
            <span
              className="inline-block mt-1 px-3.5 py-1 rounded-full text-note font-bold"
              style={{ background: rudenessStyle.bg, color: rudenessStyle.color }}
            >
              Rudeness Level {reminder.rudenessLevel}
            </span>
          </div>

          {/* Main rude message bubble */}
          {reminder.rudeMessage && (
            <div className="p-3 rounded-xl bg-reem-cream">
              <p className="text-sm font-medium text-reem-charcoal" style={{ fontSize: notifFontSize }}>
                {reminder.rudeMessage}
              </p>
            </div>
          )}

          {/* Response variations */}
          {reminder.responses && reminder.responses.length > 1 && (
            <div className="space-y-2">
              <Label className="text-xs font-medium text-app-gray-500">Response Variations</Label>
              {reminder.responses.slice(0, 2).map((response: string, index: number) => (
                <div key={index} className="p-2 rounded-xl bg-reem-cream">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-reem-charcoal flex-1">{response}</p>
                    <Badge variant="outline" className="text-tiny px-1.5 py-0">{index + 1}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Motivational quote */}
          {reminder.motivationalQuote && (
            <div className="p-2 rounded-xl bg-reem-cream">
              <p className="text-xs italic text-reem-charcoal">
                {quoteForDisplay(reminder.motivationalQuote)}
              </p>
            </div>
          )}

          {/* It Hit feedback */}
          <ItHitToggle
            reminderId={reminder.id}
            hitConfirmed={reminder.hitConfirmed}
            hitAt={reminder.hitAt}
          />

          {/* Voice note (from the creator): a player, not a thumbnail */}
          {(reminder.attachments || []).filter((a: string) => isAudioPath(a)).map((a: string, i: number) => (
            <div key={`voice-${i}`} className="rounded-lg border border-reem-gold bg-reem-cream p-2" data-testid={`voice-note-${i}`}>
              <div className="text-xs font-medium text-app-gray-600 mb-1">Voice note</div>
              <audio controls preload="auto" src={getImageSrc(a)} className="w-full" />
            </div>
          ))}

          {/* Attachments */}
          {reminder.attachments && reminder.attachments.filter((a: string) => !isAudioPath(a)).length > 0 && (
            <div>
              <Label className="text-xs font-medium text-app-gray-500">Attachments</Label>
              <div className="mt-1 flex gap-1.5 overflow-x-auto">
                {reminder.attachments.filter((a: string) => !isAudioPath(a)).slice(0, 4).map((attachment: string, index: number) => {
                  const isImage = isImagePath(attachment);
                  const imageSrc = getImageSrc(attachment);
                  return (
                    <div
                      key={index}
                      className="relative flex-shrink-0 cursor-pointer"
                      onClick={() => isImage && setViewingImage(imageSrc)}
                      data-testid={`attachment-${index}`}
                    >
                      <div className="w-16 h-16 rounded border overflow-hidden">
                        {isImage ? (
                          <img src={imageSrc} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-app-gray-100 text-app-gray-500">
                            <span className="text-lg">📁</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Details collapsible */}
          <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="w-full justify-between text-xs text-app-gray-500 h-7 px-2">
                Details
                <ChevronDown className={`h-3 w-3 transition-transform ${detailsOpen ? 'rotate-180' : ''}`} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-2 pt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Volume2 className="h-3 w-3 text-app-gray-400" />
                  <span className="text-xs text-app-gray-600">
                    {({
                      'default': 'Scarlett',
                      'confident-leader': 'Will',
                      'british-butler': 'Gerald',
                      'karen-nag': 'Karen'
                    } as Record<string, string>)[reminder.voiceCharacter || 'default'] || reminder.voiceCharacter?.replace('-', ' ') || 'Scarlett'}
                  </span>
                </div>
                {onPlayVoice && (
                  <Button onClick={onPlayVoice} disabled={isPlayingVoice} variant="outline" size="sm" className="h-6 text-xs px-2">
                    {isPlayingVoice ? "Playing..." : "Play"}
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Clock className="h-3 w-3 text-app-gray-400" />
                <span className="text-xs text-app-gray-600">
                  {toZoned(reminder.scheduledFor).toLocaleString()}
                </span>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <p className="text-caption-sm text-app-gray-400 text-right">
            {toZoned(reminder.scheduledFor).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} {' • '} {toZoned(reminder.scheduledFor).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
          </p>

          {/* Action buttons */}
          {showActionButtons && (
            <div className="pt-2 border-t">
              <div className="flex flex-col gap-2 w-1/2 mx-auto">
                <Button
                  onClick={onComplete}
                  className="w-full h-10 text-sm font-semibold bg-reem-green hover:bg-app-green-600 text-app-white"
                  data-testid="button-complete"
                >
                  Got it done 👊
                </Button>
                <Button
                  onClick={onClose}
                  className="w-full h-10 text-sm font-semibold bg-reem-cream hover:bg-reem-cream-deep text-reem-navy border border-reem-gold"
                  data-testid="button-dismiss"
                >
                  Let you know later
                </Button>
                <Button
                  onClick={onMissed}
                  className="w-full h-9 text-sm font-semibold bg-app-yellow-400 hover:bg-app-yellow-500 text-app-gray-900"
                  data-testid="button-missed"
                >
                  Didn't do it.
                </Button>
              </div>
            </div>
          )}
        </div>
        {/* More below (usually Large / Billboard text): point to the Got it done / Didn't do it buttons */}
        <ScrollHint target={scrollRef} label={tr(showActionButtons ? "notif.scrollToLog" : "share.scrollMore")} />
      </DialogContent>

      {/* Full-size image viewer */}
      <Dialog open={!!viewingImage} onOpenChange={() => setViewingImage(null)}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] p-2 bg-app-black/95">
          <DialogHeader className="sr-only">
            <DialogTitle>Image Viewer</DialogTitle>
          </DialogHeader>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewingImage(null)}
            className="absolute top-2 right-2 z-10 text-app-white hover:bg-app-white/20"
            data-testid="button-close-image"
          >
            <X className="h-6 w-6" />
          </Button>
          {viewingImage && (
            <div className="flex items-center justify-center w-full h-full min-h-[50vh]">
              <img
                src={viewingImage}
                alt="Full size attachment"
                className="max-w-full max-h-[85vh] object-contain rounded-lg"
                data-testid="image-fullsize"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
