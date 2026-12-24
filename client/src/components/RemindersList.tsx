import { useState, useRef, useEffect } from "react";
import { toZoned } from "@/lib/timeZone";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/authUtils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Trash2, Search, Clock } from "lucide-react";
import type { Reminder } from "@shared/schema";
import { cn } from "@/lib/utils";
import { ShareButton } from "./ShareButton";
import { useMobileNotifications } from "./MobileNotifications";
import { supportsNotifications } from "@/utils/platformDetection";
import { SwipeableReminderCard } from "./SwipeableReminderCard";
import { playCompletedSound, playNotAccomplishedSound } from "@/lib/soundEffects";
import { formatDate } from "@/i18n/dates";
import RoseSpinner from "@/components/RoseSpinner";
import { useNotificationContext } from "./NotificationProvider";

import { palette, appColor } from "@/lib/theme";
import { tr } from "@/i18n";
const rudenessLevelColors = {
  1: "bg-reem-cream-light text-reem-gold border border-reem-gold",
  2: "bg-reem-cream-light text-reem-gold border border-reem-gold",
  3: "bg-reem-cream-light text-reem-gold border border-reem-gold",
  4: "bg-reem-cream-light text-reem-gold border border-reem-gold",
  5: "bg-reem-cream-light text-reem-gold border border-reem-gold",
};

const rudenessLevelLabels = {
  1: "Sympathy",
  2: "Motivational",
  3: "Sarcastic",
  4: "Bold Mode",
  5: "Rude Mode",
};

const formatShortDate = (scheduledFor: string | Date) => {
  const date = typeof scheduledFor === "string" ? new Date(scheduledFor) : scheduledFor;
  const now = new Date();
  const isOverdue = date < now;
  const shown = toZoned(date); // clock time in the user's chosen zone
  const dateStr = formatDate(shown, "MMM d");
  const timeStr = formatDate(shown, "h:mm a");
  return isOverdue ? `${dateStr} • ${tr("manage.overdue")}` : `${dateStr} • ${timeStr}`;
};

interface RemindersListProps {
  onEvent?: (event: string) => void;
}

