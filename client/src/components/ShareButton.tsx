import { useState, useRef, useEffect } from "react";
import { toZoned } from "@/lib/timeZone";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Share2, Clock, X } from "lucide-react";
import { ScrollHint } from "./ScrollHint";
import { useToast } from "@/hooks/use-toast";
import { Capacitor } from "@capacitor/core";
import { getFullApiUrl } from "@/lib/queryClient";
import { Share } from "@capacitor/share";
import { Filesystem, Directory } from "@capacitor/filesystem";
import html2canvas from "html2canvas";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import logoImage from "@assets/reems_logo_trimmed.png";
import type { Reminder } from "@shared/schema";
import { getRudyAvatarSrc } from "@/lib/rudyAvatar";
import { ItHitToggle } from "./ItHitToggle";

import { palette, appColor } from "@/lib/theme";
import { tr } from "@/i18n";
import { quoteForDisplay } from "@/lib/utils";
interface ShareButtonProps {
  reminder?: Partial<Reminder>;
  title?: string;
  message?: string;
  className?: string;
  iconOnly?: boolean;
}

const isImagePath = (path: string): boolean => {
  if (!path) return false;
  if (path.startsWith('blob:') || path.startsWith('data:image')) return true;
  const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif', '.svg', '.bmp'];
  const lowerPath = path.toLowerCase();
  const pathWithoutQuery = lowerPath.split('?')[0];
  return imageExtensions.some(ext => pathWithoutQuery.endsWith(ext));
};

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

