# Yakunex Hub — Release Changelog

All notable changes to **Yakunex Hub** follow the 4-part Capital-`V` Versioning Standard (**`V<MAJOR>.<FEATURE>.<IMPROVEMENT>.<FIX>`**):
- **1st – `MAJOR` (`VX.0.0.0`)**: Full Update — ප්‍රධාන Release / සම්පූර්ණ පද්ධති වෙනසක් (e.g., Architecture redesign).
- **2nd – `FEATURE` (`V0.X.0.0`)**: New Additions — අලුත් Features එකතු කිරීම (e.g., New Dashboard, Jibble Time Tracker).
- **3rd – `IMPROVEMENT` (`V0.0.X.0`)**: Enhancements — UI/UX, Security, Performance වැඩිදියුණු කිරීම (e.g., UI redesign).
- **4th – `FIX` (`V0.0.0.X`)**: Bug / Error Fix — Bugs, Errors නිවැරදි කිරීම (e.g., Login error fix).

Use `node scripts/bump-version.mjs <major|feature|improvement|fix>` to bump versions.

---

## [V0.2.3.1] - 2026-12-19
### Fixed (Bug Fixes & Dead CSS Cleanup)
- **Fixed `Asia/Colombo` Daily/Monthly Rollover Bug in Time Tracker API (`workspace.service.ts`)**: `listTimeEntries` now derives `todayPrefix`, `monthPrefix`, and each entry's date strictly via `colomboClock(...)` (`UTC+05:30`) with a finite-timestamp guard so entries logged between `00:00–05:30 AM` SLT never land in the wrong day/month and invalid timestamps cannot throw `RangeError`. Added regression unit test coverage in `workspace-full.spec.ts`.
- **Fixed Browser-Local Timezone Bug in Weekly Timesheet (`jibble-time-tracker.tsx`)**: Rebuilt `weekDays` calculation using Colombo-shifted UTC (`+330m`, `getUTCDay()`, `Date.UTC(...)`) so the Mon–Sun week strip never shifts on non-SLT browsers or during `00:00–05:30 AM` SLT.
- **Removed Orphaned CSS Class (`globals.css`)**: Deleted the unused `.liquid-video-pod` rule left over after `V0.2.2.0` migrated meeting video tiles to `.broadcast-pod`.

---

## [V0.2.3.0] - 2026-12-19
### Added & Rebuilt (100% Jibble-Grade Time Tracker)
- **Brand-New Modular `JibbleTimeTracker` (`jibble-time-tracker.tsx`, `workforce-views.tsx`)**: Completely rebuilt `/time-tracker` to match Jibble's signature workflow and UX while staying synced to Yakunex's Executive Studio theme:
  - **Jibble Hero Time Clock Deck**: Live `HH:MM:SS` clock, color-coded `READY` / `CLOCKED IN` / `ON BREAK` status pills, signature Emerald `Start Timer` / Amber `Break` / `Switch` / Ruby `Stop` buttons, auto GPS verification chip, billable toggle, and **Regular (8h) vs Overtime (>8h)** progress bar.
  - **1-Tap Quick Activity Switcher Pills**: Switch seamlessly between `Development`, `Testing / QA`, `Design`, `Meeting`, `Research`, `Documentation`, `Support`, and `Management` mid-shift via `/time-entries/switch`.
  - **Live "Who's In" Team Presence Strip**: Real-time avatar chips with Emerald (`In`) / Amber (`Break`) status dots and active project tags.
  - **4 Jibble Views**: **Daily Timeline** (`06:00–22:00` visual color-coded activity bar + chronological punch stream + `Log Gap`), **Weekly Timesheet Matrix** (Mon–Sun with daily OT >8h calculation & 1-click Submit Week), **Projects & Activities Analytics** (visual hour distribution bars), and **Filterable Entry Log** with search, status filters, CSV & branded PDF export.
  - **Quick Duration Manual Entry Chips**: `15m`, `30m`, `1h`, `2h`, `4h`, `8h` instant presets.

---

