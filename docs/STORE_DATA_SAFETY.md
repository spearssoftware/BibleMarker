# App Store & Play Store Data-Safety Disclosures

Reference for filling in the **Apple App Privacy** labels (App Store Connect) and the
**Google Play Data safety** form. Reflects the 4.0 release: account-based cloud
sync (Cloudflare server + email-OTP accounts) and opt-in anonymous usage counts.

> Privacy policy URL for both stores: **https://biblemarker.app/privacy/**

## What the app actually collects

| Data | When | Where it goes | Linked to identity? | Purpose |
|------|------|---------------|---------------------|---------|
| Install UUID + app version + platform | Every launch, **all users** | `GET /config` → Cloudflare Flagship | Yes, once the user signs in to sync (see next row). Otherwise no | App functionality / remote config |
| Install UUID with the account | Only if user signs in to sync | D1 (`sessions`, `devices`) and the R2 paths of synced files, all keyed to account | Yes | App functionality (cross-device sync) |
| IP address | Any server call (`/config`, `/auth`, `/sync`, `/modules`, and `/events` when usage sharing is on) | Cloudflare edge | Not used to identify; abuse-prevention only | Security / rate limiting |
| Email address | Only if user creates a sync account | D1 (`accounts`) + Cloudflare Email Sending (delivery) | Yes | Account / authentication |
| Study content (annotations, notes, keywords, studies) | Only if user creates an account **and** enables sync | R2 blobs keyed to account | Yes (linked to account email) | App functionality (cross-device sync) |
| Session tokens (hashed) | After sign-in | D1 (`sessions`, SHA-256 only) | Yes | Authentication |
| App settings, including the ESV API key if one was added | Only if user creates an account **and** enables sync | R2 blobs keyed to account | Yes | App functionality (cross-device sync) |
| Usage counts (event name, feature tag, app version, platform, per-launch random session ID) | Only if user turns on "Share anonymous usage data" (**off by default**) | `POST /events` → Cloudflare Analytics Engine, about 3 months | No | Analytics |
| NASB download log (module, time, country) | Only if user downloads NASB | Worker log | No | Lockman license reporting |

Key framing: **a user who never signs in shares only the install UUID + version + platform + (edge-level) IP.** Email, study content and settings are collected *only* after explicit account creation and sync opt-in. Usage counts are collected *only* after the separate usage-sharing opt-in.

## Apple — App Privacy (App Store Connect)

Data types to declare:

- **Contact Info → Email Address**
  - Collected: Yes (sync accounts only)
  - Linked to user: Yes
  - Used for tracking: **No**
  - Purposes: App Functionality (authentication)
- **User Content → Other User Content** (study annotations/notes)
  - Collected: Yes (sync users only)
  - Linked to user: Yes
  - Used for tracking: No
  - Purposes: App Functionality
- **Identifiers → Device ID**
  - Collected: Yes (the install UUID, all users)
  - Linked to user: **Yes** (signing in to sync stores the install UUID with the account, next to the email.
    Apple has one answer for all users, so it is Yes even though it is not linked for users who never sign in)
  - Used for tracking: No
  - Purposes: App Functionality
- **Usage Data → Product Interaction**
  - Collected: Yes (only when "Share anonymous usage data" is on)
  - Linked to user: **No** (the session ID is random, made new at each launch, and never sent with the install UUID or account)
  - Used for tracking: No
  - Purposes: Analytics
  - Being opt-in does not exempt it: Apple's optional-disclosure rule needs every criterion met,
    including the user submitting the data each time.
- **Diagnostics:** None collected.

"Used for tracking" is **No** across the board — we don't share data with brokers or use it for cross-app/cross-site advertising.

## Google Play — Data safety form

- **Data collection:** Yes. **Data sharing:** No (service providers acting on our
  behalf — Cloudflare — are processors, not third-party "sharing" under
  Play's definition).
- **Encryption in transit:** Yes (HTTPS/TLS).
- **User can request deletion:** Yes — in-app account deletion (Settings → Backup & Sync) plus
  contact email.

Data types:

- **Personal info → Email address** — Collected, not shared. Purpose: Account management. Optional (sync only).
- **App activity → App interactions** — Collected, not shared. Purpose: Analytics. Optional (usage sharing only).
- **App activity → Other user-generated content** — Collected, not shared. Purpose: App functionality. Optional (sync only).
- **Device or other IDs** — Collected, not shared. Purpose: App functionality (remote config, and sync if signed in). Always (install UUID).

## Notes / gotchas

- The install UUID is regenerated if the local DB is wiped; it is **not** an Apple
  IDFA / Android Advertising ID and must not be declared as one.
- Sign-in emails go out through Cloudflare Email Sending, which only ever handles the
  email address + the one-time code (to deliver it).
- Crossway (ESV) calls go device → Crossway directly with the user's own key; we never
  see them — disclose as the user's relationship with Crossway, not ours.
- The usage-sharing choice is part of the synced preferences, so turning it on applies to every
  device signed in to the same account.
- The review prompt is each store's own (StoreKit, Play In-App Review). A rating or review goes
  from the user to the store and never reaches the app or our servers, so neither form above
  declares it. The app keeps only a count of days used, the last day used and the date it last
  asked, on the device.