export function ShareButton({
  reminder,
  title,
  message,
  className = "",
  iconOnly = false
}: ShareButtonProps) {
  const { toast } = useToast();
  const [showPreview, setShowPreview] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [imagesLoaded, setImagesLoaded] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const reminderTitle = reminder?.title || reminder?.originalMessage?.slice(0, 50) || title || "My Reminder";
  const originalMessage = reminder?.originalMessage || message || "";
  const rudeMessage = reminder?.rudeMessage || "";
  const rudenessLevel = reminder?.rudenessLevel || 3;
  const scheduledTime = reminder?.scheduledFor 
    ? toZoned(reminder.scheduledFor).toLocaleString() 
    : "";
  const responses = reminder?.responses || [];
  const motivationalQuote = reminder?.motivationalQuote || "";
  const voiceCharacter = reminder?.voiceCharacter || "default";
  const attachments = reminder?.attachments || [];

  const rudenessColors: Record<number, string> = {
    1: palette.sky,
    2: palette.green,
    3: palette.yellow,
    4: palette.orange,
    5: palette.redDeep,
  };
  const rudenessTextColors: Record<number, string> = {
    1: 'white',
    2: 'white',
    3: palette.charcoal,
    4: 'white',
    5: 'white',
  };

  const preloadImages = async (): Promise<void> => {
    const imageUrls: string[] = [logoImage];
    
    if (attachments && attachments.length > 0) {
      attachments.forEach((att: string) => {
        if (isImagePath(att)) {
          imageUrls.push(getImageSrc(att));
        }
      });
    }

    const promises = imageUrls.map((url) => {
      return new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = url;
      });
    });

    await Promise.all(promises);
    setImagesLoaded(true);
  };

  useEffect(() => {
    if (showPreview) {
      setImagesLoaded(false);
      preloadImages();
    }
  }, [showPreview]);

  const generateShareText = () => {
    let text = `${reminderTitle}\n\n`;
    if (originalMessage) {
      text += `Original: ${originalMessage}\n\n`;
    }
    if (rudeMessage) {
      text += `Response: ${rudeMessage}\n\n`;
    }
    if (scheduledTime) {
      text += `Scheduled: ${scheduledTime}\n\n`;
    }
    text += `Get the app at rudeboxreminders.com`;
    return text;
  };

  const generateShareImage = async (): Promise<string | null> => {
    if (!cardRef.current || !imagesLoaded) return null;
    
    try {
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const canvas = await html2canvas(cardRef.current, {
        backgroundColor: palette.gold,
        scale: 3,
        useCORS: true,
        allowTaint: true,
        logging: false,
        // The preview scrolls on Large / Billboard text: un-clip it in the copy so the whole card is captured
        onclone: (doc) => {
          doc.querySelectorAll<HTMLElement>("[data-share-scroll], [data-share-dialog]").forEach((el) => {
            el.style.overflow = "visible"; el.style.maxHeight = "none"; el.style.height = "auto";
          });
        },
      });
      
      return canvas.toDataURL("image/png");
    } catch (error) {
      console.error("Failed to generate share image:", error);
      return null;
    }
  };

  const saveImageToDevice = async (base64Data: string): Promise<string | null> => {
    try {
      const fileName = `rude-reminder-${Date.now()}.png`;
      const base64Only = base64Data.replace(/^data:image\/png;base64,/, "");
      
      const result = await Filesystem.writeFile({
        path: fileName,
        data: base64Only,
        directory: Directory.Cache,
      });
      
      return result.uri;
    } catch (error) {
      console.error("Failed to save image:", error);
      return null;
    }
  };

  const handleShare = async () => {
    setIsSharing(true);
    
    const isNative = Capacitor.isNativePlatform();
    const platform = Capacitor.getPlatform();
    console.log(`📤 Share initiated - isNative: ${isNative}, platform: ${platform}`);
    
    try {
      const shareText = generateShareText();
      
      if (isNative) {
        // Try to share with image first
        try {
          console.log("📷 Generating share image...");
          const base64Image = await generateShareImage();
          if (base64Image) {
            console.log("💾 Saving image to device...");
            const savedUri = await saveImageToDevice(base64Image);
            if (savedUri) {
              console.log(`📁 Image saved at: ${savedUri}`);
              const sharePayload = {
                title: `Rude Box Reminders: ${reminderTitle}`,
                text: "Get the app at rudeboxreminders.com",
                files: [savedUri],
                dialogTitle: "Share your reminder",
              };
              console.log("📤 Calling Share.share with files:", JSON.stringify(sharePayload));
              await Share.share(sharePayload);
              console.log("✅ Share completed successfully");
              toast({
                title: "Shared!",
                description: "Your reminder has been shared.",
              });
              return;
            }
          }
        } catch (imgError: any) {
          console.log("⚠️ Image share failed:", imgError?.message || imgError);
        }
        
        // Fallback to text-only share on native
        console.log("📝 Falling back to text-only share");
        const textPayload = {
          title: `Rude Box Reminders: ${reminderTitle}`,
          text: shareText,
          dialogTitle: "Share your reminder",
        };
        console.log("📤 Calling Share.share with text:", JSON.stringify(textPayload));
        await Share.share(textPayload);
        console.log("✅ Text share completed successfully");
        
        toast({
          title: "Shared!",
          description: "Your reminder has been shared.",
        });
      } else if (navigator.share) {
        // Web Share API
        try {
          const base64Image = await generateShareImage();
          if (base64Image) {
            const response = await fetch(base64Image);
            const blob = await response.blob();
            const file = new File([blob], "rude-reminder.png", { type: "image/png" });
            
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
              await navigator.share({
                title: `Rude Box Reminders: ${reminderTitle}`,
                text: "Get the app at rudeboxreminders.com",
                files: [file],
              });
              toast({
                title: "Shared!",
                description: "Your reminder has been shared.",
              });
              return;
            }
          }
        } catch (imgError) {
          console.log("Image share failed, trying text-only share");
        }
        
        // Fallback to text-only share on web
        await navigator.share({
          title: `Rude Box Reminders: ${reminderTitle}`,
          text: shareText,
        });
        
        toast({
          title: "Shared!",
          description: "Your reminder has been shared.",
        });
      } else {
        // No share API available - clipboard fallback
        await navigator.clipboard.writeText(shareText);
        toast({
          title: "Copied to clipboard!",
          description: "Share text copied. Paste it anywhere to share.",
        });
      }
    } catch (error: any) {
      // User cancelled share - don't show error
      if (error.name === "AbortError" || error.message?.includes("cancel")) {
        console.log("📤 Share cancelled by user");
        return;
      }
      
      const errorCode = error?.code || "";
      const errorMessage = error?.message || JSON.stringify(error);
      console.error(`❌ Share failed - code: ${errorCode}, message: ${errorMessage}`, error);
      
      // Check if it's an UNIMPLEMENTED error (plugin not synced)
      if (errorCode === "UNIMPLEMENTED" || errorMessage.includes("UNIMPLEMENTED")) {
        console.error("⚠️ Share plugin not available. Run 'npx cap sync' and rebuild the app.");
      }
      
      // Final fallback to clipboard
      try {
        await navigator.clipboard.writeText(generateShareText());
        toast({
          title: "Copied to clipboard",
          description: "Share text copied instead.",
        });
      } catch {
        toast({
          title: "Share failed",
          description: "Unable to share at this time.",
          variant: "destructive",
        });
      }
    } finally {
      setIsSharing(false);
      setShowPreview(false);
    }
  };

  const handleButtonClick = () => {
    if (reminder?.rudeMessage) {
      setShowPreview(true);
    } else {
      handleShare();
    }
  };

  const imageAttachments = attachments.filter((att: string) => isImagePath(att));
  const displayResponses = responses.slice(0, 2);

  return (
    <>
      <Button 
        variant="ghost"
        size="sm" 
        className={`${className} ${iconOnly ? 'text-app-gray-400 hover:text-app-blue-600 h-7 w-7 p-0' : ''}`}
        style={!iconOnly ? {
          backgroundColor: appColor('shareButton'),
          color: appColor('shareButtonText'),
          border: `1.5px solid ${appColor('shareButton')}`,
          borderRadius: '12px',
          padding: '3px 10px',
          height: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '11px',
          fontWeight: 'bold',
        } : undefined}
        onClick={handleButtonClick}
        disabled={isSharing}
        data-testid="button-share"
      >
        <Share2 className={iconOnly ? 'h-4 w-4' : 'h-3 w-3'} />
        {!iconOnly && (isSharing ? tr("share.sharing") : tr("share.share"))}
      </Button>

      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent
          data-share-dialog
          className="max-w-md mx-auto p-0 overflow-hidden bg-transparent border-0 flex flex-col gap-0 [&>button:last-child]:hidden"
          style={{ maxHeight: "calc(100dvh - max(var(--safe-area-inset-top, 0px), env(safe-area-inset-top, 0px)) - max(var(--safe-area-inset-bottom, 0px), env(safe-area-inset-bottom, 0px)) - 16px)" }}
        >
          <DialogHeader className="sr-only">
            <DialogTitle>Share Preview</DialogTitle>
          </DialogHeader>

          {/* Big, always-reachable close button (the stock one sat under the status bar) */}
          <button
            type="button"
            onClick={() => setShowPreview(false)}
            className="rr-share-close"
            aria-label={tr("share.close")}
            data-testid="button-share-close"
          >
            <X className="h-5 w-5" />
          </button>

          <div ref={scrollRef} data-share-scroll className="flex-1 min-h-0 overflow-y-auto">
          <div 
            ref={cardRef}
            className="rounded-2xl overflow-hidden"
            style={{ 
              backgroundColor: palette.gold,
              padding: "16px"
            }}
          >
            <div className="bg-app-white rounded-2xl p-4 shadow-lg">
              <div className="flex items-center justify-center mb-3">
                <img
                  src={logoImage}
                  alt="Rude Box Reminders"
                  className="h-12 w-auto"
                  crossOrigin="anonymous"
                />
              </div>

              <div className="flex justify-center mb-3">
                <div className="h-16 w-16 rounded-full overflow-hidden border-2 border-reem-gold bg-reem-cream p-1">
                  <img
                    src={getRudyAvatarSrc(rudenessLevel)}
                    alt="Rudy"
                    className="w-full h-full object-contain"
                    crossOrigin="anonymous"
                  />
                </div>
              </div>

              <div className="text-center mb-3">
                <h2 className="text-lg font-bold text-app-gray-900 leading-tight">{reminderTitle}</h2>
                <Badge
                  className="mt-1 text-xs"
                  style={{
                    backgroundColor: rudenessColors[rudenessLevel] ?? palette.gold,
                    color: rudenessTextColors[rudenessLevel] ?? 'white',
                  }}
                >
                  Rudeness Level {rudenessLevel}
                </Badge>
              </div>

              <div className="space-y-3">
                {rudeMessage && (
                  <div className="p-3 rounded-lg bg-app-gray-50 border-l-4 border-app-gray-400">
                    <p className="text-sm font-medium text-app-gray-800">{rudeMessage}</p>
                  </div>
                )}

                {responses.length > 1 && (
                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-app-gray-500">Response Variations</Label>
                    {displayResponses.map((response: string, index: number) => (
                      <div 
                        key={index}
                        className="p-2 rounded-lg flex items-start justify-between bg-app-gray-50 border-l-4 border-app-gray-400"
                      >
                        <p className="text-xs text-app-gray-700 flex-1">{response}</p>
                        <Badge variant="outline" className="ml-2 text-tiny px-1.5 py-0">
                          {index + 1}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}

                {motivationalQuote && (
                  <div className="p-2 rounded-lg bg-app-blue-50 border-l-4 border-app-blue-500">
                    <p className="text-xs italic text-app-blue-800">{quoteForDisplay(motivationalQuote)}</p>
                  </div>
                )}

                <ItHitToggle
                  reminderId={reminder?.id}
                  hitConfirmed={reminder?.hitConfirmed}
                  hitAt={reminder?.hitAt}
                />

                {attachments && attachments.length > 0 && (
                  <div className="flex gap-1.5 overflow-x-auto">
                    {attachments.slice(0, 4).map((attachment: string, index: number) => {
                      const isImage = isImagePath(attachment);
                      const imageSrc = getImageSrc(attachment);
                      return (
                        <div key={index} className="flex-shrink-0 w-14 h-14 rounded border overflow-hidden">
                          {isImage ? (
                            <img src={imageSrc} alt={`Attachment ${index + 1}`} className="w-full h-full object-cover" crossOrigin="anonymous" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-app-gray-100 text-app-gray-500">
                              <span className="text-sm">📁</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {scheduledTime && (
                  <div className="flex items-center gap-1 text-xs text-app-gray-500">
                    <Clock className="h-3 w-3" />
                    <span>{scheduledTime}</span>
                  </div>
                )}
              </div>
              
              <p className="text-tiny text-app-gray-400 text-center mt-3 pt-2 border-t border-app-gray-100">
                rudeboxreminders.com
              </p>
            </div>
          </div>
          </div>

          <ScrollHint target={scrollRef} label={tr("share.scrollMore")} bottom={84} />

          <div className="p-4 bg-reem-gold shrink-0">
            <Button 
              onClick={handleShare} 
              disabled={isSharing || !imagesLoaded}
              className="w-full bg-reem-red hover:bg-reem-red-dark text-app-white"
            >
              <Share2 className="h-4 w-4 mr-2" />
              {isSharing ? "Sharing..." : !imagesLoaded ? "Loading..." : "Share Now"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