## [V0.2.2.0] - 2026-12-19
### Security & Privacy (Strict Recipient-Only Notification Targeting)
- **Fixed Private Meeting Notification Leaks (`workspace.service.ts`)**: `pushMeetingNotification` now delivers invited-only meetings strictly to `[...invitedUserIds, organizerId, ...coHostIds, ...participants]` (excluding `removedUserIds`) without falling through to `allowedRoles`.
- **Fixed Approval, Profile & DP Notification Broadcasts (`workspace.service.ts`)**: Restricted `createApproval` notifications to `['SUPER_ADMIN', 'ADMIN', 'PROJECT_MANAGER']` (and `['SUPER_ADMIN', 'ADMIN']` for `PROFILE_CHANGE`/`PROFILE_UPDATE`/`DP_CHANGE`), removed `PROJECT_MANAGER` from DP approvals, restricted `requestProfileChange` strictly to HR/Super Admin (previously leaked to everyone!), and stopped direct `targetUserId` alerts from leaking even to Super Admin.
- **Secured `markNotificationRead` & Targeted Announcements (`workspace.service.ts`)**: Verified `isNotificationVisibleToActor` before marking notifications read, added optional `allowedRoles`/`targetUserIds` targeting to `createAnnouncement`, and added comprehensive Jest privacy tests (`workspace-admin-data.spec.ts`).

### Redesign & Layout Bug Fixes (Executive Broadcast Studio)
- **Brand-New Executive Broadcast Studio Meeting UI (`globals.css`, `meeting-studio.tsx`, `collab-control-views.tsx`)**: Replaced noisy purple/cyan meeting blobs with a crisp architectural **Obsidian Matte `#07090E` + Burnished Warm Amber `#E8AD40`** broadcast stage featuring a subtle dot-grid canvas, single-row `h-14` Broadcast Header, framed `rounded-[18px]` Video Pods, responsive slide-over drawer (mobile overlay + docked desktop rail), and grounded 3-zone Console Footer.
- **App-Wide Layout, Height & Margin Bug Fixes (`app-shell.tsx`, `studio-quick-dock.tsx`, `chat-view.tsx`, `meeting-studio.tsx`)**: Removed excessive `pb-24` gap on `/meetings` and `/chat`, hid the desktop floating `StudioQuickDock` on `/chat` so it never covers the message composer, removed `-mx-1` negative margin in `chat-view.tsx`, fixed invalid `w-76` and `py-0.2` classes in `meeting-studio.tsx`, and aligned `h-[calc(100dvh-5.75rem)]` across Chat & Meetings for zero double-scrolling.

---

## [V0.2.1.1] - 2026-12-19
### Cleanup, Fixes & Testing
- **Removed Dead Code & Unused Dependencies**: Deleted unused legacy Leaflet/OpenStreetMap component (`live-location-map.tsx`), removed unused `leaflet` and `@types/leaflet` packages from `apps/web/package.json`, removed unused `.glass-card` CSS rule, removed stale `apps/web/tsconfig.tsbuildinfo`, and updated stale legacy Zoom/WhatsApp comments and nav descriptions (`nav.ts`, `alerts.ts`, `meeting-studio.tsx`, `chat-view.tsx`).
- **Fixed Silently Ignored Tailwind v3 Classes (`tailwind.config.ts`)**: Added missing spacing tokens (`4.5`, `7.5`, `8.5`, `9.5`, `13`) and opacity steps (`8`, `12`, `14`, `18`, `22`) so all Executive Studio & 3D Liquid Glass icons, borders, pill heights, and amber tints render with exact precision.
- **Fixed Timebox Background-Tab Drift (`studio-timebox-pill.tsx`)**: Anchored countdown ticks to wall-clock `endsAtRef` (`500ms` interval) so the timer never drifts when tabs are throttled.
- **Fixed Supabase Health Guard UI & Signal Count (`supabase-health-guard.tsx`, `workspace.service.ts`)**: Fixed literal backticks around `msig:*` in JSX, aligned `getSupabaseHealth` stale-signal count with `runSupabaseCleanup`'s `>120s` cutoff, pruned expired in-memory `meetingSignals` buckets on cleanup, and added Jest unit test coverage for Super Admin RBAC (`workspace-admin-data.spec.ts`).

---

