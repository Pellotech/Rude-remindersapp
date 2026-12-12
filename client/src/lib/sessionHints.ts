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

// ---- the swipe-up hint is also capped at 2 minutes of use per session ----
export const SWIPE_HINT_MS = 2 * 60 * 1000;
// A phone app often stays open in the background for days (people never log out or swipe it away).
// If it comes back after this long away, that counts as a new session.
const SESSION_GAP_MS = 30 * 60 * 1000;
export const SESSION_EVENT = "rr-session-start";

/** Milliseconds of swipe-hint time left in this session. The 2-minute clock starts the first time it is asked. */
export function swipeHintMsLeft(): number {
  try {
    let start = parseInt(sessionStorage.getItem("swipeHintStart") || "0", 10) || 0;
    if (!start) {
      start = Date.now();
      sessionStorage.setItem("swipeHintStart", String(start));
    }
    return Math.max(0, SWIPE_HINT_MS - (Date.now() - start));
  } catch {
    return 0;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    try {
      if (document.visibilityState === "hidden") {
        localStorage.setItem("appLastActive", String(Date.now()));
        return;
      }
      const last = parseInt(localStorage.getItem("appLastActive") || "0", 10) || 0;
      if (last && Date.now() - last > SESSION_GAP_MS) {
        sessionStorage.removeItem("appSessionCounted");
        sessionStorage.removeItem("swipeHintStart");
        appSessionCount(); // counts the new session
        window.dispatchEvent(new CustomEvent(SESSION_EVENT));
      }
    } catch {
      /* storage unavailable: leave counts alone */
    }
  });
}
