// ─────────────────────────────────────────────────────────────────────────────
// THE ONE PLACE for the app's colours and text sizes.
//
// Change a value here and it changes everywhere:
//   • Tailwind classes   — bg-reem-gold, text-ui-label2, border-reem-cream/40,
//                          text-body-lg … (wired up in tailwind.config.ts)
//   • CSS variables      — var(--reem-gold), var(--ui-card) … (for index.css)
//   • Code               — palette.gold, palette.uiCard … (inline styles, charts)
//
// Keep this file free of imports: tailwind.config.ts loads it directly.
// ─────────────────────────────────────────────────────────────────────────────

export const palette = {
  // ── Brand ──────────────────────────────────────────────────────────────────
  gold: "#C9A063",        // main accent: borders, selected states, Reem's gold
  goldDark: "#B8904F",    // gold, pressed / darker edge
  cream: "#FDF3E3",       // warm background for cards and buttons
  creamLight: "#FDF8F0",
  creamDeep: "#F5EDE0",
  sand: "#F0E8D8",
  red: "#C53B3B",         // brand red: Upgrade, primary buttons
  redDark: "#A83232",
  redDeep: "#B70D0D",     // Savage level, selected book dot
  coral: "#FF6B6B",
  navy: "#1B2A5E",        // Create Reminder button
  brown: "#6B3410",       // the book cover

  // ── Text and lines on the light screens ───────────────────────────────────
  ink: "#111827",         // main dark text
  charcoal: "#1A1A1A",
  text: "#374151",
  textSoft: "#4B5563",
  textMuted: "#6B7280",
  textFaint: "#9CA3AF",
  line: "#EAEAEA",
  lineLight: "#E5E7EB",
  paper: "#F9FAFB",

  // ── Rudeness level colours (Sympathy → Harsh; Savage is redDeep) ──────────
  sky: "#38BDF8",
  green: "#22C55E",
  yellow: "#FDE047",
  orange: "#F97316",
  slate: "#151515",   // Bold Mode (black)

  // ── Dark Settings screens (iPhone style) ──────────────────────────────────
  uiCard: "#1C1C1E",      // row / card background
  uiRaised: "#2C2C2E",    // row when pressed, raised panels
  uiSeparator: "#38383A", // lines between rows, unselected tiles
  uiTertiary: "#48484A",  // chevrons
  uiLabel2: "#8E8E93",    // grey secondary text
  uiLabel3: "#AEAEB2",
  uiLabel4: "#E5E5EA",
  uiLink: "#0A84FF",      // blue Back / links

  // ── Concrete Grey (the optional dark main screen; was "Zero Dark Thirty") ─
  concreteWall: "#25292E",   // page background: darkest grey-black
  concreteWidget: "#808080", // cards / widgets: mid grey
  concreteEdge: "#4A4A4A",   // widget borders, Voice/Photo/Quotes buttons
  concreteLight: "#CCCCCC",  // top banner, writing areas, Quick Reminder
  concreteOcean: "#555555",  // Create Reminder button, selected tab
  concreteText: "#FFFFFF",   // text on widgets
  concreteMuted: "#E5E7EB",  // secondary text on widgets
} as const;

export type PaletteName = keyof typeof palette;

/** Rudeness level 1–5 → its colour (the slider, badges, share card, tour). */
export const rudenessColors: Record<number, string> = {
  1: palette.sky,
  2: palette.green,
  3: palette.yellow,
  4: palette.slate, // Bold Mode
  5: palette.redDeep,
};

/** Text sizes, used as Tailwind classes: text-title-lg, text-body-lg, text-note … */
export const fontSizes = {
  "title-lg": "34px",   // big page titles (Settings, Notifications…)
  "title-md": "28px",
  "body-lg": "17px",    // Settings rows, main labels
  body: "15px",
  "body-sm": "14px",
  note: "13px",         // section headers, footnotes under rows
  caption: "12px",
  "caption-sm": "11px",
  tiny: "10px",
} as const;

// ── Helpers used by tailwind.config.ts ───────────────────────────────────────
const kebab = (s: string) => s.replace(/[A-Z]|[0-9]+/g, (c, i) => (i ? "-" : "") + c.toLowerCase());

