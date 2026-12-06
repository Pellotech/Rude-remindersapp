# Reems Rude Reminders — Handoff 11 (start here)
Written Nov 25, 2026 at the end of a long Cowork session (Nov 16 – Nov 25). **Read Handoff 10 first for the background** (who Mohammed is, standing rules, stores, Replit, identifiers, store gotchas); this doc covers everything since, and replaces Handoff 10 wherever they disagree. Mockup images and the rolodex demo are listed in section 9.

---

## 0. Quick status (read this if nothing else)
- **Code:** all work is committed AND pushed to GitHub. `origin/main` = **`a484822`** ("Reem stops a bit lower: option C"). Working tree clean.
- **NOT live anywhere yet:** none of this session's work is on Replit or in the stores. Needs (1) Replit pull + redeploy, (2) new phone builds. See section 3.
- **Waiting on Mohammed:** pick the "dummy" + scene list for the graffiti rudeness art (section 6B), then Claude writes 5 image prompts.
- **Paused by Mohammed:** creator→user messaging (planned for the NEXT build after this one), the rolodex Create screen (demo only, not in the app), Reem stop-height changes.
- **Biggest open problem:** uploaded photos are wiped on every Replit redeploy (section 5.1).

## 1. Working rules (additions to Handoff 10 §1)
- Same rules as before: Mohammed presses every Submit / Publish / Send for review; he does all sign-ins; Claude may make **local git commits as checkpoints** (with the Co-Authored-By/Claude-Session lines); **never push** unless asked (Mohammed pushes from GitHub Desktop himself — he pushed everything up to `a484822`). Leave `RudyAnimation.tsx` untouched.
- He likes: plain language, short answers, **mockups / several options before visual changes** ("show me at least 4 options and I'll choose"), and being asked before big builds. When he says "don't change anything else", change only exactly what he named.
- **Mac folder:** `/Users/macbookpro/Documents/GitHub/Rude-remindersapp` (in device_bash: `~/mnt/Rude-remindersapp`). The device link sometimes drops; when it does, give him a Terminal command instead (e.g. the `sed -i ''` one used for option C).
- **Delete permission is per session.** Without it, every `git commit` leaves `.git/HEAD.lock` and `.git/objects/maintenance.lock` behind → move them aside (`mv -n .git/HEAD.lock .git/stale-HEAD.lock-<time>`), never under `.git/refs`. With permission granted (Nov 19) Claude cleaned all old stale lock + tmp_obj files. npm install in the Mac VM also needs delete permission.
- **Typing check:** `npx tsc --noEmit -p .` in the Mac VM (0 errors at `a484822`). Builds/screenshots are done in the cloud container (section 8).
- Phone test steps given to Mohammed (he runs them): `cd ~/Documents/GitHub/Rude-remindersapp` → `npm install` → `npm run build` → `npx cap sync` → `npx cap open ios` (pick iPhone, ▶) / `npx cap open android` (Gradle sync, ▶).

## 2. What was built this session (all committed, in order)
| Commit | What |
|---|---|
| `af4d0e2` | Voices: named phone voices per character |
| `8716e59`, `eb030fd` | Permanent 10-digit user ID |
| `736bb72`, `610613d`, `adde68e` | "Concrete Grey" dark mode + Auto by time of day |
| `74a5125`, `a2104f6` | Languages (15) part 1 + 2 |
| `12f33a5` | Quotes & photos fixes |
| `82df9da`, `85cc2ff`, `dd7889c`, `a484822` | New Reem: sits on the banner, walks in to talk |

### 2.1 Voices (`client/src/services/ttsService.ts`)
- Diagnosis: the 4 voices were really 2 phone voices with rate/pitch changes; Will & Gerald near-identical; Unreal Speech was switched off by Replit to save money (key still in secrets).
- Now each character asks for named installed voices: Scarlett → samantha/zira/aria/jenny/google us english; Will → daniel/google uk english male/ryan/en-gb-x-rjs; Gerald → arthur/george/en-gb-x-gba/en-gb-x-rjs; Karen → karen(en-AU on Apple)/samantha/zira. Falls back to the old gender guess. Same picker for native (`TextToSpeech.getSupportedVoices()` → `voice: index`) and browser.
- Names are best guesses — **not verified on real phones** (Android names especially). Downloadable "Enhanced/Premium" iOS voices only help per phone.
- **Saved for later (Mohammed likes the direction):** level 2 = a stored voice library (pre-generated character clips, offline, also usable as notification sounds); level 3 = live AI voice for Premium. Check pricing + commercial licence first (Piper = free offline engine, licence unverified).

