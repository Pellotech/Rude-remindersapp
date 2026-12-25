import { useState, useCallback, useRef, useEffect, useLayoutEffect } from "react";
import { zonedNow, fromZoned } from "@/lib/timeZone";
import { addDays, isSameDay } from "date-fns";
import { formatDate } from "@/i18n/dates";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import bookCoverLogo from '@assets/rr-icon-blonde.png';
import bookClosedImg from '@assets/book-closed.png';
import bookOpenImg from '@assets/book-open.png';

import { palette, appColor } from "@/lib/theme";
import { tr } from "@/i18n";
import { QuickPicks, ClockParts } from "./QuickPicks";
interface ScheduleResult {
  scheduledFor?: string;
  isMultiDay: boolean;
  selectedDays: string[];
  hasValidSchedule: boolean;
}

interface BookDatePickerProps {
  onScheduleChange: (result: ScheduleResult) => void;
  onDateEventFired?: (type: 'date_today' | 'date_tomorrow' | 'date_future') => void;
  /** 1-5. Milder than sarcastic (1-2) gets LOCKED IN, sarcastic and ruder (3-5) gets LET'S GET IT. */
  rudenessLevel?: number;
  /** Start with these picks already made (Mini layout puts a selection back after "Back"). */
  initial?: BookSelection | null;
  /** Told every time the picked days / hour / minute change. */
  onSelection?: (s: BookSelection) => void;
  /** Tapping the time = "that's the one" (Main puzzle: closes the When window). */
  onTimeConfirm?: () => void;
}

// the time picker under the book lives in QuickPicks.tsx (shared with the Quick screen)
export { TIME_STEP_KEY, TIME_STEP_EVENT, readTimeStep } from "./QuickPicks";

export interface BookSelection { dates: string[]; hour: number | null; minute: number; }

// Where the rubber stamp lands, by day-of-month. mt = overlap with the date (px, negative = over it), dx = sideways nudge, rot = tilt.
const STAMP_SPOTS = [
  { anchor: 'flow', mt: -16, dx: 0,   rot: -9 },   // under the date, tilted
  { anchor: 'flow', mt: -8,  dx: -8, rot: 0 },    // under the date, straight, nudged left
  { anchor: 'page', top: '64%', dx: 4, rot: -12 }, // dead centre, tilted
  { anchor: 'flow', mt: 6,   dx: 9,  rot: 10 },   // just below, nudged right
  { anchor: 'flow', mt: -24, dx: 0,   rot: 0 },    // over the weekday/month, straight
  { anchor: 'page', bottom: '4%', dx: -6, rot: 8 }, // low on the page
  { anchor: 'page', top: '72%', dx: 0, rot: 0 },   // middle-low, straight and square
] as const;

const DAY_NAMES = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];

const QUARTER_SLOTS = [
  { value: 0,  label: ":00" },
  { value: 15, label: ":15" },
  { value: 30, label: ":30" },
  { value: 45, label: ":45" },
];

/* ─── left fan layers (darkest → lightest, left-anchored) ─── */
const LEFT_FAN = [
  { left: 0,  bg: '#a88040' },
  { left: 4,  bg: '#b28848' },
  { left: 8,  bg: '#ba9052' },
  { left: 12, bg: '#c29860' },
  { left: 16, bg: '#caa26c' },
  { left: 20, bg: '#d0aa78' },
  { left: 24, bg: '#d6b484' },
  { left: 28, bg: '#dcbc90' },
];

/* ─── right fan layers (right-anchored, compressed to 1/3 spread) ─── */
const RIGHT_FAN = [
  { right: 0, bg: '#dcbc90' },
  { right: 1, bg: '#d6b484' },
  { right: 3, bg: '#d0aa78' },
  { right: 4, bg: '#caa26c' },
  { right: 5, bg: '#c29860' },
  { right: 7, bg: '#ba9052' },
  { right: 8, bg: '#FFFFFF' },
];