// ─────────────────────────────────────────────────────────────────────────────
// WHAT EACH PART OF THE APP IS COLOURED — one row per job, one column per look.
//   cream = the normal light look      grey = Concrete Grey (dark) mode
// Change a value here and every part doing that job changes, in that look.
//   Tailwind:  bg-app-toggle-on, text-app-menu-text, border-app-accent/40 …
//   CSS:       rgb(var(--app-toggle-on))       Code: appColor("toggleOn")
// Not covered on purpose: the Settings screens (their own iPhone look, the
// ui* colours above) and the admin console.
// ─────────────────────────────────────────────────────────────────────────────
export const appColors = {
  // null = "leave it as it is" in that look (the piece keeps the text colour around it)
  // 8 digits (#RRGGBBAA) = see-through; those rows work in CSS and appColor(), not as /50 Tailwind classes

  // ── Accents ─────────────────────────────────────────────────────────────────
  accent:              { cream: "#C9A063", grey: "#C5C6C7" }, // gold edges, icons, highlights
  accentDark:          { cream: "#B8904F", grey: "#808080" }, // accent, pressed / darker edge

  // ── Main buttons ───────────────────────────────────────────────────────────
  createButton:        { cream: "#1B2A5E", grey: "#555555" }, // Create Reminder
  mainButton:          { cream: "#C53B3B", grey: "#2457B8" }, // main button in pop-ups (Log out, Open Settings…)
  mainButtonHover:     { cream: "#A82F2F", grey: "#2860CA" },
  mainButtonText:      { cream: "#FFFFFF", grey: "#FFFFFF" },

  // ── Light buttons (Cancel in pop-ups, Take Photo / Choose Photo) ──────────
  lightButton:         { cream: "#C9A063", grey: "#CCCCCC" },
  lightButtonBorder:   { cream: "#FFFFFF", grey: "#4A4A4A" },
  lightButtonText:     { cream: null,      grey: "#000000" },
  lightButtonHover:    { cream: "#C53B3B", grey: "#B3B3B3" },
  lightButtonHoverText:{ cream: "#FFFFFF", grey: "#000000" },

  // ── Pop-ups (Log out?, camera permission…) ─────────────────────────────────
  popupBg:             { cream: "#FDF3E3", grey: "#CCCCCC" },
  popupBorder:         { cream: "#EAEAEA", grey: "#4A4A4A" },
  popupText:           { cream: null,      grey: "#000000" },
  softText:            { cream: "#6B7280", grey: "#4A4A4A" }, // pop-up descriptions, summary bar

  // ── Toggles ────────────────────────────────────────────────────────────────
  toggleOn:            { cream: "#C53B3B", grey: "#C53B3B" },
  toggleOff:           { cream: "#FFFFFF", grey: "#FFFFFF" },

  // ── Dropdown lists (the list that opens from a box) ────────────────────────
  menuBg:              { cream: "#FFFFFF", grey: "#CCCCCC" },
  menuBorder:          { cream: "#EAEAEA", grey: "#4A4A4A" },
  menuText:            { cream: "#111827", grey: "#000000" },
  menuHover:           { cream: "#C53B3B", grey: "#B3B3B3" }, // row under your finger
  menuHoverText:       { cream: "#FFFFFF", grey: "#000000" },

  // ── Dropdown boxes (Voice / Quote category pickers) ────────────────────────
  fieldBg:             { cream: "#F5EDE0", grey: "#E5E7EB" },
  fieldBorder:         { cream: "#C9A063", grey: "#4A4A4A" },
  fieldText:           { cream: "#1A1A1A", grey: "#000000" },
  fieldPlaceholder:    { cream: "#6B7280", grey: "#000000" },
  fieldHover:          { cream: "#F5EDE0", grey: "#B3B3B3" },

  // ── Small chips (Quick Reminder 2m, 5m…) ───────────────────────────────────
  chipBg:              { cream: "#FFFFFF", grey: "#E5E7EB" },
  chipBorder:          { cream: "#C9A063", grey: "#4A4A4A" },
  chipBorderHover:     { cream: "#B8904F", grey: "#4A4A4A" },
  chipText:            { cream: "#1A1A1A", grey: "#000000" },
  chipHover:           { cream: "#FDF3E3", grey: "#B3B3B3" },

  // ── Quick Reminder bar and its drawer ──────────────────────────────────────
  quickButton:         { cream: "#FFFFFF", grey: "#CCCCCC" },
  quickButtonBorder:   { cream: "#C9A063", grey: "#CCCCCC" },
  quickButtonText:     { cream: "#1A1A1A", grey: "#1A1A1A" },
  quickButtonHover:    { cream: "#FDF3E3", grey: "#BDBDBD" },
  drawerBg:            { cream: "#FDF3E3", grey: "#CCCCCC" },
  drawerBorder:        { cream: "#FDF3E3", grey: "#4A4A4A" },
  drawerText:          { cream: null,      grey: "#000000" },

  // ── Panels on the form (Voice/Photo/Quotes panel, schedule summary bar) ───
  panelBg:             { cream: "#FFFFFF", grey: "#CCCCCC" },
  panelBorder:         { cream: "#C9A063", grey: "#4A4A4A" },
  panelText:           { cream: null,      grey: "#000000" },
  summaryBg:           { cream: "#FDF3E3", grey: "#CCCCCC" },
  summaryBorder:       { cream: "#C9A063", grey: "#4A4A4A" },
  summaryText:         { cream: null,      grey: "#000000" },
  uploadBg:            { cream: "#F5EDE0", grey: "#CCCCCC" }, // dashed "upload a file" box
  uploadBorder:        { cream: "#C9A063", grey: "#4A4A4A" },
  uploadText:          { cream: "#C9A063", grey: "#000000" },
  uploadHover:         { cream: "#EDE0CF", grey: "#B3B3B3" },

  // ── Voice / Photo / Quotes tabs ────────────────────────────────────────────
  featureTabFrame:     { cream: "#C9A063", grey: "#4A4A4A" },
  featureTabSplit:     { cream: "#B8904F", grey: "#808080" }, // line between tabs
  featureTab:          { cream: "#C9A063", grey: "#4A4A4A" },
  featureTabText:      { cream: "#1A1A1A", grey: "#FDF3E3" }, // grey look: cream letters (black was hard to read)
  featureTabHover:     { cream: "#B8904F", grey: "#5E5E5E" },
  featureTabOn:        { cream: "#A07840", grey: "#555555" },
  featureTabOnText:    { cream: "#1A1A1A", grey: "#FFFFFF" }, // also the little bar under it (grey look: white when selected)

  // ── Page tabs (the three tabs on the main page) ────────────────────────────
  pageTabsBg:          { cream: "#F9FAFB", grey: "#808080" },
  pageTabsBorder:      { cream: "#F9FAFB", grey: "#4A4A4A" }, // grey only draws this line
  pageTab:             { cream: "#FDF3E3", grey: "#808080" },
  pageTabText:         { cream: "#6B7280", grey: "#E5E7EB" },
  pageTabOn:           { cream: "#C9A063", grey: "#555555" },
  pageTabOnText:       { cream: "#111827", grey: "#FFFFFF" },

  // ── Little messages at the edge (toasts) ───────────────────────────────────
  toastBg:             { cream: "#FDF3E3", grey: "#808080" },
  toastBorder:         { cream: "#C53B3B", grey: "#4A4A4A" },
  toastText:           { cream: "#000000", grey: "#FFFFFF" },
  toastAlertBg:        { cream: "#DA7F7F", grey: "#DA7F7F" }, // error toast
  toastAlertBorder:    { cream: "#C9A063", grey: "#4A4A4A" },
  toastAlertText:      { cream: "#000000", grey: "#000000" },

  // ── Top bars ───────────────────────────────────────────────────────────────
  headerBar:           { cream: "#C9A063", grey: "#808080" }, // main page top bar (logo)
  backBar:             { cream: "#FFFFFF", grey: "#111827" }, // top bar with the Back arrow
  backText:            { cream: "#4B5563", grey: "#9CA3AF" },
  backTextHover:       { cream: "#111827", grey: "#F3F4F6" },
  backDivider:         { cream: "#D1D5DB", grey: "#4B5563" },

  // ── Main page ──────────────────────────────────────────────────────────────
  pageTop:             { cream: "#F2DFC0", grey: "#25292E" }, // page background, top of the fade
  pageBg:              { cream: "#FDF3E3", grey: "#25292E" }, // page background
  titleText:           { cream: "#111827", grey: "#FFFFFF" }, // "Hey there", card titles
  mutedText:           { cream: "#6B7280", grey: "#E5E7EB" }, // small grey text on cards
  swipeHint:           { cream: "#111827", grey: "#FFFFFF" }, // "Swipe up" arrow and text
  swipeHintBg:         { cream: "#FFFFFFE6", grey: "#555555EB" },

  // ── Widgets (the cards you swipe through) ─────────────────────────────────
  widgetBg:            { cream: "#FFFFFF", grey: "#808080" },
  widgetBorder:        { cream: "#FDF3E3", grey: "#4A4A4A" },
  widgetLabel:         { cream: null,      grey: "#FFFFFF" }, // "What do you need to…"
  deckTitle:           { cream: "#1F2937", grey: "#FFFFFF" }, // widget name above the card
  deckDot:             { cream: "#A0784038", grey: "#F7F8FA2E" }, // markers on the left (see-through)
  deckDotBorder:       { cream: "#A0784099", grey: "#F7F8FA66" },

  // ── Reminder title box ─────────────────────────────────────────────────────
  inputBg:             { cream: "#FDF3E3", grey: "#CCCCCC" },
  inputBorder:         { cream: "#C9A063", grey: "#CCCCCC" },
  inputText:           { cream: "#111827", grey: "#111827" }, // hint text is this at half strength
  inputFocus:          { cream: "#EF4444", grey: "#CCCCCC" }, // border while typing

  // ── Create Reminder button ─────────────────────────────────────────────────
  createButtonHover:   { cream: "#152347", grey: "#2457B8" },
  createButtonBorder:  { cream: "#F5B942", grey: "#555555" },
  createButtonText:    { cream: "#FFFFFF", grey: "#FFFFFF" },

  // ── Rudeness slider ────────────────────────────────────────────────────────
  sliderPanel:         { cream: "#FDF3E3", grey: "#808080" },
  sliderPanelBorder:   { cream: "#FDF3E3", grey: "#4A4A4A" }, // grey only draws this line
  sliderText:          { cream: "#1A1A1A", grey: "#FFFFFF" },
  sliderBubble:        { cream: "#FAEFD2", grey: "#6B6B6B" }, // the emoji bubble that pops up
  sliderBubbleText:    { cream: "#111827", grey: "#FFFFFF" },

  // ── Mode reel (the slot-machine drum that picks the mode) ─────────────────
  reelBezelTop:        { cream: "#E4C485", grey: "#6B6B6B" }, // frame around the drum (light gold), top-right…
  reelBezelMid:        { cream: "#D9B87C", grey: "#3C3C3C" },
  reelBezelBottom:     { cream: "#B8904F", grey: "#262626" }, // …to bottom
  reelDrum:            { cream: "#FFF7EA", grey: "#E2E2E2" }, // the drum face
  reelRim:             { cream: "#C9A063", grey: "#808080" }, // thin line inside the frame
  reelText:            { cream: "#6B3410", grey: "#111111" }, // mode names
  reelShadow:          { cream: "#000000", grey: "#000000" }, // the dark curve at the drum's edges
  reelShine:           { cream: "#FFFFFF", grey: "#FFFFFF" }, // the shine stripe
  reelHold:            { cream: "#B70D0D", grey: "#B70D0D" }, // ring that fills while holding for Rude Mode
  reelHint:            { cream: "#FFFFFF", grey: "#FFFFFF" }, // "Hold 2 seconds" text
  reelHintBg:          { cream: "#000000A6", grey: "#000000A6" }, // see-through
  reelPremium:         { cream: "#B70D0D", grey: "#B70D0D" }, // Premium tag on Rude Mode

  // ── Free Plan usage card ───────────────────────────────────────────────────
  usageCardBorder:     { cream: "#EAEAEA", grey: "#4A4A4A" },
  usageLabel:          { cream: "#2563EB", grey: "#93C5FD" },
  usageTrack:          { cream: "#BFDBFE", grey: "#4A4A4A" },
  usageFill:           { cream: "#2563EB", grey: "#555555" },

  // ── Reminder Bank ──────────────────────────────────────────────────────────
  listCardBg:          { cream: "#FDF3E3", grey: "#808080" },
  listCardBorder:      { cream: "#C9A063", grey: "#4A4A4A" },
  searchBg:            { cream: "#FFFFFF", grey: "#CCCCCC" },
  searchBorder:        { cream: "#C9A063", grey: "#CCCCCC" },
  searchFocus:         { cream: "#C9A063", grey: "#C5C6C7" },
  hintText:            { cream: "#888888", grey: "#E5E7EB" },
  tipBg:               { cream: "#FFFFFF", grey: "#FFFFFF" }, // Reem's first-visit tip
  tipBorder:           { cream: "#C9A063", grey: "#C9A063" },
  tipText:             { cream: "#333333", grey: "#333333" },
  tipClose:            { cream: "#999999", grey: "#999999" },
  didIt:               { cream: "#F0FDF4", grey: "#F0FDF4" }, // "did it" button
  didItBorder:         { cream: "#22C55E", grey: "#22C55E" },
  missedIt:            { cream: "#FEF2F2", grey: "#FEF2F2" }, // "didn't" button
  missedItBorder:      { cream: "#C53B3B", grey: "#C53B3B" },

  // ── Reem's speech bubble ───────────────────────────────────────────────────
  reemBubble:          { cream: "#FFFFFF", grey: "#FFFFFF" },
  reemBubbleText:      { cream: "#111111", grey: "#111111" },
  reemBubbleBorder:    { cream: "#111111", grey: "#111111" },
  reemClose:           { cream: "#FFFFFF", grey: "#FFFFFF" }, // the X to send him away
  reemCloseBorder:     { cream: "#111111", grey: "#4A4A4A" },
  reemHint:            { cream: "#6B7280", grey: "#6B7280" },

  // ── Date book: frame, buttons, dots, chosen-date chips ─────────────────────
  //    (the drawing itself, page edges and cover, stays in BookDatePicker)
  bookFrame:           { cream: "#FDF3E3", grey: "#CCCCCC" },
  bookFrameBorder:     { cream: "#C9A063", grey: "#CCCCCC" },
  bookButton:          { cream: "#FDF3E3", grey: "#FDF3E3" }, // ← → Select Clear
  bookButtonBorder:    { cream: "#C9A063", grey: "#C9A063" },
  bookButtonText:      { cream: "#111827", grey: "#111827" },
  bookButtonHover:     { cream: "#C9A063", grey: "#C9A063" },
  bookButtonHoverText: { cream: "#FFFFFF", grey: "#FFFFFF" },
  selectOnText:        { cream: "#FFFFFF", grey: "#FFFFFF" },
  bookDot:             { cream: "#00000026", grey: "#00000026" }, // page dots (see-through)
  bookDotCover:        { cream: "#6B3410", grey: "#6B3410" },
  bookDotPicked:       { cream: "#B70D0D", grey: "#B70D0D" },
  bookDotCurrent:      { cream: "#C9A063", grey: "#C9A063" },
  dateChip:            { cream: "#FFFFFF", grey: "#FFFFFF" }, // chosen dates under the book
  dateChipText:        { cream: "#000000", grey: "#000000" },
  dateChipBorder:      { cream: "#FDF3E3", grey: "#FDF3E3" },

  // ── Date book ──────────────────────────────────────────────────────────────
  picked:              { cream: "#B70D0D", grey: "#2457B8" }, // chosen hour / minute
  pickedHover:         { cream: "#A83030", grey: "#2457B8" },
  pickedText:          { cream: "#FFFFFF", grey: "#FFFFFF" },
  selectOn:            { cream: "#1B2A5E", grey: "#C9A063" }, // Select/Deselect while a page is chosen
  stamp:               { cream: "#B3261E", grey: "#B3261E" }, // LOCKED IN / LET'S GET IT — red in both backdrops (Dec 24)
  divider:             { cream: "#E3D6B8", grey: "#4A4A4A" }, // line between hours and minutes

  // ── Widget deck ────────────────────────────────────────────────────────────
  deckDotOn:           { cream: "#A07840", grey: "#555555" }, // the chosen widget dot

  // ── Odds and ends around the app ───────────────────────────────────────────
  navyButtonHover:     { cream: "#152347", grey: "#152347" }, // navy buttons (Log in, pop-up OK) when pressed
  redButtonHover:      { cream: "#A83030", grey: "#A83030" }, // red buttons (Reset password) when pressed
  levelBadgeText:      { cream: "#FFFFFF", grey: "#FFFFFF" }, // writing on the rudeness level badge
  reemCardEdge:        { cream: "#111111", grey: "#111111" }, // Reem's card edge if no level colour
  tooltipText:         { cream: "#333333", grey: "#FFFFFF" }, // "tap Create" tip
  carryCard:           { cream: "#1B2A5E", grey: "#1B2A5E" }, // the card Reem carries away after Create
  carryCardBorder:     { cream: "#F5B942", grey: "#F5B942" },
  carryCardText:       { cream: "#FFFFFF", grey: "#FFFFFF" },
  tourButton:          { cream: "#C9A063", grey: "#C9A063" }, // intro tour Next
  tourButtonText:      { cream: "#FFFFFF", grey: "#FFFFFF" },
  tourGhost:           { cream: "#FFFFFF", grey: "#FFFFFF" }, // intro tour Back
  tourGhostText:       { cream: "#6B3410", grey: "#6B3410" },
  tourGhostBorder:     { cream: "#C9A063", grey: "#C9A063" },
  tourCancel:          { cream: "#00000073", grey: "#00000073" }, // see-through
  tourCancelText:      { cream: "#FFFFFF", grey: "#FFFFFF" },
  noticeBg:            { cream: "#FEF3C7", grey: "#FEF3C7" }, // yellow notice box (Premium)
  noticeBorder:        { cream: "#F59E0B", grey: "#F59E0B" },
  noticeText:          { cream: "#92400E", grey: "#92400E" },
  shareButton:         { cream: "#1A3A5C", grey: "#1A3A5C" }, // Share button on a reminder
  shareButtonText:     { cream: "#FFFFFF", grey: "#FFFFFF" },
  voiceStop:           { cream: "#151515", grey: "#151515" }, // "Stop" pill while a reminder is read out loud
  voiceStopText:       { cream: "#FFFFFF", grey: "#FFFFFF" },
  rewardButtonHover:   { cream: "#B38A50", grey: "#B38A50" }, // "watch an ad" button when pressed
  offlineIcon:         { cream: "#7C2D12", grey: "#7C2D12" }, // no-internet screen
  offlineTitle:        { cream: "#1F2937", grey: "#1F2937" },
  facebookButton:      { cream: "#1877F2", grey: "#1877F2" }, // Facebook's own blue (keep it)
  statusBar:           { cream: "#FFFFFF", grey: "#FFFFFF" }, // Android status bar
  signInToolbar:       { cream: "#000000", grey: "#000000" }, // toolbar of the Google sign-in window

  scrollHint:          { cream: "#1B2A5E", grey: "#1B2A5E" }, // "Scroll down" pill on long pop-ups
  scrollHintBorder:    { cream: "#C9A063", grey: "#C9A063" },
  scrollHintText:      { cream: "#FFFFFF", grey: "#FFFFFF" },
  shareClose:          { cream: "#FFFFFF", grey: "#FFFFFF" }, // X on the share preview
  shareCloseText:      { cream: "#111111", grey: "#111111" },
  shareCloseBorder:    { cream: "#111111", grey: "#111111" },
  timeLabel:           { cream: "#4A4A4A", grey: "#4A4A4A" }, // "HOUR" / "MINUTES" above the time chips
  redLight:            { cream: "#E85555", grey: "#E85555" },
  creatorStar:         { cream: "#F5B942", grey: "#F5B942" }, // gold star on a reminder sent through Wind Tunnel
  creatorStarEdge:     { cream: "#6B3410", grey: "#6B3410" },
  creatorFrom:         { cream: "#A07840", grey: "#6B3410" }, // "From …" line on those reminders
  // ── Home layouts: the three tiny phones (Main / Mini / Quick) ───────────────
  layoutPhone:         { cream: "#111111", grey: "#111111" }, // tiny phone frame
  layoutPhoneScreen:   { cream: "#FDF3E3", grey: "#F2F2F2" }, // tiny phone screen
  layoutPhoneInk:      { cream: "#C9A063", grey: "#9A9A9A" }, // shapes drawn on the tiny screen
  layoutPhoneBar:      { cream: "#1B2A5E", grey: "#555555" }, // the Create bar on the tiny screen
  layoutPicked:        { cream: "#B70D0D", grey: "#B70D0D" }, // outline on the chosen phone
  layoutPinStar:       { cream: "#F5B942", grey: "#F5B942" }, // star on the pinned favourite
  // ── Quick layout: day chips + time ruler ───────────────────────────────────
  dayChip:             { cream: "#FFFFFF", grey: "#FFFFFF" },
  dayChipBorder:       { cream: "#E3D6B8", grey: "#CCCCCC" },
  dayChipText:         { cream: "#111111", grey: "#111111" },
  dayChipOn:           { cream: "#6B3410", grey: "#333333" }, // the chosen day
  dayChipOnText:       { cream: "#FFFFFF", grey: "#FFFFFF" },
  quickClear:          { cream: "#8A6A44", grey: "#FFFFFF" }, // Quick screen "Clear all" (white on the grey card)
  qpBox:               { cream: "#FFFFFF", grey: "#FFFFFF" }, // date book: quick picks card
  qpBorder:            { cream: "#C9A063", grey: "#C9A063" },
  qpPick:              { cream: "#FDF3E3", grey: "#F2F2F2" }, // a quick pick / the −+ buttons
  qpLabel:             { cream: "#8A6A44", grey: "#666666" }, // Morning / Lunch …
  qpText:              { cream: "#111111", grey: "#111111" }, // the times
  qpOn:                { cream: "#6B3410", grey: "#333333" }, // the picked one
  qpOnText:            { cream: "#FFFFFF", grey: "#FFFFFF" },
  dayTile:             { cream: "#FFFFFF", grey: "#FFFFFF" }, // Quick: tear-off calendar square
  dayTileBanner:       { cream: "#C53B3B", grey: "#C53B3B" }, // its red banner (weekday)
  dayTileBannerText:   { cream: "#FFFFFF", grey: "#FFFFFF" },
  dayTileNum:          { cream: "#222222", grey: "#222222" }, // the big date
  dayTileLabel:        { cream: "#777777", grey: "#777777" }, // Today / Tomorrow / month
  dayTilePage:         { cream: "#EFE6D3", grey: "#ECECEC" }, // the page peeking out behind
  dayTileShadow:       { cream: "#8A6A44", grey: "#5E5E5E" },
  dayTileRing:         { cream: "#333333", grey: "#333333" }, // binder rings
  dayTileOn:           { cream: "#151515", grey: "#151515" }, // outline of the picked day
  qpStepText:          { cream: "#111111", grey: "#111111" }, // −30 min / +30 min lettering: black
  qpStepOff:           { cream: "#BBBBBB", grey: "#9A9A9A" }, // −/+ when it can't go further (dashed, crossed out)
  dayHintRed:          { cream: "#B3261E", grey: "#FFD2CC" }, // "Stamp a day first"
  dayHint:             { cream: "#6B5A44", grey: "#ECECEC" }, // "Hold a day to pick more than one" under the squares
  rulerBg:             { cream: "#FFF7EA", grey: "#F2F2F2" },
  rulerBorder:         { cream: "#C9A063", grey: "#9A9A9A" },
  rulerTick:           { cream: "#B08A5A", grey: "#8A8A8A" }, // 15-minute ticks
  rulerHourTick:       { cream: "#6B3410", grey: "#333333" }, // hour ticks and labels
  rulerTime:           { cream: "#6B3410", grey: "#111111" }, // big time above the needle
  rulerNeedle:         { cream: "#B70D0D", grey: "#B70D0D" },
  rulerWarn:           { cream: "#B3261E", grey: "#B3261E" }, // "that time has passed"
  // ── Mini layout: puzzle pieces and their windows ───────────────────────────
  miniPiece:           { cream: "#FFF9EF", grey: "#F2F2F2" }, // piece face
  miniPieceEdge:       { cream: "#C9A063", grey: "#9A9A9A" }, // piece outline before it's filled in
  miniLabel:           { cream: "#6B3410", grey: "#333333" }, // MODE / REMIND ME TO … pills
  miniLabelBg:         { cream: "#F3E6CF", grey: "#E2E2E2" },
  miniHint:            { cream: "#A07840", grey: "#777777" }, // "Tap to write" etc.
  miniStamp:           { cream: "#B3261E", grey: "#B3261E" }, // LOCKED IN stamp on the book
  miniStampBg:         { cream: "#FFFFFFD9", grey: "#FFFFFFD9" }, // see-through
  miniCheck:           { cream: "#1B7F3A", grey: "#1B7F3A" }, // ✓ badge on a filled piece
  miniBackdrop:        { cream: "#000000A6", grey: "#000000A6" }, // behind an open window (see-through)
  miniWindowBar:       { cream: "#FDF3E3", grey: "#E9E9E9" }, // Back / Done bar
  miniWindowBarText:   { cream: "#6B3410", grey: "#111111" },
  miniDone:            { cream: "#1B2A5E", grey: "#555555" }, // Done button
  notePaper:           { cream: "#FFFDF7", grey: "#FFFFFF" }, // Mini "Remind me to" notepad
  noteLine:            { cream: "#E8D9B8", grey: "#DDDDDD" }, // ruled lines
  noteMargin:          { cream: "#E07B6B", grey: "#E07B6B" }, // red margin line
  noteInk:             { cream: "#3A2A1A", grey: "#111111" }, // handwriting
  keepPhoto:           { cream: "#E9DCC1", grey: "#E2E2E2" }, // empty polaroid picture
  keepPhotoOn:         { cream: "#8A5A2B", grey: "#555555" }, // polaroid with photos added
  keepTape:            { cream: "#3A2A1A", grey: "#333333" }, // voice cassette
  keepTapeLabel:       { cream: "#E4C485", grey: "#CCCCCC" },
  keepCard:            { cream: "#FFF9EF", grey: "#F2F2F2" }, // quote card
  keepEdge:            { cream: "#C9A063", grey: "#9A9A9A" },
  // ── Reminder pop-up (bottom sheet) ─────────────────────────────────────────
  sheetBg:             { cream: "#FFFBF3", grey: "#F2F2F2" },
  sheetInk:            { cream: "#1A1A1A", grey: "#111111" },
  sheetSoft:           { cream: "#5A4A3A", grey: "#555555" }, // time, details, quote
  shareFoot:           { cream: "#151515", grey: "#151515" }, // share card: black footer band
  shareFootName:       { cream: "#E4C485", grey: "#E4C485" }, // share card: "Bold Box Reminders app" (light gold)
  shareFootTime:       { cream: "#AAAAAA", grey: "#AAAAAA" }, // share card: the time under it
  sheetLine:           { cream: "#F0E6D2", grey: "#DDDDDD" },
  sheetAccent:         { cream: "#A07840", grey: "#666666" }, // More, section titles
  // ── Pop-up style picker + Newspaper pop-up (dev only for now) ─────────────
  styTile:             { cream: "#FFF9EF", grey: "#F2F2F2" },
  styTileBorder:       { cream: "#E3D6B8", grey: "#CCCCCC" },
  styTileOn:           { cream: "#6B3410", grey: "#333333" }, // chosen tile edge, ✓ and label
  newsPaper:           { cream: "#F4EEDF", grey: "#F4EEDF" }, // old newsprint
  newsEdge:            { cream: "#BFB08C", grey: "#BFB08C" },
  newsInk:             { cream: "#111111", grey: "#111111" },
  newsRule:            { cream: "#333333", grey: "#333333" }, // the double lines round the masthead
  newsSoft:            { cream: "#555555", grey: "#555555" }, // dateline and body
  newsExtra:           { cream: "#B70D0D", grey: "#B70D0D" }, // EXTRA! EXTRA!
  // ── Stats widget ───────────────────────────────────────────────────────────
  chartGood:           { cream: "#0025CC", grey: "#0025CC" }, // bars on good days, and its key dot
  chartAxis:           { cream: "#B0B7C3", grey: "#B0B7C3" }, // day labels under the chart
  habitBg:             { cream: "#FDF3E3", grey: "#FDF3E3" }, // 66-Day Habit Challenge card
  habitBorder:         { cream: "#C9A063", grey: "#C9A063" },
  habitTitle:          { cream: "#6B3410", grey: "#6B3410" },
  habitSub:            { cream: "#C9A063", grey: "#C9A063" },
  habitRingTrack:      { cream: "#E5E7EB", grey: "#E5E7EB" },
  habitRing:           { cream: "#C9A063", grey: "#C9A063" },
  habitBarTrack:       { cream: "#E5E7EB", grey: "#E5E7EB" },
  habitBarFrom:        { cream: "#C9A063", grey: "#C9A063" }, // progress bar fades from this…
  habitBarTo:          { cream: "#C53B3B", grey: "#C53B3B" }, // …to this

  // ── BASE COLOURS ────────────────────────────────────────────────────────────
  // Plain shades still used here and there (bg-app-gray-100, text-app-white…).
  // Prefer a job row above for anything new; change one of these and every
  // place using that shade changes (both columns start the same).
  white:               { cream: "#FFFFFF", grey: "#FFFFFF" },
  black:               { cream: "#000000", grey: "#000000" },
  gray50:              { cream: "#F9FAFB", grey: "#F9FAFB" },
  gray100:             { cream: "#F3F4F6", grey: "#F3F4F6" },
  gray200:             { cream: "#E5E7EB", grey: "#E5E7EB" },
  gray300:             { cream: "#D1D5DB", grey: "#D1D5DB" },
  gray400:             { cream: "#9CA3AF", grey: "#9CA3AF" },
  gray500:             { cream: "#6B7280", grey: "#6B7280" },
  gray600:             { cream: "#4B5563", grey: "#4B5563" },
  gray700:             { cream: "#374151", grey: "#374151" },
  gray800:             { cream: "#1F2937", grey: "#1F2937" },
  gray900:             { cream: "#111827", grey: "#111827" },
  red50:               { cream: "#FEF2F2", grey: "#FEF2F2" },
  red100:              { cream: "#FEE2E2", grey: "#FEE2E2" },
  red300:              { cream: "#FCA5A5", grey: "#FCA5A5" },
  red400:              { cream: "#F87171", grey: "#F87171" },
  red500:              { cream: "#EF4444", grey: "#EF4444" },
  red600:              { cream: "#DC2626", grey: "#DC2626" },
  red700:              { cream: "#B91C1C", grey: "#B91C1C" },
  yellow50:            { cream: "#FEFCE8", grey: "#FEFCE8" },
  yellow200:           { cream: "#FEF08A", grey: "#FEF08A" },
  yellow400:           { cream: "#FACC15", grey: "#FACC15" },
  yellow500:           { cream: "#EAB308", grey: "#EAB308" },
  yellow700:           { cream: "#A16207", grey: "#A16207" },
  yellow800:           { cream: "#854D0E", grey: "#854D0E" },
  green50:             { cream: "#F0FDF4", grey: "#F0FDF4" },
  green100:            { cream: "#DCFCE7", grey: "#DCFCE7" },
  green200:            { cream: "#BBF7D0", grey: "#BBF7D0" },
  green500:            { cream: "#22C55E", grey: "#22C55E" },
  green600:            { cream: "#16A34A", grey: "#16A34A" },
  green700:            { cream: "#15803D", grey: "#15803D" },
  emerald50:           { cream: "#ECFDF5", grey: "#ECFDF5" },
  blue50:              { cream: "#EFF6FF", grey: "#EFF6FF" },
  blue500:             { cream: "#3B82F6", grey: "#3B82F6" },
  blue600:             { cream: "#2563EB", grey: "#2563EB" },
  blue800:             { cream: "#1E40AF", grey: "#1E40AF" },
} as const;

