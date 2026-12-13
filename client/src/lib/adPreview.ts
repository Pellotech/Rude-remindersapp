// Lets the owner see where the banner ad sits while using a Premium account.
// Premium users never get banners; this flag is a layout-testing switch only (set from the on-screen debug panel).
export const adPreviewOn = (): boolean => {
  // Only counts while the debug strip is showing: hide the strip (x) and the preview is off too,
  // so a switch left on by mistake can't leave a banner on a Premium account.
  try { return localStorage.getItem("rrAdPreview") === "1" && localStorage.getItem("deckDebugOff") !== "1"; } catch { return false; }
};
export const setAdPreview = (on: boolean): void => {
  try { localStorage.setItem("rrAdPreview", on ? "1" : "0"); } catch { /* ignore */ }
};