## [V0.2.1.0] - 2026-12-18
### Added (Next-Gen Executive Spatial Meeting Studio)
- **Live Agenda, Action Items & 1-Click Task Creator (`studio-agenda-panel.tsx`)**: Replaced plain meeting notes with an interactive **Studio Brief** panel — add and check off live agenda items, push any action item straight into Yakunex Tasks (`POST /api/tasks`) with 1 click, write shared minutes, and copy/download a formatted Executive Brief (`.md`).
- **Live Agenda Timebox Countdown (`studio-timebox-pill.tsx`)**: Added a floating Top HUD Timebox timer (`5m`, `10m`, `15m`, `30m` sprints) with warm-amber warning, urgent ruby pulse under 60s, and Web Audio chime on completion (zero server/DB overhead).
- **4 Executive Studio Ambiance Themes (`meeting-studio.tsx`)**: Added instant 1-tap studio lighting presets (`Obsidian Gold`, `Midnight Aurora`, `Warm Bronze`, `Stealth OLED`) right in the Top HUD.
- **Quick Studio Status Signals (`meeting-studio.tsx`)**: Added 1-tap `BRB ☕`, `Agree ✅`, `Wrap Up ⏱️`, and `Great Point ✨` live studio signals over DataChannel/reactions.
- **1-Click Executive Studio Launch Templates (`collab-control-views.tsx`)**: Added `Executive Daily Standup (15m)`, `Client Pitch & Demo Studio (45m)`, and `Architecture & Delivery Review (60m)` quick-launch cards to the Meetings Command Deck.
### Fixed & Polished (`v0.2.1.0`)
- **Persistent + Cross-Peer Synced Agenda (`studio-agenda-panel.tsx`, `meeting-studio.tsx`)**: Persisted live Agenda & Action Items to `localStorage` per `roomCode` and synced changes live across participants via LiveKit DataChannel (zero extra Supabase writes).
- **Cross-Peer Synced Timebox Timer (`studio-timebox-pill.tsx`, `meeting-studio.tsx`)**: Broadcasted start/pause/clear timer events over DataChannel/signals so every participant sees the exact synchronized countdown.
- **Ambiance Persistence & 3D Liquid Glass Dialogs (`meeting-studio.tsx`)**: Persisted `studioAmbiance` in `localStorage` and replaced all legacy `window.prompt` / `window.confirm` popups (rename self, rename peer, transfer host) with inline 3D Liquid Glass modals.
- **Project Picker in Quick Task Actions (`studio-agenda-panel.tsx`, `command-palette.tsx`)**: Added optional target Project selector dropdowns to both Meeting `+ Task` and `Ctrl+K` Quick Create Task, and aligned all `package.json` versions to `0.2.1`.

---

## [V0.2.0.0] - 2026-12-18
### Major System Redesign — Executive Neo-Luxury Studio
- **Executive Neo-Luxury Studio Design Language (`globals.css`, `card.tsx`, `button.tsx`)**: Replaced the legacy flat UI across all 15+ modules with Deep Obsidian Graphite (`#090B10` / `#12151E`), Warm Architectural Alabaster (`#F4F2EC`), Burnished Warm Amber-Gold (`#E8AD40` / `#F6CB6E`) accents, specular Bento surfaces, and frosted multi-layer glass docks.
- **Collapsible Frosted Glass Sidebar & Floating Studio Quick-Action Dock (`app-shell.tsx`, `sidebar.tsx`, `topbar.tsx`, `studio-quick-dock.tsx`)**: Replaced the fixed sidebar with a spring-animated collapsible icon-rail / studio navigation sidebar (persisted across sessions), centered desktop Floating Quick-Action Pill Bar (`Command ⌘K`, `Studio`, `Tasks`, `Chat`, `Time`, `Instant Meet`), and a Mobile-First Frosted Glass Bottom Navigation Dock.
- **Bento Command Dashboard & Focus Studio Timer (`dashboard/page.tsx`, `focus-studio-widget.tsx`)**: Upgraded both Admin and Employee dashboards with an Executive Bento Command Hero and built-in `25m Focus` / `50m Deep` / `5m Break` Pomodoro Studio Timer.
- **Smart Global Command Center (`command-palette.tsx`)**: Upgraded `Ctrl+K` into a categorized Neo-Luxury Command Center with inline **Quick Create Task**, Instant Spatial Meeting launch, Theme & Sidebar layout toggles, and Super Admin Supabase Guard shortcut.
- **System Health & Supabase Live Usage Guard (`supabase-health-guard.tsx`, `GET /api/admin/supabase-health`, `POST /api/admin/supabase-cleanup`)**: Added real-time `workspace_state` per-module KB footprint inspection, stale `msig:*` signal counter, `blob:*` / `AuditLog` telemetry, and a 1-click Free-Tier Optimizer & Cleanup tool for Super Admins.