export default function RemindersList({ onEvent }: RemindersListProps = {}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<"upcoming" | "past">("past");
  const [searchTerm, setSearchTerm] = useState("");
  const overdueEventFiredRef = useRef(false);
  const [emojiToast, setEmojiToast] = useState<{ reminderId: string; type: 'did' | 'didnt'; x: number; y: number } | null>(null);
  const [showRudyTooltip, setShowRudyTooltip] = useState(() => !localStorage.getItem('manage_tooltip_seen'));
  const { cancelReminder: cancelNativeNotification } = useMobileNotifications();
  // Opens the full reminder popup (same one shown when the reminder first fires)
  const notificationContext = useNotificationContext();

  const { data: reminders = [], isLoading } = useQuery<Reminder[]>({
    queryKey: ["/api/reminders"],
    staleTime: 0,
    refetchOnMount: true,
  });

  // One-time Rudy tooltip — stays until user taps X (no auto-dismiss)

  // Fire manage_overdue once when overdue reminders are detected on load
  useEffect(() => {
    if (overdueEventFiredRef.current || !reminders.length) return;
    const now = new Date();
    const hasOverdue = (reminders as any[]).some(
      (r) => !r.completed && !r.notAccomplished && new Date(r.scheduledFor) < now
    );
    if (hasOverdue) {
      overdueEventFiredRef.current = true;
      onEvent?.("manage_overdue");
    }
  }, [reminders, onEvent]);

  const completeReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/reminders/${id}/complete`, { method: "PATCH" });
    },
    onSuccess: async (_, id) => {
      onEvent?.("manage_did_it");
      playCompletedSound();
      if (supportsNotifications()) {
        try { await cancelNativeNotification(id); } catch {}
      }
      toast({ title: tr("manage.reminderCompleted"), description: tr("manage.greatJobKeepUpThe") });
      queryClient.invalidateQueries({ queryKey: ["/api/reminders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({ title: tr("manage.unauthorized"), description: tr("manage.youAreLoggedOutLogging"), variant: "destructive" });
        setTimeout(() => setLocation("/login"), 500);
        return;
      }
      toast({ title: tr("manage.error"), description: tr("manage.failedToCompleteReminder"), variant: "destructive" });
    },
  });

  const deleteReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/api/reminders/${id}`, { method: "DELETE" });
      return id;
    },
    onSuccess: async (id) => {
      if (supportsNotifications()) {
        try { await cancelNativeNotification(id); } catch {}
      }
      toast({ title: tr("manage.deleted"), description: tr("manage.reminderHasBeenDeleted") });
      await queryClient.refetchQueries({ queryKey: ["/api/reminders"] });
      await queryClient.refetchQueries({ queryKey: ["/api/stats"] });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({ title: tr("manage.unauthorized"), description: tr("manage.youAreLoggedOutLogging"), variant: "destructive" });
        setTimeout(() => setLocation("/login"), 500);
        return;
      }
      toast({ title: tr("manage.error"), description: tr("manage.failedToDeleteReminder"), variant: "destructive" });
    },
  });

  const markNotAccomplishedMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/reminders/${id}/not-accomplished`, { method: "PATCH" });
    },
    onSuccess: async (_, id) => {
      onEvent?.("manage_didnt_do_it");
      playNotAccomplishedSound();
      if (supportsNotifications()) {
        try { await cancelNativeNotification(id); } catch {}
      }
      toast({ title: tr("manage.noted"), description: tr("manage.trackingWhatDidnTGet") });
      await queryClient.refetchQueries({ queryKey: ["/api/reminders"] });
      await queryClient.refetchQueries({ queryKey: ["/api/stats"] });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({ title: tr("manage.unauthorized"), description: tr("manage.youAreLoggedOutLogging"), variant: "destructive" });
        setTimeout(() => setLocation("/login"), 500);
        return;
      }
      toast({ title: tr("manage.error"), description: tr("manage.failedToMarkReminder"), variant: "destructive" });
    },
  });

  const now = new Date();
  const all = reminders as Reminder[];

  const upcoming = all.filter((r: Reminder) =>
    !r.completed && new Date(r.scheduledFor) >= now &&
    (r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
     r.originalMessage.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const past = all.filter((r: Reminder) => {
    const isUnloggedOverdue = !r.completed && !(r as any).notAccomplished && new Date(r.scheduledFor) < now;
    const loggedAt = (r as any).loggedAt ? new Date((r as any).loggedAt) : null;
    const isLoggedWithin24h = (r.completed || (r as any).notAccomplished) && loggedAt &&
      (now.getTime() - loggedAt.getTime()) < 24 * 60 * 60 * 1000;
    return isUnloggedOverdue || isLoggedWithin24h;
  }).filter((r: Reminder) =>
    r.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.originalMessage.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const displayed = tab === "upcoming" ? upcoming : past;

  if (isLoading) {
    return (
      <Card className="border border-app-list-card-border bg-app-list-card-bg">
        <CardContent className="p-12 text-center">
          <RoseSpinner size={36} className="mx-auto mb-4" />
          <p className="text-app-gray-500">{tr("manage.loadingYourReminders")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border border-app-list-card-border bg-app-list-card-bg">
      <CardHeader className="pb-2 pt-3 px-3">
        {/* Tab switcher */}
        <div className="flex rounded-xl border-2 border-reem-gold overflow-hidden mb-2">
          <button
            type="button"
            onClick={() => setTab("past")}
            className={`flex-1 py-1.5 text-xs font-semibold transition-all ${
              tab === "past"
                ? "bg-reem-gold text-reem-ink"
                : "bg-app-white text-reem-ink hover:bg-reem-cream-light"
            }`}
          >
            {tr("manage.past", { count: past.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab("upcoming")}
            className={`flex-1 py-1.5 text-xs font-semibold transition-all border-l border-reem-gold ${
              tab === "upcoming"
                ? "bg-reem-gold text-reem-ink"
                : "bg-app-white text-reem-ink hover:bg-reem-cream-light"
            }`}
          >
            {tr("manage.upcoming", { count: upcoming.length })}
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Input
            placeholder={tr("manage.searchReminders")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8 w-full border-2 h-8 text-xs bg-app-search-bg border-app-search-border focus-visible:border-app-search-focus"
          />
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-reem-gold h-3.5 w-3.5" />
        </div>
      </CardHeader>

      <CardContent className="px-3 pb-3 pt-0">
        {/* Permanent instruction label — always visible on Past tab */}
        {tab === 'past' && (
          <p style={{ fontSize: '12px', color: appColor('hintText'), fontStyle: 'italic', textAlign: 'left', marginBottom: '8px' }}>
            {tr("manage.tapAReminderToOpen")}
          </p>
        )}


        {/* One-time Rudy tooltip — only on first Reminder Bank tab visit */}
        {tab === 'past' && showRudyTooltip && (
          <div style={{
            background: appColor('tipBg'),
            border: `2px solid ${appColor('tipBorder')}`,
            borderRadius: '12px',
            padding: '10px 12px',
            fontSize: '11px',
            color: appColor('tipText'),
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '10px',
            position: 'relative',
          }}>
            <img src="/rudy/Rudy_leaning_2_transparent.png" alt={tr("manage.rudy")} style={{ width: 36, height: 36, mixBlendMode: 'multiply', flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{tr("manage.firstTimeHereTheEmoji")}</span>
            <button
              onClick={() => { localStorage.setItem('manage_tooltip_seen', 'true'); setShowRudyTooltip(false); }}
              style={{ position: 'absolute', top: 6, right: 8, background: 'none', border: 'none', fontSize: '14px', cursor: 'pointer', color: appColor('tipClose'), lineHeight: 1 }}
            >✕</button>
          </div>
        )}

        {displayed.length === 0 ? (
          <div className="text-center py-8">
            <Clock className="h-8 w-8 text-reem-gold opacity-40 mx-auto mb-2" />
            <p className="text-xs font-medium text-app-gray-500">
              {searchTerm
                ? tr("manage.noMatchingReminders")
                : tab === "upcoming"
                ? tr("manage.nothingScheduledYet")
                : tr("manage.noPastReminders")}
            </p>
          </div>
        ) : (
          <div
            className="space-y-2 overflow-y-auto pr-0.5 pl-1.5 pt-1.5" // a little room so the Wind Tunnel star can sit over the card corner
            style={{ maxHeight: "calc(100svh - 260px)", minHeight: "420px" }}
          >
            {displayed.map((reminder: Reminder) => {
              const isPast = new Date(reminder.scheduledFor) < now;
              const isLogged = reminder.completed || !!(reminder as any).notAccomplished;
              const loggedAt = (reminder as any).loggedAt ? new Date((reminder as any).loggedAt) : null;
              const clearTime = loggedAt ? new Date(loggedAt.getTime() + 24 * 60 * 60 * 1000) : null;
              const remainingMs = clearTime ? Math.max(0, clearTime.getTime() - now.getTime()) : 0;
              const hoursLeft = Math.floor(remainingMs / (60 * 60 * 1000));
              const minutesLeft = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
              const shareMessage = reminder.completed
                ? `I just crushed it! ✅ ${reminder.title} — tracked with Bold Box Reminders 🔥`
                : `Keeping it real — missed ${reminder.title} today. Tomorrow I'll do better 💪 — Bold Box Reminders`;
              return (
                <div key={reminder.id} className="relative">
                {/* Sent by you through the Wind Tunnel: a gold star over the card corner */}
                {(reminder as any).fromCreator && <span aria-hidden="true" className="rr-creator-star">★</span>}
                <SwipeableReminderCard
                  onDelete={() => {
                    if (isPast) {
                      if (isLogged && clearTime) {
                        toast({
                          title: tr("manage.keptFor24hAfterLogging"),
                          description: `Clears automatically in ${hoursLeft}h ${minutesLeft}m ⏱`,
                          duration: 3000,
                        });
                      } else {
                        toast({
                          title: tr("manage.pastRemindersAreKeptFor"),
                          description: tr("manage.logItAsDoneOr"),
                          duration: 3000,
                        });
                      }
                      return;
                    }
                    deleteReminderMutation.mutate(reminder.id);
                  }}
                  disabled={isPast || deleteReminderMutation.isPending}
                >
                  <Card
                    className={cn("border border-reem-gold w-full", isPast && !isLogged && "cursor-pointer active:bg-reem-cream-light")}
                    style={{ overflow: 'visible' }}
                    onClick={(e) => {
                      // Unlogged past reminders open the full original reminder popup.
                      // Ignore taps on the share / emoji / delete buttons.
                      if (!isPast || isLogged) return;
                      // Taps inside the Share preview (a pop-up rendered elsewhere on the page)
                      // still bubble up here in React — ignore anything not physically inside this card.
                      if (!(e.currentTarget as HTMLElement).contains(e.target as Node)) return;
                      if ((e.target as HTMLElement).closest("button, a")) return;
                      // Ignore the "ghost tap" that lands on the card while a pop-up is open or closing.
                      if (document.querySelector('[role="dialog"]')) return;
                      notificationContext?.showNotification(reminder);
                    }}
                    data-testid={`card-open-reminder-${reminder.id}`}
                  >
                    <CardContent className="p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        {/* Left: title + tag + date */}
                        <div className={cn(
                          "flex-1 min-w-0",
                          (reminder.completed || (reminder as any).notAccomplished) && "opacity-60"
                        )}>
                          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <span className="text-sm font-semibold text-app-gray-900 truncate max-w-[160px]">
                              {reminder.title}
                            </span>
                            <Badge className={`${rudenessLevelColors[reminder.rudenessLevel as keyof typeof rudenessLevelColors]} text-tiny px-1.5 py-0 font-medium flex-shrink-0`}>
                              {tr(`rudeness.l${reminder.rudenessLevel}`)}
                            </Badge>
                            {reminder.completed && (
                              <Badge variant="outline" className="bg-app-green-50 text-app-green-700 border-app-green-200 text-tiny px-1.5 py-0 flex-shrink-0">
                                {tr("manage.done")}
                              </Badge>
                            )}
                            {(reminder as any).notAccomplished && !reminder.completed && (
                              <Badge variant="outline" className="bg-app-gray-100 text-app-gray-500 border-app-gray-300 text-tiny px-1.5 py-0 flex-shrink-0">
                                {tr("manage.missed")}
                              </Badge>
                            )}
                          </div>
                          {(reminder as any).fromCreator && (
                            <div className="rr-creator-from text-caption-sm truncate">
                              {tr("creator.from", { name: (reminder as any).creatorLabel || tr("creator.team") })}
                            </div>
                          )}
                          <div className="flex items-center gap-1 text-caption-sm text-app-gray-400">
                            <Clock className="h-2.5 w-2.5 flex-shrink-0" />
                            <span>{formatShortDate(reminder.scheduledFor)}</span>
                          </div>
                          {isPast && isLogged && remainingMs > 0 && (
                            <div className="text-tiny text-app-gray-400 italic mt-0.5">
                              {tr("manage.clearsIn", { hours: hoursLeft, minutes: minutesLeft })}
                            </div>
                          )}
                        </div>

                        {/* Right: action buttons */}
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          {/* Share — all past reminders, status-specific text for logged ones */}
                          {isPast && (
                            <div className="[&_svg]:hidden [&_button]:!h-9 [&_button]:!px-3.5 [&_button]:!text-[13px] [&_button]:!rounded-xl">
                              <ShareButton
                                reminder={reminder}
                                message={isLogged ? shareMessage : undefined}
                                iconOnly={false}
                              />
                            </div>
                          )}

                          {/* Smiley/frown log buttons — only for unlogged past reminders */}
                          {isPast && !isLogged && (
                            <>
                              <button
                                type="button"
                                style={{ border: `2px solid ${appColor('didItBorder')}`, borderRadius: '12px', background: appColor('didIt'), display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                className="h-9 w-9 active:scale-95 hover:bg-app-green-100 transition-all text-xl leading-none"
                                onClick={(e) => {
                                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  setEmojiToast({ reminderId: reminder.id, type: 'did', x: rect.left + rect.width / 2, y: rect.top });
                                  setTimeout(() => setEmojiToast(null), 3000);
                                  completeReminderMutation.mutate(reminder.id);
                                }}
                                disabled={completeReminderMutation.isPending}
                                title={tr("manage.didIt")}
                                data-testid={`button-accomplish-${reminder.id}`}
                              >
                                😊
                              </button>
                              <button
                                type="button"
                                style={{ border: `2px solid ${appColor('missedItBorder')}`, borderRadius: '12px', background: appColor('missedIt'), display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                className="h-9 w-9 active:scale-95 hover:bg-app-red-100 transition-all text-xl leading-none"
                                onClick={(e) => {
                                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                  setEmojiToast({ reminderId: reminder.id, type: 'didnt', x: rect.left + rect.width / 2, y: rect.top });
                                  setTimeout(() => setEmojiToast(null), 3000);
                                  markNotAccomplishedMutation.mutate(reminder.id);
                                }}
                                disabled={markNotAccomplishedMutation.isPending}
                                title={tr("manage.didnTDoIt")}
                                data-testid={`button-not-accomplish-${reminder.id}`}
                              >
                                😞
                              </button>
                            </>
                          )}

                          {/* Delete button — active for future reminders, locked for past */}
                          {isPast ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-app-gray-300 hover:text-app-gray-400 hover:bg-app-gray-50"
                              onClick={() => {
                                if (isLogged && clearTime) {
                                  toast({
                                    title: tr("manage.keptFor24hAfterLogging"),
                                    description: `Clears automatically in ${hoursLeft}h ${minutesLeft}m ⏱`,
                                    duration: 3000,
                                  });
                                } else {
                                  toast({
                                    title: tr("manage.pastRemindersAreKeptFor"),
                                    description: tr("manage.logItAsDoneOr"),
                                    duration: 3000,
                                  });
                                }
                              }}
                              title={tr("manage.keptFor24HoursAfter")}
                              data-testid={`button-delete-${reminder.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-reem-red hover:text-reem-red hover:bg-app-red-50"
                              onClick={() => deleteReminderMutation.mutate(reminder.id)}
                              disabled={deleteReminderMutation.isPending}
                              title={tr("manage.deleteReminder")}
                              data-testid={`button-delete-${reminder.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </SwipeableReminderCard>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Fixed-position emoji toast — rendered outside all overflow:hidden ancestors */}
      {emojiToast && (
        <div
          style={{
            position: 'fixed',
            top: emojiToast.y - 44,
            left: emojiToast.x,
            transform: 'translateX(-50%)',
            whiteSpace: 'nowrap',
            backgroundColor: palette.charcoal,
            color: 'white',
            fontSize: '12px',
            borderRadius: '8px',
            padding: '6px 12px',
            zIndex: 9999,
            pointerEvents: 'none',
          }}
        >
          {emojiToast.type === 'did' ? tr("manage.itSDone") : tr("manage.iSlacked")}
        </div>
      )}
    </Card>
  );
}
