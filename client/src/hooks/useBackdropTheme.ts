import { useEffect } from "react";
import { zonedNow } from "@/lib/timeZone";

export type BackdropTheme = "light" | "dark" | "auto";

/**
 * Backdrop for the main screen: Light, "Concrete Grey" (stored as "dark"; it was
 * called "Zero Dark Thirty" before), or Auto.
 *
 * This toggles a `dark` class on <html>, which Tailwind's `darkMode: ["class"]`
 * picks up. Elements opt in with `dark:` classes (colours in lib/theme.ts,
 * concrete*), and inline-styled ones read the --cg-* variables in index.css.
 *
 * Auto (changed Dec 22: in winter it stayed beige long after dark, because it waited for 7 PM):
 *  - Concrete Grey whenever the phone itself is in Dark Mode (iPhone's own Automatic
 *    appearance already follows sunset), and
 *  - otherwise by the clock in the user's time zone, with the evening start moving with
 *    the seasons: about 5 PM in Nov–Feb, 6 PM in Mar and Oct, 7:30 PM in Apr and Sep,
 *    8:30 PM in May–Aug (northern half of the world; flipped for the southern half). Light from 7 AM.
 * It re-checks every minute, when the app comes back to the front, and when the phone's
 * Dark Mode changes.
 */
export const AUTO_DARK_UNTIL_HOUR = 7; // 7 AM

// Evening start (hour, can be fractional) by month, northern hemisphere: Jan … Dec
const EVENING_FROM = [17, 17, 18, 19.5, 20.5, 20.5, 20.5, 20.5, 19.5, 18, 17, 17];

function southernHemisphere(): boolean {
  // A rough guess from the time zone: these regions have their seasons the other way round
  const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
  return /^(Australia|Antarctica|Pacific\/Auckland|Pacific\/Chatham|America\/(Argentina|Santiago|Sao_Paulo|Montevideo|Asuncion|Punta_Arenas)|Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane))/.test(tz);
}

export function isNightTime(now: Date = zonedNow()): boolean {
  let m = now.getMonth();
  if (southernHemisphere()) m = (m + 6) % 12;
  const h = now.getHours() + now.getMinutes() / 60;
  return h >= EVENING_FROM[m] || h < AUTO_DARK_UNTIL_HOUR;
}

function phoneIsDark(): boolean {
  try { return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false; } catch { return false; }
}

function resolveIsDark(theme: BackdropTheme): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  try {
    return phoneIsDark() || isNightTime();
  } catch {
    return phoneIsDark();
  }
}

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

function applyBackdropTheme(theme: BackdropTheme, fade: boolean) {
  const root = document.documentElement;
  const dark = resolveIsDark(theme);
  if (root.classList.contains("dark") === dark) return;
  if (fade) {
    // Fade colours instead of snapping (see .theme-fading in index.css)
    root.classList.add("theme-fading");
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove("theme-fading"), 800);
  }
  root.classList.toggle("dark", dark);
}

function getSavedTheme(): BackdropTheme {
  try {
    const saved = localStorage.getItem("backdrop_theme");
    return saved === "dark" || saved === "auto" ? saved : "light";
  } catch {
    return "light";
  }
}

export function useBackdropTheme() {
  useEffect(() => {
    // No fade on first paint: the app should open already in the right colours
    applyBackdropTheme(getSavedTheme(), false);

    const handleThemeChanged = (e: Event) => {
      const detail = (e as CustomEvent<BackdropTheme>).detail;
      applyBackdropTheme(detail ?? getSavedTheme(), true);
    };
    window.addEventListener("backdrop_theme_changed", handleThemeChanged);

    // Auto: follow the clock (and a time zone change made in Settings)
    const recheck = () => {
      if (getSavedTheme() === "auto") applyBackdropTheme("auto", true);
    };
    const minuteTimer = setInterval(recheck, 60_000);
    const handleVisible = () => {
      if (document.visibilityState === "visible") recheck();
    };
    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", recheck);
    // the phone switching Dark Mode on or off
    const mq = (() => { try { return window.matchMedia("(prefers-color-scheme: dark)"); } catch { return null; } })();
    mq?.addEventListener?.("change", recheck);

    return () => {
      window.removeEventListener("backdrop_theme_changed", handleThemeChanged);
      clearInterval(minuteTimer);
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", recheck);
      mq?.removeEventListener?.("change", recheck);
    };
  }, []);
}