---

## [v1.5.4] - 2026-12-18
### Fixed (Meeting Video Connection Reliability)
- **Cross-Peer Signal Hydration (`workspace.service.ts`)**: Hydrated fetched Supabase `msig:*` rows into the in-memory `meetingSignals` bucket and bypassed the per-room DB read coalesce window on initial join (`after === 0`) so P2P SDP offers/answers/ICE candidates are never missed across participants while keeping DB reads minimal.
- **SFU vs P2P Isolation (`meeting-studio.tsx`)**: Guarded P2P `peer-joined`, `need-offer`, `offer`, `answer`, and `ice-candidate`/`ice-batch` handlers when LiveKit SFU is active so ghost P2P connections cannot overwrite `peerConnStates` or conflict with SFU video streams, and explicitly subscribed on `RoomEvent.TrackPublished`.
- **Instant Remote Video Rendering & Camera Handoff (`meeting-studio.tsx`)**: Allowed `ParticipantTile` to display live unmuted remote video tracks immediately without waiting for the next server room poll to flip `camOn`, and added a `350ms` hardware settle retry on initial `getUserMedia` after `PreJoinGreenRoom` releases the webcam lock.

---

## [v1.5.3] - 2026-12-18
### Performance (Ultra-Low Supabase Free-Tier Footprint)
- **Eliminated Serverless Cold-Start DDL & Full Avatar Dumps (`prisma.service.ts`)**: Skipped `ensureCompanyIds()` (which ran `ALTER TABLE` + downloaded all `User` rows including base64 `avatarUrl`s) and `ensureDatabaseRls()` DDL loops on production Vercel serverless cold starts (opt-in via `RUN_BOOT_MIGRATIONS=true`), and extended `userCache` TTL to `15 minutes`.
- **Eliminated 2-Second Global Notification Poll (`meeting-alert-listener.tsx`)**: Changed `fallbackTimer` from `2s` to `60s` (disabled while SSE is live), throttled window `focus` refreshes to `60s`, and raised SSE reconnect backoff to `15s`.
- **Smart GPS Persistence & Throttled Shell Polls (`workspace.service.ts`, `attendance-assistant.tsx`)**: Stopped rewriting `workspace_state` on stationary GPS pings (persists immediately on geofence events/status changes, >= 30m movement, or every 5 minutes), raised background `persistState` debounce to `8s`, raised `/attendance/my-rules` poll to `5 minutes` (with `30s` live-sync throttle), and raised GPS cadence to `2m / 3m` heartbeat.
- **Reduced RBAC DB Queries (`rbac.service.ts`)**: Extended `effectivePermissions` cache TTL from `60s` to `10 minutes` and reused `findActiveUserCached()` instead of running a separate `user.findUnique` query.

---

## [v1.5.2] - 2026-12-18
### Fixed (Meeting Video Stuck on "Connecting")
- **LiveKit SFU Disconnect-Reconnect Loop (`meeting-studio.tsx`)**: Replaced the unstable `room.breakoutRooms` array reference in `initSfu`'s `useEffect` dependency array with a stable primitive `activeBreakoutRoomCode` string so room polls no longer disconnect and reconnect LiveKit every 2 seconds.
- **LiveKit `adaptiveStream` Paused Video Fix (`meeting-studio.tsx`)**: Disabled `adaptiveStream` on the LiveKit `Room` because `VideoCanvas` binds `el.srcObject` directly (rather than calling `track.attach(el)`), preventing LiveKit from pausing remote video streams at `0x0`, and added `loadedmetadata` + track `unmute` autoplay hooks in `VideoCanvas`.