export function BookDatePicker({ onScheduleChange, onDateEventFired, rudenessLevel = 2, initial, onSelection, onTimeConfirm }: BookDatePickerProps) {
  // Picks to start with (only days still inside this week's 7 pages)
  const initRef = useRef<{ dates: Date[]; hour: number | null; minute: number; page: number } | null>(null);
  if (initRef.current === null) {
    const t0 = zonedNow();
    const wk = Array.from({ length: 7 }, (_, i) => addDays(t0, i));
    const ds = (initial?.dates ?? []).map((x) => new Date(x)).filter((d) => wk.some((w) => isSameDay(w, d)));
    const page = ds.length ? wk.findIndex((w) => isSameDay(w, ds[0])) + 1 : 0;
    initRef.current = { dates: ds, hour: ds.length ? initial?.hour ?? null : null, minute: ds.length ? initial?.minute ?? 0 : 0, page };
  }
  const init = initRef.current;
  const isTablet = typeof window !== 'undefined' && window.innerWidth >= 768;
  // The closed cover and the open spread are the same book: same height, the open one is two pages wide.
  const BK = 1.2 * 0.93;  // the book: 20% bigger (Dec 24), then 7% back down
  const BKF = 1.2 * 0.88; // the words and numbers on it: 12% smaller than the 20% bump
  const BOOK_H = Math.round((isTablet ? 260 : 176) * BK);
  /* ─── navigation state ───────────────────────────────────────────────── */
  const [currentIdx, setCurrentIdx]       = useState(init.page);
  const [displayIdx, setDisplayIdx]       = useState(init.page);
  const [isExiting, setIsExiting]         = useState(false);
  const [animDir, setAnimDir]             = useState<'forward' | 'backward'>('forward');
  const [bookOpen, setBookOpen]           = useState(init.page > 0);
  const [closedExiting, setClosedExiting] = useState(false);

  /* ─── one-time-per-session swipe hints ─────────────────────────────── */
  /* Both start hidden, then appear after a delay so intros / loaders /
     splash overlays have time to settle before the hint plays. */
  const [showSwipeHand, setShowSwipeHand] = useState(false);
  const [showSwipeLabel, setShowSwipeLabel] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem('book_swipe_shown') === 'true') return;
    // Wait for intros to settle, then play the sweep animation
    const startTimer = setTimeout(() => setShowSwipeHand(true), 2000);
    // 3 sweeps × 1.6s = 4.8s of animation; +200ms buffer before clearing
    const endTimer = setTimeout(() => {
      setShowSwipeHand(false);
      sessionStorage.setItem('book_swipe_shown', 'true');
    }, 2000 + 4800 + 200);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
    };
  }, []);

  useEffect(() => {
    if (sessionStorage.getItem('book_label_shown') === 'true') return;
    const startTimer = setTimeout(() => setShowSwipeLabel(true), 2000);
    const endTimer = setTimeout(() => {
      setShowSwipeLabel(false);
      sessionStorage.setItem('book_label_shown', 'true');
    }, 2000 + 6000);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
    };
  }, []);

  /* ─── selection state ────────────────────────────────────────────────── */
  const [selectedDates, setSelectedDates] = useState<Date[]>(init.dates);
  const [selectedHour, setSelectedHour]   = useState<number | null>(init.hour);
  const [holdIdx, setHoldIdx] = useState<number | null>(null); // the strip day being held (ring fills)
  const [needDay, setNeedDay] = useState(0);
  // the shake only lasts while it plays: windows stay mounted (hidden), and a class left on would replay
  // the wiggle every time the window is shown again
  const [shakeOn, setShakeOn] = useState(false);
  useEffect(() => { if (!needDay) return; setShakeOn(true); const t = setTimeout(() => setShakeOn(false), 500); return () => clearTimeout(t); }, [needDay]); // Done was tapped with a time but no day: shake the strip (counts up to replay it)
  const stripTimer = useRef<ReturnType<typeof setTimeout>>();
  const stripPress = useRef({ x: 0, held: false, moved: false });
  const lastStripTap = useRef({ idx: 0, t: 0 });
  useEffect(() => () => clearTimeout(stripTimer.current), []);

  const [selectedMinute, setSelectedMinute] = useState(init.minute);
  useEffect(() => {
    onSelection?.({ dates: selectedDates.map((d) => d.toISOString()), hour: selectedHour, minute: selectedMinute });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDates, selectedHour, selectedMinute]);
  // hours and minutes share one row: the one being picked gets the room, the other folds to a small chip
  const [timeFocus, setTimeFocus] = useState<'hour' | 'minute'>('hour');

  /* ─── refs ───────────────────────────────────────────────────────────── */
  const isAnimating  = useRef(false);
  const navTimer     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openKey      = useRef(0);
  const touchStartX  = useRef<number | null>(null);
  const mouseStartX  = useRef<number | null>(null);
  const direction    = useRef<'forward' | 'back'>('forward');
  const hourRowRef   = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (timeFocus !== 'hour' || selectedHour === null) return;
    const id = requestAnimationFrame(() => {
      const row = hourRowRef.current;
      const el = row?.querySelector<HTMLElement>(`[data-hour="${selectedHour}"]`);
      if (row && el) row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2;
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeFocus]);

  // ── stamp placement: measured, so it always stays on the page whatever the text size ──
  const pageRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [stampTop, setStampTop] = useState<number | null>(null);
  const stampW = Math.round((isTablet ? 96 : 72) * BK);   // the stamp keeps this size at any text size
  const stampH = stampW * 0.5;
  useLayoutEffect(() => {
    const page = pageRef.current, c = contentRef.current;
    if (!page || !c) return;
    const calc = () => {
      const k = isTablet ? 1.3 : 1;
      const pageH = page.clientHeight;
      const dayN = pages[displayIdx - 1] ? pages[displayIdx - 1].getDate() : 0;
      const sp: any = STAMP_SPOTS[dayN % STAMP_SPOTS.length];
      let top: number;
      if (sp.anchor === 'flow') top = c.offsetTop + c.offsetHeight + sp.mt * k;
      else if (sp.top) top = pageH * (parseFloat(sp.top) / 100) - stampH / 2;
      else top = pageH * (1 - parseFloat(sp.bottom) / 100) - stampH;
      // keep the whole stamp (including its tilt) inside the page
      const rad = Math.abs(sp.rot) * Math.PI / 180;
      const rh = stampW * Math.sin(rad) + stampH * Math.cos(rad); // height once tilted
      const pad = (rh - stampH) / 2;
      top = Math.min(Math.max(top, 4 + pad), pageH - stampH - 10 - pad);
      setStampTop(Math.round(top));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(page);
    ro.observe(c);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayIdx, bookOpen, isTablet]);

  const today = zonedNow(); // "today" in the user's time zone
  const pages = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  // several days with today among them, and the chosen time already gone today → today is skipped
  const skipToday = (() => {
    if (selectedDates.length < 2 || selectedHour === null || !selectedDates.some(d => isSameDay(d, today))) return false;
    const t = new Date(today); t.setHours(selectedHour, selectedMinute, 0, 0);
    return t.getTime() <= zonedNow().getTime();
  })();

  /* ─── schedule-change emitter (UNCHANGED) ───────────────────────────── */
  const fireChange = useCallback(
    (dates: Date[], hour: number | null, minute: number) => {
      if (dates.length === 0) {
        onScheduleChange({ scheduledFor: undefined, isMultiDay: false, selectedDays: [], hasValidSchedule: false });
        return;
      }
      if (hour === null) {
        onScheduleChange({
          scheduledFor: undefined,
          isMultiDay: dates.length > 1,
          selectedDays: dates.map(d => DAY_NAMES[d.getDay()]),
          hasValidSchedule: false,
        });
        return;
      }
      if (dates.length === 1) {
        const dt = new Date(dates[0]);
        dt.setHours(hour, minute, 0, 0);
        onScheduleChange({ scheduledFor: fromZoned(dt).toISOString(), isMultiDay: false, selectedDays: [], hasValidSchedule: true });
      } else {
        // Several days: if today is one of them and the time has already gone today, today is skipped
        // (Dec 24) rather than quietly moved to next week. Shown crossed out under the book.
        const nowT = zonedNow().getTime();
        const ahead = dates.filter((d) => { const t = new Date(d); t.setHours(hour, minute, 0, 0); return t.getTime() > nowT; });
        if (ahead.length === 0) {
          onScheduleChange({ scheduledFor: undefined, isMultiDay: true, selectedDays: dates.map(d => DAY_NAMES[d.getDay()]), hasValidSchedule: false });
          return;
        }
        if (ahead.length === 1) {
          const dt = new Date(ahead[0]);
          dt.setHours(hour, minute, 0, 0);
          onScheduleChange({ scheduledFor: fromZoned(dt).toISOString(), isMultiDay: false, selectedDays: [], hasValidSchedule: true });
          return;
        }
        dates = [...ahead].sort((a, b) => a.getTime() - b.getTime());
        // For multi-day, pass a time reference using the first selected date + chosen hour/minute
        const timeRef = new Date(dates[0]);
        timeRef.setHours(hour, minute, 0, 0);
        onScheduleChange({
          scheduledFor: fromZoned(timeRef).toISOString(),
          isMultiDay: true,
          selectedDays: dates.map(d => DAY_NAMES[d.getDay()]),
          hasValidSchedule: true,
        });
      }
    },
    [onScheduleChange],
  );

  /* ─── time slots (UNCHANGED) ─────────────────────────────────────────── */
  const generateTimeSlots = () => {
    const now = zonedNow();
    const onlyTodaySelected = selectedDates.length === 1 && isSameDay(selectedDates[0], now);
    if (onlyTodaySelected) {
      const cur = now.getHours();
      return Array.from({ length: 23 - cur }, (_, i) => {
        const h = cur + 1 + i;
        return {
          value: h,
          display: h === 12 ? "12:00 PM" : h > 12 ? `${h - 12}:00 PM` : `${h}:00 AM`,
        };
      });
    }
    return Array.from({ length: 24 }, (_, i) => ({
      value: i,
      display: i === 0 ? "12:00 AM" : i === 12 ? "12:00 PM" : i > 12 ? `${i - 12}:00 PM` : `${i}:00 AM`,
    }));
  };

  const isTimeInPast = (hour: number, minute = 0) => {
    // one stamped day → that day; nothing stamped or several days → never (several: today gets skipped)
    const day = selectedDates.length === 1 ? selectedDates[0] : undefined;
    if (!day) return false;
    const now = zonedNow();
    if (!isSameDay(day, now)) return false;
    const slot = new Date(day);
    slot.setHours(hour, minute, 0, 0);
    return slot < now;
  };

  /* When the hour row opens (or the day changes) start it at a useful hour, not 12 AM:
     8 AM, or the first hour still ahead if that's later. Earlier hours are a scroll away. */
  const firstDayKey = selectedDates.length > 0 ? [...selectedDates].sort((a, b) => a.getTime() - b.getTime())[0].toDateString() : '';
  useEffect(() => {
    if (!firstDayKey) return;
    const raf = requestAnimationFrame(() => {
      const row = hourRowRef.current;
      if (!row) return;
      let target = 8;
      for (let h = 0; h < 24; h++) {
        if (!isTimeInPast(h)) { target = Math.max(8, h); break; }
      }
      if (selectedHour !== null) target = selectedHour;
      const btn = row.querySelector<HTMLElement>(`[data-hour="${target}"]`);
      if (btn) row.scrollLeft = Math.max(0, btn.offsetLeft - row.offsetLeft);
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDayKey]);

  /* ─── selection helpers ───────────────────────────────────────────────── */
  const getPageDate      = (idx: number) => pages[idx - 1];
  const isPageSelected   = (idx: number) => idx > 0 && selectedDates.some(d => isSameDay(d, getPageDate(idx)));
  const currentDisplaySelected = isPageSelected(displayIdx);

  /* ─── navigate ────────────────────────────────────────────────────────── */
  // Turning pages never drops a tap (Dec 24): a tap that comes in while a page is still turning finishes that turn
  // at once and goes straight to the new day, and a turn can never be left half-way (which showed blank pages).
  const releaseTimer = useRef<ReturnType<typeof setTimeout>>();
  const openTimer = useRef<ReturnType<typeof setTimeout>>();
  const pendingIdx = useRef<number | null>(null);
  const navigate = (newIdx: number) => {
    if (newIdx < 0 || newIdx > 7 || newIdx === currentIdx) return;

    // the cover is still opening: remember where to go once it's open
    if (openTimer.current && !bookOpen) { pendingIdx.current = newIdx; return; }

    // a page is still turning: finish it now and jump to the new day without another turn
    if (isAnimating.current && bookOpen && newIdx >= 1) {
      if (navTimer.current) clearTimeout(navTimer.current);
      clearTimeout(releaseTimer.current);
      setIsExiting(false);
      setCurrentIdx(newIdx);
      setDisplayIdx(newIdx);
      isAnimating.current = false;
      return;
    }
    if (isAnimating.current) return;
    isAnimating.current = true;

    /* First open: closed → open */
    if (!bookOpen && newIdx >= 1) {
      setClosedExiting(true);
      openTimer.current = setTimeout(() => {
        openTimer.current = undefined;
        const target = pendingIdx.current ?? newIdx;
        pendingIdx.current = null;
        openKey.current += 1;
        setCurrentIdx(target);
        setDisplayIdx(target);
        setBookOpen(true);
        setClosedExiting(false);
        releaseTimer.current = setTimeout(() => { isAnimating.current = false; }, 350);
      }, 200);
      return;
    }

    /* Close: open → cover page */
    if (bookOpen && newIdx === 0) {
      setAnimDir('backward');
      setIsExiting(true);
      setCurrentIdx(0);
      navTimer.current = setTimeout(() => {
        setBookOpen(false);
        setDisplayIdx(0);
        setIsExiting(false);
        releaseTimer.current = setTimeout(() => { isAnimating.current = false; }, 350);
      }, 240);
      return;
    }

    /* Page-to-page (already open) */
    if (navTimer.current) clearTimeout(navTimer.current);
    setAnimDir(newIdx > currentIdx ? 'forward' : 'backward');
    setIsExiting(true);
    setCurrentIdx(newIdx);
    navTimer.current = setTimeout(() => {
      setDisplayIdx(newIdx);
      setIsExiting(false);
      releaseTimer.current = setTimeout(() => { isAnimating.current = false; }, 260);
    }, 250);
  };
  // safety net: if a page ever stays mid-turn (or the page shown doesn't match the day picked), put it right
  useEffect(() => {
    const t = setTimeout(() => {
      if (isExiting) setIsExiting(false);
      if (bookOpen && currentIdx >= 1 && displayIdx !== currentIdx) setDisplayIdx(currentIdx);
      isAnimating.current = false;
    }, 900);
    return () => clearTimeout(t);
  }, [isExiting, displayIdx, currentIdx, bookOpen]);
  useEffect(() => () => { clearTimeout(releaseTimer.current); clearTimeout(openTimer.current); if (navTimer.current) clearTimeout(navTimer.current); }, []);

  /* ─── clear all ──────────────────────────────────────────────────────── */
  const handleClear = () => {
    setSelectedDates([]);
    setSelectedHour(null);
    setSelectedMinute(0);
    onScheduleChange({ scheduledFor: undefined, isMultiDay: false, selectedDays: [], hasValidSchedule: false });
    if (bookOpen) navigate(0);
  };

  /* ─── select / deselect ───────────────────────────────────────────────── */
  /* stamp / un-stamp a day (page 1-7): hold it in the week strip, or double-tap the open book */
  const toggleDay = (idx: number) => {
    if (idx < 1 || idx > 7) return;
    const pageDate = getPageDate(idx);
    const already  = selectedDates.some(d => isSameDay(d, pageDate));
    if (already) {
      const newDates = selectedDates.filter(d => !isSameDay(d, pageDate));
      setSelectedDates(newDates);
      fireChange(newDates, selectedHour, selectedMinute);
    } else {
      const newDates = [...selectedDates, pageDate];
      setSelectedDates(newDates);
      fireChange(newDates, selectedHour, selectedMinute);
      const now      = zonedNow();
      const tomorrow = addDays(today, 1);
      if      (isSameDay(pageDate, now))      onDateEventFired?.('date_today');
      else if (isSameDay(pageDate, tomorrow)) onDateEventFired?.('date_tomorrow');
      else                                    onDateEventFired?.('date_future');
    }
  };
  const goTo = (idx: number) => {
    if (idx === currentIdx) return;
    direction.current = idx > currentIdx ? 'forward' : 'back';
    navigate(idx);
  };
  // the intro tour stamps / clears through these (it can't hold a finger down)
  useEffect(() => {
    const stamp = (e: Event) => { const i = Number((e as CustomEvent).detail) || currentIdx; if (!isPageSelected(i)) toggleDay(i); };
    const clear = () => handleClear();
    // the tour "holds" a day: the ring fills for 1 s, then it's stamped
    const holdDemo = (e: Event) => {
      const i = Number((e as CustomEvent).detail) || currentIdx;
      setHoldIdx(i);
      setTimeout(() => { setHoldIdx(null); if (!isPageSelected(i)) { goTo(i); toggleDay(i); } }, 1000);
    };
    window.addEventListener("rr-book-stamp", stamp);
    const needADay = () => setNeedDay((n) => n + 1);
    window.addEventListener("rr-book-need-day", needADay);
    window.addEventListener("rr-book-clear", clear);
    window.addEventListener("rr-book-hold-demo", holdDemo);
    return () => { window.removeEventListener("rr-book-stamp", stamp); window.removeEventListener("rr-book-clear", clear); window.removeEventListener("rr-book-hold-demo", holdDemo); window.removeEventListener("rr-book-need-day", needADay); };
  });

  /* ─── time pickers (UNCHANGED) ────────────────────────────────────────── */
  const handleHourSelect = (hour: number) => {
    setSelectedHour(hour);
    setTimeFocus('minute');
    fireChange(selectedDates, hour, selectedMinute);
  };
  const handleMinuteSelect = (minute: number) => {
    setSelectedMinute(minute);
    if (selectedHour !== null) fireChange(selectedDates, selectedHour, minute);
  };

  /* ─── swipe handlers ──────────────────────────────────────────────────── */
  const onTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const lastTap = useRef(0), lastTouch = useRef(0);
  const bookTap = () => {
    const now = Date.now();
    if (!bookOpen || currentIdx === 0) { lastTap.current = 0; navigate(1); return; } // tap the cover: it opens
    if (now - lastTap.current < 320) { lastTap.current = 0; toggleDay(displayIdx); } // double-tap: stamp
    else lastTap.current = now;
  };
  const onTouchEnd   = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    lastTouch.current = Date.now();
    if (Math.abs(dx) < 10) { bookTap(); return; }
    if (Math.abs(dx) > 35) {
      direction.current = dx < 0 ? 'forward' : 'back';
      navigate(dx < 0 ? currentIdx + 1 : currentIdx - 1);
    }
  };
  const onMouseDown  = (e: React.MouseEvent) => { mouseStartX.current = e.clientX; };
  const onMouseUp    = (e: React.MouseEvent) => {
    if (mouseStartX.current === null) return;
    const dx = e.clientX - mouseStartX.current;
    mouseStartX.current = null;
    if (Date.now() - lastTouch.current < 800) return; // the phone's copy of a touch, already handled
    if (Math.abs(dx) < 10) { bookTap(); return; }
    if (Math.abs(dx) > 35) {
      direction.current = dx < 0 ? 'forward' : 'back';
      navigate(dx < 0 ? currentIdx + 1 : currentIdx - 1);
    }
  };

  /* ─── helpers ─────────────────────────────────────────────────────────── */
  const chipLabel = (d: Date) => `${formatDate(d, 'EEE')} ${formatDate(d, 'd')}`;

  /* ghost page (left section of open book) */
  const ghostPage = displayIdx >= 2 ? getPageDate(displayIdx - 1) : null;

  /* ─── render ──────────────────────────────────────────────────────────── */
  return (
    <div style={{ overflow: 'hidden' }} className="space-y-3" dir="ltr">

      {/* ── keyframes ─────────────────────────────────────────────────── */}
      <style>{`
        @keyframes bookOpenIn {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes enterFromRight {
          from { opacity: 0; transform: translateX(18px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes enterFromLeft {
          from { opacity: 0; transform: translateX(-18px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes chipIn {
          from { transform: scale(0.7); opacity: 0; }
          to   { transform: scale(1);   opacity: 1; }
        }
        @keyframes scribble { to { stroke-dashoffset: 0; } }
        @keyframes stampThump { 0% { opacity: 0; transform: rotate(var(--stamp-rot)) scale(1.7); } 100% { opacity: 1; transform: rotate(var(--stamp-rot)) scale(1); } }
        @keyframes swipeNudge {
          0%,100% { opacity: 0.5; transform: translateX(0); }
          50%      { opacity: 1;   transform: translateX(4px); }
        }
        @keyframes swipeHand {
          0%   { transform: translateX(0)  scale(1);    opacity: 0.6; }
          30%  { transform: translateX(8px) scale(1.1); opacity: 1;   }
          60%  { transform: translateX(0)  scale(1);    opacity: 0.6; }
          100% { transform: translateX(0)  scale(1);    opacity: 0.6; }
        }
        @keyframes sweepAcross {
          0%   { left: 85%;  opacity: 0; }
          15%  { opacity: 1; }
          85%  { opacity: 1; }
          100% { left: 5%;   opacity: 0; }
        }
      `}</style>

      {/* ── OUTER CREAM WRAPPER ───────────────────────────────────────── */}
      <div style={{
        background: appColor('bookFrame'),
        border: `1.5px solid ${appColor('bookFrameBorder')}`,
        borderRadius: 14,
        padding: '0 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>

        {/* ══ CLOSED STATE ══════════════════════════════════════════════ */}
        {!bookOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', position: 'relative' }}>
            {/* Closed book: real photo, logo + title printed on the cover */}
            <div
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              onMouseDown={onMouseDown}
              onMouseUp={onMouseUp}
              style={{
                position: 'relative',
                height: BOOK_H,
                aspectRatio: '238 / 360',
                transform: closedExiting ? 'scale(0.95)' : 'scale(1)',
                opacity: closedExiting ? 0 : 1,
                transition: 'transform 0.2s ease, opacity 0.2s ease',
                cursor: 'grab',
                filter: 'drop-shadow(5px 7px 9px rgba(0,0,0,0.35))',
                margin: '6px 0',
              }}>
              <img src={bookClosedImg} alt="" draggable={false}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', userSelect: 'none' }} />
              {/* Cover print: blonde-lettered logo so it reads on the brown cloth */}
              <div style={{
                position: 'absolute', left: '13%', right: '5%', top: 0, bottom: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
              }}>
                <img src={bookCoverLogo} alt="Bold Box Reminders" draggable={false}
                  style={{ width: Math.round((isTablet ? 76 : 60) * BK), height: 'auto', objectFit: 'contain', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))' }} />
              </div>
              {/* Swipe nudge arrow */}
              <div style={{
                position: 'absolute', bottom: 10, right: 12,
                display: 'flex', gap: 2, alignItems: 'center',
                animation: 'swipeNudge 2.2s ease-in-out infinite', zIndex: 2, pointerEvents: 'none',
              }}>
                {[0, 1, 2].map(i => (
                  <div key={i} style={{
                    width: 4, height: 4,
                    borderRight: '1.5px solid rgba(201,160,99,0.7)',
                    borderTop: '1.5px solid rgba(201,160,99,0.7)',
                    transform: 'rotate(45deg)', opacity: 1 - i * 0.25,
                  }} />
                ))}
              </div>
              {/* One-time-per-session sweeping hand */}
              {showSwipeHand && (
                <div style={{
                  position: 'absolute', top: '50%', left: 0, transform: 'translateY(-50%)',
                  fontSize: 20, zIndex: 9, pointerEvents: 'none',
                  animation: 'sweepAcross 1.6s ease-in-out 3 forwards',
                }}>👆</div>
              )}
            </div>

            {/* One-time-per-session "swipe to open" label —
                parallel to the book, sitting in the right gutter at the bottom. */}
            {showSwipeLabel && (
              <div style={{
                position: 'absolute',
                right: 8,
                bottom: 4,
                color: 'rgba(201,160,99,0.85)',
                fontSize: 9,
                fontWeight: 500,
                letterSpacing: '0.08em',
                fontFamily: 'sans-serif',
                transition: 'opacity 0.5s ease',
                opacity: showSwipeLabel ? 1 : 0,
                pointerEvents: 'none',
              }}>{tr("book.swipeToOpen")}</div>
            )}

          </div>
        )}

        {/* ══ OPEN STATE: real open-book photo, dates written on the pages ═══ */}
        {bookOpen && (
          <div style={{ display: 'flex', justifyContent: 'center', width: '100%', padding: '6px 0' }}>
          <div
            key={`open-${openKey.current}`}
            style={{
              position: 'relative',
              height: BOOK_H,
              aspectRatio: '476 / 360',
              animation: 'bookOpenIn 0.3s ease both',
              filter: 'drop-shadow(5px 7px 9px rgba(0,0,0,0.35))',
              perspective: 1200,
            }}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            onMouseDown={onMouseDown}
            onMouseUp={onMouseUp}
          >
            <img src={bookOpenImg} alt="" draggable={false}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', userSelect: 'none' }} />

            {/* Left page: faint previous day; turns back when you go to an earlier day */}
            <div style={{
              position: 'absolute', left: '8%', width: '38%', top: '7%', height: '86%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transformOrigin: 'right center', transformStyle: 'preserve-3d', backfaceVisibility: 'hidden',
              background: isExiting && direction.current === 'back' ? 'linear-gradient(90deg, #e6d3a2, #f0e2b8)' : 'transparent',
              ...(isExiting && direction.current === 'back'
                ? { transform: 'rotateY(180deg)', transition: 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)' }
                : { transform: 'rotateY(0deg)', transition: 'none' }),
            }}>
              {ghostPage && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: Math.round((isTablet ? 44 : 30) * BKF), fontWeight: 500, color: 'rgba(50,20,5,0.28)', lineHeight: 1 }}>
                    {formatDate(ghostPage, 'd')}
                  </div>
                  <div style={{ fontSize: Math.round((isTablet ? 13 : 10) * BKF), color: 'rgba(50,20,5,0.25)', marginTop: 2 }}>
                    {formatDate(ghostPage, 'EEE')}
                  </div>
                </div>
              )}
              {/* Several days picked: a sticky note on the left page, on the days they chose, says the hour is shared */}
              {selectedDates.length > 1 && isPageSelected(displayIdx) && (
                <div className="rr-sticky" style={{ ['--sn-fs' as any]: isTablet ? '18px' : '13px', ['--sn-w' as any]: isTablet ? '6.2em' : '5.65em' }}>
                  <span style={{ position: 'relative' }}>{tr("book.sameTime")}</span>
                </div>
              )}
            </div>

            {/* Right page: the chosen day; turns forward when you go to a later day */}
            <div ref={pageRef} style={{
              position: 'absolute', left: '52%', width: '42%', top: '7%', height: '86%',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: 4, paddingTop: isTablet ? 16 : 9, /* 3 mm higher (Dec 24), room for the time at the bottom */
              transformOrigin: 'left center', transformStyle: 'preserve-3d', backfaceVisibility: 'hidden',
              background: isExiting && direction.current === 'forward' ? 'linear-gradient(90deg, #e6d3a2, #f0e2b8)' : 'transparent',
              ...(isExiting && direction.current === 'forward'
                ? { transform: 'rotateY(-180deg)', transition: 'transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)' }
                : { transform: 'rotateY(0deg)', transition: 'none' }),
            }}>
              {/* Today badge */}
              {displayIdx === 1 && (
                <div style={{
                  position: 'absolute', top: 4, left: '50%', transform: 'translateX(-50%)', zIndex: 8,
                  background: '#FEF9C3', color: palette.brown, fontSize: 11, fontWeight: 600,
                  padding: '2px 8px', borderRadius: 20, whiteSpace: 'nowrap',
                }}>{tr("book.today")}</div>
              )}

              <div ref={contentRef} key={`content-${displayIdx}`} style={{ position: 'relative', zIndex: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <div style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic', fontSize: Math.round((isTablet ? 76 : 50) * BKF), fontWeight: 400, lineHeight: 1, color: palette.charcoal }}>
                  {getPageDate(displayIdx) ? formatDate(getPageDate(displayIdx)!, 'd') : ''}
                </div>
                <div style={{
                  fontSize: Math.round((isTablet ? 20 : 13) * BKF),
                  color: '#3d2010',
                }}>
                  {getPageDate(displayIdx) ? formatDate(getPageDate(displayIdx)!, 'EEEE') : ''}
                </div>
                <div style={{ fontSize: Math.round((isTablet ? 16 : 11) * BKF), fontWeight: 600, color: '#8a5a1a' }}>
                  {getPageDate(displayIdx) ? formatDate(getPageDate(displayIdx)!, 'MMM') : ''}
                </div>
              </div>

              {/* Rubber stamp — the date sits at the top of the page; the stamp lands below it, overlapping the
                  bottom of the date a little. The spot changes from day to day (7 spots), like a real stamp. */}
              {/* the time picked, near the bottom of the page (2 mm up), so it's clear what Done will lock in */}
              {selectedHour !== null && (
                <div className="rr-page-time" style={{ fontSize: isTablet ? 25 : 19 }}>
                  <ClockParts m={selectedHour * 60 + selectedMinute} />
                </div>
              )}
              {isPageSelected(displayIdx) && (() => {
                const locked = rudenessLevel < 3;
                const w = stampW;
                const dayN = getPageDate(displayIdx).getDate();
                const k = isTablet ? 1.3 : 1;
                const sp: any = STAMP_SPOTS[dayN % STAMP_SPOTS.length];
                const box: React.CSSProperties = { position: 'absolute', top: stampTop ?? 60, left: sp.dx * k, right: -sp.dx * k };
                return (
                  <div style={{ ...box, zIndex: 7, display: 'flex', justifyContent: 'center', pointerEvents: 'none', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                    <svg
                      key={`stamp-${displayIdx}-${locked}`}
                      width={w} height={w * 0.5} viewBox="0 0 90 45"
                      style={{ display: 'block', pointerEvents: 'none', transformOrigin: 'center', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', animation: 'stampThump 0.28s cubic-bezier(.2,1.4,.4,1) both', ['--stamp-rot' as any]: `${sp.rot}deg` }}
                    >
                      <rect x="2" y="2" width="86" height="41" rx="3" fill="none" style={{ stroke: appColor("stamp") }} strokeWidth="2.4" opacity="0.88" />
                      <rect x="6.5" y="6.5" width="77" height="32" rx="2" fill="none" style={{ stroke: appColor("stamp") }} strokeWidth="0.9" opacity="0.88" />
                      {locked ? (
                        <>
                          <text x="45" y="21" textAnchor="middle" fontSize="11.5" fontWeight="500" style={{ fill: appColor("stamp") }} letterSpacing="1.6" fontFamily="Georgia, serif" opacity="0.9">LOCKED</text>
                          <text x="45" y="34" textAnchor="middle" fontSize="11.5" fontWeight="500" style={{ fill: appColor("stamp") }} letterSpacing="1.6" fontFamily="Georgia, serif" opacity="0.9">IN</text>
                        </>
                      ) : (
                        <>
                          <text x="45" y="21" textAnchor="middle" fontSize="11" fontWeight="500" style={{ fill: appColor("stamp") }} letterSpacing="1.2" fontFamily="Georgia, serif" opacity="0.9">LET&apos;S</text>
                          <text x="45" y="34" textAnchor="middle" fontSize="11" fontWeight="500" style={{ fill: appColor("stamp") }} letterSpacing="1.2" fontFamily="Georgia, serif" opacity="0.9">GET IT</text>
                        </>
                      )}
                    </svg>
                  </div>
                );
              })()}
            </div>
          </div>
          </div>
        )}
      </div>

      {/* ── WEEK STRIP (Dec 24): tap a day = flip to it · double-tap it = stamp / un-stamp it · hold it 1 s = stamp / un-stamp it ·
           double-tap the book = stamp the page. No Select button, no date bubbles; Clear all is on the time card. ── */}
      <div key={needDay} className={cn("rr-week", shakeOn && selectedDates.length === 0 && "rr-week-shake")} role="listbox" aria-multiselectable="true" aria-label={String(tr("layout.when"))}>
        {pages.map((d, k) => {
          const idx = k + 1;
          const sel = selectedDates.some((x) => isSameDay(x, d));
          const skip = sel && skipToday && isSameDay(d, today);
          return (
            <button key={idx} type="button" role="option" aria-selected={sel} data-tour={`week-${idx}`}
              className={cn("rr-week-day", currentIdx === idx && "rr-week-cur", sel && "rr-week-sel", holdIdx === idx && "rr-week-holding", skip && "rr-week-skip")}
              onPointerDown={(e) => { stripPress.current = { x: e.clientX, held: false, moved: false }; clearTimeout(stripTimer.current); setHoldIdx(idx);
                stripTimer.current = setTimeout(() => { stripPress.current.held = true; setHoldIdx(null); goTo(idx); toggleDay(idx); }, 1000); }}
              onPointerMove={(e) => { if (Math.abs(e.clientX - stripPress.current.x) > 8) { stripPress.current.moved = true; clearTimeout(stripTimer.current); setHoldIdx(null); } }}
              onPointerUp={() => {
                clearTimeout(stripTimer.current); setHoldIdx(null);
                if (stripPress.current.held || stripPress.current.moved) return;
                goTo(idx); // the first tap always just opens the day
                // a second tap on the same day within 320 ms stamps it, or takes its stamp off (Mo, Dec 24)
                const now = Date.now();
                if (lastStripTap.current.idx === idx && now - lastStripTap.current.t < 320) {
                  lastStripTap.current = { idx: 0, t: 0 };
                  toggleDay(idx); // stamp it, or take the stamp off if it already has one
                } else lastStripTap.current = { idx, t: now };
              }}
              onPointerCancel={() => { clearTimeout(stripTimer.current); setHoldIdx(null); }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => { if (e.detail === 0) toggleDay(idx); }}>
              <span className="rr-week-ring" aria-hidden="true" />
              <small>{formatDate(d, 'EEE')}</small>
              <b>{formatDate(d, 'd')}</b>
            </button>
          );
        })}
      </div>
      <p className="rr-day-hint" style={{ marginTop: 4 }}>
        {needDay > 0 && selectedDates.length === 0
          ? <span className="rr-day-hint-red">{tr("book.stampFirst")}</span>
          : skipToday ? tr("layout.todaySkipped") : selectedDates.length === 0 ? tr("book.holdToStamp") : "\u00A0"}
      </p>

      {/* ── TIME: four quick picks, then the time with − / + (30 or 15 minutes). Tap the time to confirm;
           leaving keeps it; only Clear takes it away. ── */}
      {/* always open (Dec 24): a time can be picked before or after the days */}
      {(
        <QuickPicks
          value={selectedHour === null ? null : selectedHour * 60 + selectedMinute}
          isPast={(m) => isTimeInPast(Math.floor(m / 60), m % 60)}
          bumpPast={selectedDates.length === 1}
          locked={selectedDates.length === 0}
          autoFill
          onLocked={() => setNeedDay((n) => n + 1)}
          onChange={(m) => {
            const h = Math.floor(m / 60), mi = m % 60;
            setSelectedHour(h); setSelectedMinute(mi);
            fireChange(selectedDates, h, mi);
          }}
          onConfirm={onTimeConfirm}
          onClearAll={handleClear}
        />
      )}
    </div>
  );
}
