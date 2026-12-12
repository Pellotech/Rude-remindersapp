/**
 * Counts app sessions (one per app launch) so a hint can be shown "for the first few sessions".
 * Safe to call many times in one session: it only counts once.
 */
export const HINT_SESSIONS = 4;

export function appSessionCount(): number {
  try {
    let n = parseInt(localStorage.getItem("appSessionCount") || "0", 10) || 0;
    if (!sessionStorage.getItem("appSessionCounted")) {
      n += 1;
      localStorage.setItem("appSessionCount", String(n));
      sessionStorage.setItem("appSessionCounted", "1");
    }
    return n;
  } catch {
    return 99; // storage unavailable: never nag with hints
  }
}

export const SWIPE_HINT_SESSIONS = 2; // the swipe-up hint on the Main page widgets
export const isEarlySession = (max: number = HINT_SESSIONS) => appSessionCount() <= max;