### Performance (Massive Supabase Free-Tier Load & Egress Reduction)
- **Eliminated 1.2s Notification SSE DB Hammer (`workspace.controller.ts`)**: Reduced `streamNotifications` cross-instance fallback poll from `1.2s` with `force=true` to `30s` with `force=false` (in-process push remains instant via `onNotificationEvent`).
- **Eliminated 15s Full-Avatar Egress Drain (`workspace.service.ts`)**: Extended `refreshAvatarCache` TTL from `15s–60s` to `15 minutes` (own uploads update cache immediately) and stopped forcing avatar table scans during snapshot syncs.
- **Eliminated 250ms Meeting Signal Storm (`meeting-studio.tsx`, `workspace.service.ts`)**: Stopped treating SFU mode (`pcsRef.size === 0`) as `hasPendingPeers`, routed ephemeral SFU DataChannel events (reactions, whiteboard, captions) without redundant Supabase writes, raised SFU signal poll cadence from `250ms` to `15s` (`6s` fallback), throttled `pollMeetingSignals` DB reads to `1.2s` with `take: 150`, and debounced background `persistState` writes by `2s`.
- **Compacted `workspace_state` Snapshot & Background Polls (`workspace.service.ts`, `use-live-sync.ts`, `attendance-assistant.tsx`)**: Capped chat history (`300`/channel), notifications (`150`), ended meeting retention (`60` with inline base64 chat attachments stripped), and GPS `locationTrail` (`20` points, 3-day retention); increased `syncSnapshotFromSupabase` cooldown (`15s`), `syncMeetingsFromDb` (`8s`), `useLiveSync` fallback (`45s`), and GPS ping cadence (`60s` / `120s` heartbeat).

---

## [v1.5.1] - 2026-11-26
### UI & UX (Yakunex Spatial 3D Liquid Glass Identity)
- **Apple 3D Liquid Glass Optical Design System (`globals.css`)**: Introduced Yakunex's signature visionOS / iOS 26 multi-layer specular glass primitives (`liquid-spatial-canvas`, `liquid-glass`, `liquid-glass-popover`, `liquid-glass-dock`, `liquid-orb`, `liquid-orb-gold`, `liquid-orb-ruby`, `liquid-video-pod`, `liquid-surface-adaptive`, `liquid-chat-canvas`, `liquid-bubble-own`, `liquid-bubble-peer`) with optical top-rim refraction, frosted backdrop blur/saturation, inner depth bevels, and tactile spring micro-interactions.
- **Yakunex Spatial Studio Redesign (`/meetings`, `/meet`, `MeetingStudio`)**: Replaced Zoom-style orange/blue lobby buttons and full-width black top/bottom bars with Yakunex's bespoke Spatial Command Deck, Spatial Mirror Pre-Join Check, Guest & Waiting Lounge capsules, floating Top HUD pills (`Orbital` / `Cinema` stage modes + 1-tap studio code), 3D Spatial Video Pods with concentric aura rings, floating Spatial Inspector, and a centered visionOS 3D Liquid Glass Control Dock (`Present`, `Suite`, `Spatial Shield`, `Spatial Board`, `Camera Studio`, `Spatial Breakout Pods`, `Polls & Q&A`).
- **Yakunex Liquid Glass Chat Redesign (`/chat` & In-Meeting Studio Chat)**: Replaced WhatsApp-style beige/dark backgrounds and green bubbles with an aurora-diffused `liquid-chat-canvas` stage, Champagne-Gold 3D glass own-message bubbles (`liquid-bubble-own`), frosted crystal peer bubbles (`liquid-bubble-peer`), `Whisper` direct-message pills, and floating 3D glass pill composers — with zero changes to backend APIs, WebRTC/LiveKit media logic, or other workspace modules.

---

