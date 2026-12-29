// The console's "App pages" shows the real app inside a phone- or iPad-sized frame (an iframe on the same site).
// It opens the app with ?rr_preview=free|premium|loggedOut. Only then, only inside that frame and only for an
// admin account, the app shows itself as that kind of account. It changes what is SHOWN only: the server still
// decides what anyone can actually use.
export type PreviewAs = "free" | "premium" | "loggedOut";

let mode: PreviewAs | null = null;
try {
  if (typeof window !== "undefined" && window.self !== window.top && window.parent.location.origin === window.location.origin) {
    const v = new URLSearchParams(window.location.search).get("rr_preview");
    if (v === "free" || v === "premium" || v === "loggedOut") mode = v;
  }
} catch { /* framed by another site: never a preview */ }

export const previewAs = (): PreviewAs | null => mode;
