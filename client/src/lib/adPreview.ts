// Lets the owner see where the banner ad sits while using a Premium account.
// Premium users never get banners; this flag is a layout-testing switch only (set from the on-screen debug panel).
// The debug strip with the switch is compiled off (DECK_DEBUG = false in RolodexDeck), so the preview is
// off too. A switch left on from an earlier build is cleared here and ignored. To use the preview again,
// set AD_PREVIEW_AVAILABLE = true and turn the strip back on.
const AD_PREVIEW_AVAILABLE = false;
export const adPreviewOn = (): boolean => {
  if (!AD_PREVIEW_AVAILABLE) {
    try { localStorage.removeItem("rrAdPreview"); } catch { /* ignore */ }
    return false;
  }
  try { return localStorage.getItem("rrAdPreview") === "1"; } catch { return false; }
};
export const setAdPreview = (on: boolean): void => {
  try { localStorage.setItem("rrAdPreview", on ? "1" : "0"); } catch { /* ignore */ }
};