## [v1.5.0] - 2026-11-25
### Security (World-Class Zero-Trust Hardening)
- **HKDF Cryptographic Key Separation (`RFC 5869`)**: Domain-separated signing and encryption keys for Access JWTs, Password-Reset/Invite JWTs, Meeting Guest HMAC tokens, Tamper-Evident Audit Chain HMACs, and AES-256-GCM 2FA secrets.
- **Zero-Leak Password Recovery & Strict JWT Enforcement**: Removed `resetToken`/`resetUrl` from `POST /api/auth/forgot-password` responses, enforced `typ === 'access'` + session fingerprints in `JwtAuthGuard` (blocking reset/invite token auth bypass and instantly revoking active tokens on password, role, or status change), and enforced `mustChangePassword` at the API guard layer.
- **Authenticator App Two-Factor Authentication (`RFC 6238 TOTP`) & Step-Up Auth**: Added TOTP 2FA setup, QR/URI provisioning, 8 single-use recovery codes, login OTP challenge, and Super Admin password step-up verification for Data Manager purges.
- **Global CSRF Shield, XSS Attachment Firewall & Public Rate-Limiting**: Added cookie-mutation Origin/`Sec-Fetch-Site`/`X-Requested-With` CSRF middleware, strict MIME & Data-URL sanitization across Chat, Meetings, Documents, and Avatars, `YH-XXXX-XXXX` high-entropy room codes, guest-verified TURN ICE config, HSTS + CSP headers, and complete `sessionStorage` cache wipe on logout.
- **GPS Privacy Isolation & Tamper-Evident Audit Chain**: Restricted team live GPS coordinates, trails, and breach counts on `GET /api/attendance` to Super Admin, HR (`ADMIN`), and `PROJECT_MANAGER`, and added HMAC-SHA256 hash chaining (`prevHash` → `hash`) to every `AuditLog` entry.

### Added & Improved
- **Google Maps Live Tracking Everywhere**: Upgraded `TeamLocationMap`, `AttendanceView`, and `AttendanceRulesSettings` to Google Maps (supporting both dynamic Super Admin `googleMapsApiKey` JS SDK mode with smooth in-place marker movement, Road/Satellite toggle, Auto-Follow, and pin-drop geofencing, plus instant key-free Google Maps live mode).
- **Jibble-Grade Time & Location UX**: Live ticking `HH:MM:SS` shift clock, pre-clock-in GPS zone distance checker, project/activity tagging & live activity switching on shifts, floating active-shift pill across pages, and interactive `All In / Working / On Break / Outside Zone / Out` roster synced with Google Maps.

### Fixed
- **Sri Lanka (`Asia/Colombo`) Shift Rollover & Attendance Bugs**: Unified all attendance, live-location, break, clock-out, and geofence sweep dates on `colomboClock().date` (fixing the `05:30 AM` UTC rollover bug), removed the stale `'2026-11-08'` fallback record, accumulated active break minutes on clock-out, and aligned initial clock-in geofence status with tracked role radius (`50m`).

---

## [v1.4.1] - 2026-11-22
### Added
- **Jibble-Style Intern Geofence & Live Attendance Rules**: Office GPS zone check (`50m` default radius with GPS accuracy hysteresis), 5-minute outside-zone grace window before unauthorized absence + HR/Super Admin alert, automatic late short-leave recording after `08:30`, work-day clock-in reminders (`08:15` & `08:30`), and tracking-lost alerts.
- **Team Live Location Map & Attendance Calendar**: Interactive live team location map (`team-location-map.tsx`), monthly attendance calendar (`attendance-calendar.tsx`), floating attendance assistant (`attendance-assistant.tsx`), and Super Admin attendance rules settings (`attendance-rules-settings.tsx`).

---

## [v1.3.1] - 2026-11-22
### Fixed
- **Profile Access & Approval Governance**: Restricted profile data editing to Super Admin, Admin, and HR (`HR` / `Admin` edits route to Super Admin approval in Approval Center; Super Admin edits apply immediately).
- **DP Approval Workflow**: Allowed all employees to customize and upload their own DP while routing non-HR/Admin DP uploads to HR / Super Admin approval before publishing.
- **Profile UI Cleanup**: Removed the Sri Lanka Payroll, EPF & Bank SLIPS Details section from `/profile`.

---

## [v1.3.0] - 2026-11-22
### Added
- **Interactive Profile Picture (DP) Customizer**: Added drag-to-reposition, zoom slider (`100%–300%`), 90° rotation, circular framing guide, and crisp 256×256 JPEG export before uploading.
- **Super Admin Module Access & Admin Tools**: Live per-role sidebar visibility rules (`SHOWN` / `LOCKED` / `HIDDEN` via `/api/module-access`) and Super Admin workspace management tools.