export type AppColorName = keyof typeof appColors;

/** For inline styles: appColor("toggleOn") → "rgb(var(--app-toggle-on))" */
export const appColor = (name: AppColorName, alpha?: number) =>
  `rgb(var(--app-${kebab(name)})${alpha === undefined ? "" : ` / ${alpha}`})`;

/** { reem: { gold, "gold-dark", … }, ui: { card, raised, … } } for Tailwind. */
export function tailwindColors(): { reem: Record<string, string>; ui: Record<string, string>; app: Record<string, string> } {
  const reem: Record<string, string> = {};
  const ui: Record<string, string> = {};
  const app: Record<string, string> = {};
  for (const name of Object.keys(appColors)) app[kebab(name)] = `rgb(var(--app-${kebab(name)}) / <alpha-value>)`;
  for (const [name, value] of Object.entries(palette)) {
    if (name.startsWith("ui")) ui[kebab(name.slice(2))] = value;
    else reem[kebab(name)] = value;
  }
  return { reem, ui, app };
}

/** { "--reem-gold": "#C9A063", "--ui-card": "#1C1C1E", … } for :root. */
export function cssVariables(): Record<string, string> {
  const { reem, ui } = tailwindColors();
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(reem)) vars[`--reem-${k}`] = v;
  for (const [k, v] of Object.entries(ui)) vars[`--ui-${k}`] = v;
  return vars;
}

const channels = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  const rgb = `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
  return hex.length === 9 ? `${rgb} / ${+(parseInt(hex.slice(7), 16) / 255).toFixed(3)}` : rgb;
};

/** The job table as CSS variables: { root: cream values, dark: grey values }. */
export function appCssVariables(): { root: Record<string, string>; dark: Record<string, string> } {
  const root: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const [name, v] of Object.entries(appColors) as [string, { cream: string | null; grey: string | null }][]) {
    // null: no variable, so the colour rule is skipped and the piece keeps its surrounding colour
    if (v.cream !== null) root[`--app-${kebab(name)}`] = channels(v.cream);
    if (v.grey !== null) dark[`--app-${kebab(name)}`] = channels(v.grey);
  }
  return { root, dark };
}