### 2.2 10-digit user ID
- `users.user_code varchar(10)` — random, first digit 1–9, never changes, users can't edit it (not in ALLOWED_SETTINGS).
- **Deliberately NOT `.unique()` in the drizzle schema** — that made drizzle-kit offer to TRUNCATE the users table. Instead `server/utils/userCode.ts`: `ensureUserCodeColumn()` (ALTER TABLE … ADD COLUMN IF NOT EXISTS, runs first at startup in `server/index.ts`), `backfillUserCodes()` (prod-only unique index `users_user_code_unique` + one bulk UPDATE, clears duplicates in dev), `assignUserCode()`; new users get one in `storage.upsertUser`; safety net in `GET /api/auth/user`.
- Shown in Settings → Personal Information ("Your User ID", grouped 12345 67890, Copy button) and in the admin user list.
- Tested on a real Postgres in the cloud: old DB → new server adds column, backfills, sign-in works; duplicates blocked.

### 2.3 Concrete Grey (renamed from "Zero Dark Thirty")
- Old dark mode was broken (page stayed cream; "Hey" and the form question turned white/invisible; Manage titles white on white) — all fixed.
- Colours in `lib/theme.ts` `concrete*`: wall `#25292E` (page), widget `#0E254A` (cards), edge `#1B4184`, light `#CCCCCC` (writing areas, Quick Reminder), ocean `#2B65CF` (Create Reminder button, selected tab), text `#F7F8FA`, muted `#979DA4`. **Top banner = navy `#0E254A`** (Mohammed's final choice; NO white outline on the logo — he said the vines not showing is fine).
- Inline-styled components read `--cg-*` CSS vars (only defined under `html.dark`), Tailwind ones use `dark:` classes. Files: home.tsx, Navigation, RudenessSlider, CreateTooltip, ReminderForm, BookDatePicker, FeatureTabs, QuickReminder, FreePlanUsage, RemindersList, SwipeableReminderCard, RudyWidget, index.css.
- `hooks/useBackdropTheme.ts`: **Auto = Concrete Grey 7 PM–7 AM in the user's time zone** (manual zone respected), rechecks every minute and on app resume, 0.7 s colour fade when it switches. Setting lives in Settings → Notifications → Backdrop (Light / Concrete Grey / Auto). Light mode pixel-checked unchanged.

### 2.4 Languages (15) — partly done
- Languages: en, es, fr, de, pt (Brazil), it, ar, ur, hi, zh (Simplified), ja, ko, ru, tr, id — list in **`shared/languages.ts`** (code, native name, English name, rtl, speech lang).
- Client: i18next **26.5.3** + react-i18next **17.1.0** (pinned; newer were <2 weeks old). `@babel/runtime` pinned to **7.29.10** via package.json overrides. `client/src/i18n/index.ts` (`initI18n` in main.tsx, `tr()` helper, `setLanguage`, `useLanguageKey` — App re-renders everything on change), `i18n/dates.ts` (`formatDate` with date-fns locales; Urdu falls back to English date words), `locales/<code>.json` (≈150 strings each). Phone language picked automatically (Capacitor Device), override in **Settings → Language** (`pages/settings/Language.tsx`). Arabic/Urdu switch the page to right-to-left; rudeness slider and book stay left-to-right on purpose.
- Account: `users.language varchar(8)` added at startup (`server/utils/userLanguage.ts`, same pattern as user_code), saved by `hooks/useLanguageSync.ts`; `/api/settings` accepts `language` (validated).
- Server: premium AI messages are written in the user's language (DeepSeek prompt); English templates, remarks, follow-ups and quotes are translated with `server/services/localize.ts` (DeepSeek, cached 5,000 lines; English fallback on failure); `timeToMessage()` fallback table in 15 languages. Tested with a fake AI response (parse, cache, wrong-shape fallback).
- Voice speaks the chosen language (phone voice for that language).
- **Translated so far:** home screen, header, rudeness slider, Create form, book, feature tabs, quick reminder, free-limit pop-up, Manage tab, Analytics-locked card, Settings menu, Language page, Reem's teaser + Go Premium. Tool: `$HOME/i18n-tool/extract.cjs` (moves JSX text into keys) and `check.py` (keys/placeholders match) in the Mac VM.
- **Still English:** Reem's ~280 speech lines (`RUDY_LINES` in RudyWidget.tsx — next language step, Mohammed was asked), welcome pop-up, intro tour, reminder pop-up + phone notification text, Analytics (premium), other Settings pages, Help (~600 lines), login/sign-up, Premium page, emails, store listings. Translations were written by Claude — have native speakers check the humour (esp. ar/ur/hi).

### 2.5 Quotes & photos check (Mohammed asked to verify)
- End-to-end tested (Premium + free user, real server + Postgres in cloud): quote style and photo save with the reminder and show in the pop-up; free users get the "Go Premium" bubble.
- Fixed: phone thumbnails on the Create screen used a relative link (broken on iOS/Android) → `getFullApiUrl`; doubled quotation marks (`quoteForDisplay()` in lib/utils.ts); backup quotes now match the picked category (server uses the app's `QuotesService` categories sports/historical/entrepreneurs/scientists/motivational).

### 2.6 New Reem (replaces the big Reem card)
- **Resting:** small sitting Reem (`Rudy_sitting_upright_transparent.png`) with his seat exactly on the banner's bottom line, legs hanging onto the page, **no name tag**. `.reem-perch` in index.css: `top: -103px` (seat is 71px down in the 72×96 box; HomeHeader starts 32px below the banner). "Hey Mo" kept in its original place with `pt-5` extra space so his feet don't crowd it.
- **Walk-in:** tap him or do something → he walks in from the left (`Rudy_walking_transparent.png`), stops in the event pose with a speech bubble **beside his head**, leaves after 7 s (tap bubble = leave). Position: **option C = 120 px below the status bar** (`top: calc(max(var(--safe-area-inset-top), env(safe-area-inset-top)) + 120px)`). Premium: same event reactions as before. Free: his idle lines + teaser + 🔥 Go Premium, at most once a minute for page activity (taps always). Reduced-motion = fade.
- `home.tsx` now sends events for free users too (Reem decides). Old floating-Reem code removed. Settings → Notifications: "Floating Reem" replaced by **"Reem Walks In"** (on by default, localStorage `reem_pop_in`).
- Mohammed tested on his iPhone (screenshots showed him mid-screen before the height change). **Option C not yet seen on his phone.**

## 3. To publish this work (Mohammed does the buttons)
1. **Replit:** pull `main`, then redeploy. When Replit shows a database change it should only **add columns `user_code` and `language`**. If it mentions truncate / delete / drop — STOP. (The server also adds both columns itself at startup, so the app works even if the change isn't applied first.) Confirm `REVENUECAT_WEBHOOK_SECRET` is set (Handoff 10 §4 item 16). After deploy: test Google, Apple and email sign-in.
2. **Phones:** `npm install && npm run build && npx cap sync`, then Xcode Archive / Android signed bundle. Versions in the repo: iOS **1.2.1 (build 1)**, Android **1.2.3 / versionCode 9** — ask whether those were already uploaded; if so bump.
3. Still pending from Handoff 10: Google Play **trader status declaration by Feb 1, 2027** (no personal address/phone).

## 4. Product decisions made this session
- Creator→user messaging: **opt-in "Send to the creator" design** (users choose to send a request; Mohammed replies from Developer Space; reply shows in their app and can become a reminder). Basic version ≈ 1 session; push notifications need Apple push key + Firebase (another session). **Scheduled for the build after this one.** Privacy policy + store privacy answers must mention it.
- Reem stop height: options A–D shown (24/72/120/168 px below status bar); chose B, then **C**.
- Dark mode name: **Concrete Grey**; banner navy; no logo outline.
- App rename brainstorm (no decision): Reem Says · Reem: Tough Love Reminders · No Excuses with Reem · Reem Keeps It Real · Real Talk Reminders · Hype & Heckle · Do It Already · Reem Gets You Going · Nudge, Push, Shove · Reem (+ subtitle "Reminders With Attitude"). Claude's picks: **Reem Says** or **Reem: Reminders With Attitude**; keep "Rude Reminders" in the store subtitle for search; renaming keeps the same listing/reviews; check stores + trademarks.

## 5. Open problems
1. **Photos vanish on every Replit redeploy.** Uploads are saved to the server disk (`attached_assets/`); Replit docs: "Any data saved to the filesystem will not persist after redeploying" (Autoscale/Reserved VM). Fix options: Replit Object Storage, or store images in Postgres (survives the move off Replit). Needs Mohammed's choice.
2. Voices not verified on real phones (swap names that sound wrong).
3. Remaining translations (2.4) + native-speaker check.
4. Old items from Handoff 10 §6 still open (countdown goals, premium = no ads, move off Replit, Apple token revoke, etc.).

## 6. Designs in progress (sketches — nothing in the app yet)
### A. Create screen as a "rolodex" of floating widgets — DEMO ONLY
- Live demo (Claude artifact, private to Mohammed): **https://claude.ai/artifact/57qKRCPNLt873FkLEUYTQE** ("Reem Rolodex Demo", version 7). Source copy: `Claude outputs/handoff_11_mockups/reem_rolodex_demo.html` in the repo folder.
- Four widgets: 1 Rudeness slider · 2 **main piece**: "What do you need to be reminded about?" + book + hours · 3 Voice/Photo/Quotes · 4 Create Reminder + Quick Reminder.
- Agreed behaviour: **vertical (up/down)**; focused widget **centred** (Mohammed rejected putting the first widget at the top and rejected "only below" stacking — he said revert, every widget starts in the middle); neighbours peek **above and below**, scaled .92/.84, faded .6/.3, blurred; the stack spreads to fill the screen ("more length of the rolodex, not bigger widgets"); demo opens on the main piece.
- **Firm swipe:** small touches never move the deck; on controls (slider, book, hours, tabs) a swipe must be >70px and 2.5× more vertical than sideways; elsewhere >14px to start; card follows the finger at 40% (15% at the ends); moves one step only, after >95px or a fast flick, 350 ms cooldown; tap a faded card or a side dot to jump. Book swipes left/right turn pages without moving the deck.
- On computers/iPad the demo shows inside an iPhone-sized frame (Mohammed thought he was seeing an iPad layout).
- Inspiration: "widget style" — big rounded dark card, one centred illustration, soft floating shadow (his screenshot used a real cigarette brand — use only own art like Reem or the logo rose). Ideas offered: home-screen widget, floating header card, reminder pop-up card, Concrete Grey cards.

### B. Graffiti "rudeness" picture above the Rudeness widget — PLANNING
- Above the Rudeness widget (first one, so nothing peeks above it) show a picture of **Reem acting out the chosen level**, swapping as the user slides.
- Style agreed: **spray-paint look only — NO drips, NO wall**; soft sprayed edges + light overspray; sits on the app's own background; **see-through PNGs**; the app adds a soft shadow (only for see-through images; if a picture has its own background, no shadow needed). Same size/framing/light across all five.
- Mohammed's own ideas: **Savage = Reem raising a fist toward a dummy figure; Sarcastic = Reem patting the dummy's head.**
- Proposed (awaiting his OK): Sympathy = arm around the dummy + tissue · Motivational = "YOU GOT THIS" sign · Sarcastic = head pat with a smirk · Harsh = finger wag in its face · Savage = raised fist, dummy bracing. Alternatives offered: blanket+tea / umbrella; pom-poms / coach whistle; slow clap / participation trophy; megaphone / taking the phone; kick off couch / ice bucket. Extras: level word sprayed in its colour (blue/green/yellow/orange/red), the same dummy reacting more as levels rise, small bounce on swap, Nice Reem Mode shows only friendly scenes.
- **Waiting on:** which dummy ("Lazy Me" sleepy hoodie blob [Claude's pick], crash-test dummy, or other) + final scene per level. **Then Claude writes 5 image prompts** (Mohammed generates the art himself) and builds it into the rolodex/app.

## 7. Next steps (ask Mohammed for order)
1. Answer 6B (dummy + scenes) → write prompts.
2. Decide whether to build the rolodex into the real app.
3. Reem's speech lines translated (next language batch), then remaining screens.
4. Photo storage fix (5.1).
5. Publish (section 3) when he's ready; then creator messaging in the following build.

## 8. Test setup that worked (cloud container scratchpad — rebuild if gone)
- Client copy in `scratchpad/app` kept in sync by checksumming the Mac's files and staging only changed ones; `npx vite build --outDir …`; mock API server `scratchpad/vis/serve.js <buildDir> <port>` (fixed fake user "Mo", free plan); Playwright via `NODE_PATH=$(npm root -g)` (iPhone 13 device).
- Real server tests: `scratchpad/srv/uc` = server copy, embedded Postgres (`scratchpad/pg/pg.mjs`; needs `chmod +x node_modules/@embedded-postgres/linux-x64/native/bin/*` and o+rx on parent dirs each time), base schema via `drizzle-kit push` from `srv/new`, start with `srv/start.sh <dir> <port> <pgport>` (NODE_ENV=production, fake keys). Note embedded PG 18 confuses drizzle-kit 0.30 on existing tables — add columns by hand there.

## 9. Mockups and demo (saved with this handoff)
Folder in the repo: **`Claude outputs/handoff_11_mockups/`** (also attached in the chat).
- `light_vs_concrete_grey.png`, `concrete_grey_preview.png` — Concrete Grey first version (light grey banner).
- `navy_header_compare.png`, `concrete_grey_navy_header.png` — navy banner; middle image (white logo outline) was REJECTED.
- `languages_home_es_ar_ja.png`, `languages_arabic_screens.png` — languages.
- `reem_slide_in_mockup.png` — first Reem mockup (approved idea; later: no name tag, greeting back in place).
- `reem_new_in_app.png`, `reem_seat_before_after.png` — real app, Reem on the banner line.
- `reem_position_options.png` — stop heights A–D (chosen: C).
- `rolodex_demo_screens.png`, `reem_rolodex_demo.html` — rolodex demo (phone + computer view) and its source.