### Fixed
- **Global DP Sync Across All Surfaces**: Added `avatarUrl` to `toAuthUser()` in `AuthService` and switched `AuthProvider.reload()` to uncached `liveGet('/auth/me')` so uploading a new DP updates Sidebar, Topbar, Chat, Users, and Profile immediately.
- **Profile Header Cleanup**: Removed the truncated employee selector dropdown from the `/profile` header.

---

## [v1.2.1] - 2026-11-22
### Security & Reliability
- **LiveKit SFU Enforced Screen-Share Approval**: Default meeting `screenShareMode` is now `APPROVAL_REQUIRED`; LiveKit `canPublishSources` and `RoomServiceClient.updateParticipant` enforce screen-share permissions live at the media server level, and clients require server acceptance before announcing or rendering remote screen shares.
- **Meeting Camera / Mic / TURN Reliability**: Added a 4-second local media change grace window to prevent stale polls from reverting mic/cam toggles, triggered ICE restarts when dynamic TURN servers load behind strict NATs, and tuned default video startup to 720p @ 24fps.

---

## [v1.2.0] - 2026-11-22
### Added
- **WhatsApp-Grade Team Chat Rewrite**: Per-user unread counts (`chatReads` + `POST /api/chat/channels/:id/read`), `lastMessage` previews, `ALL / UNREAD / DIRECT / GROUPS` filters, mobile split-screen view, optimistic message sending with retry, auto-linkified URLs, and peer DM names/avatars.
- **Real-Time Meeting Push Stream ("Doorbell" SSE) & 3G ETag Optimization**: `GET /api/meetings/:id/stream` and guest push streams wake calls instantly while `?etag=...` returns compact `{ unchanged: true }` responses on 3G.
- **Super Admin Meeting Deletion & Cleanup**: `DELETE /api/meetings/:id` and `DELETE /api/meetings/ended` with audit logging, final non-restartable ended meetings, and instant 403 waiting-room stop.

---

## [v1.1.1] - 2026-11-22
### Performance & UX
- **Silent, Instant Live-Sync**: Replaced per-component SSE connections with a single shared `/api/workspace/live-stream` connection per tab and `isSilentRefresh()` background updates so views never flash loading skeletons during live refreshes.
- **Request Deduplication & Smart Polling**: Shared concurrent `liveGet` calls within 1s across widgets (excluding `/meetings` signaling) and scaled down backup polling when SSE streams are healthy.

---

## [v1.1.0] - 2026-11-22
### Added
- **Role-Based "My Day" Daily Workspace** (`GET /api/my-day` + `My day`, `Team`, `HR desk`, and `Company` dashboard panels with blocker reporting, daily standup, intern reflection, and bulk approval actions).
- **Global `Ctrl+K / ⌘K` Command Palette** for instant navigation and daily actions (Clock in/out, Break, Stop timer, Request leave, Instant meeting for non-interns).
- **Chat Channel Deep-Link** (`/chat?channel=<id>`) for direct jump-in from My Day.

---

## [v1.0.0] - 2026-11-22
### Initial Production Baseline Release
- Enterprise RBAC & 6-Tier Access Control (Super Admin, Admin, Management/HR/PM/ACC, Core Staff, Intern).
- Full Workforce Suite: Attendance with Office GPS Geofencing, Live Time Tracker, Leave Management (with 10-day Intern cap & Sri Lanka Poya/Mercantile Calendar), Sri Lanka APIT + EPF/ETF/SLIPS Payroll v2.
- Delivery & Project Suite: Projects, Jira-style Drag-and-Drop Kanban Tasks, Sprints & Burndown, Bugs & QA, Versioned Documents, External Client Portal, GitHub PR Webhook HMAC integration.
- Collaboration Suite: Role-based Team Chat, Zoom-grade LiveKit SFU/Mesh Video Meetings with 3G adaptive bitrate, Waiting Room, Passcode & Private Chat isolation.
- Enterprise Finance & Governance: Client Tax Invoicing (SSCL 2.5% + VAT 18%), Approval Center, Assets, Performance, Security Audit Logs, Active Sessions, and 3-way serverless snapshot concurrency merge.
- System-wide Semantic Versioning baseline (`v1.0.0`) across Web, API, PDF exports, Client Portal, and Health endpoints.
