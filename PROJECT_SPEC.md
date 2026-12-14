# QRForge — Project Rules, Business Logic & Functional Specification

> **Document Purpose:** Authoritative specification defining all product rules, business logic, pricing, Razorpay billing, Static vs. Dynamic QR behavior, subscription-gated analytics, admin controls, customization features, theme system, database schema, and API contracts for the **QRForge Dynamic QR Code Platform**.

---

## 1. System Overview & Technology Stack

### 1.1 Architecture
QRForge is a TypeScript npm-workspaces monorepo separated into three packages:

| Workspace | Stack | Responsibility |
|---|---|---|
| `packages/shared` | TypeScript, Zod, `qrcode` | Shared validation schemas, URL/SSRF guards, QR payload builders, deterministic SVG QR renderer, scanability/contrast calculator |
| `apps/backend` | Node.js v22, Express.js, Prisma ORM, PostgreSQL, Sharp, PDFKit, Razorpay SDK | REST API (`/api/v1`), `/r/:shortCode` redirect engine, JWT + Google OAuth + Env Admin auth, Razorpay billing & webhooks, analytics aggregation, S3/Cloudinary/local storage |
| `apps/frontend` | Next.js (App Router), React 19, Tailwind CSS, Recharts, Lucide Icons | Responsive SaaS UI, Dark/Light theme, QR Generator Studio, Dashboard, Subscription-Gated Analytics, Razorpay Checkout, Admin Panel, Hosted vCard (`/v/:shortCode`) |

### 1.2 Live Deployment Topology
- **Frontend (Netlify):** `https://easeqr.netlify.app` (`apps/frontend`)
- **Backend & Redirect Engine (Render):** `https://qr-djcp.onrender.com` (`apps/backend`)
- **Database (Render PostgreSQL):** Managed PostgreSQL (`DATABASE_URL`)

---

## 2. Core QR Code Rules: Static vs. Dynamic

### 2.1 Unified Redirect Architecture ("Each QR is Dynamic-Backed")
- **Core Rule:** Every QR code generated on QRForge is assigned a unique UUID (`id`), a cryptographically random 9-character `short_code`, and a permanent redirect URL:
  `https://<QR_REDIRECT_BASE_URL>/r/<short_code>`
- **Why:** Even when a user creates a **Static** QR code, encoding `/r/<short_code>` inside the QR matrix means the printed QR image **never needs to change** if the user later pays to unlock editing (`STATIC → DYNAMIC`).
- *(Exception Transparency Note: Pure offline `WIFI:` direct-payload codes may optionally be offered if native offline OS Wi-Fi auto-join is requested, because iOS/Android cameras require `WIFI:` strings directly in the QR matrix; otherwise all platform QRs use `/r/<short_code>`.)*

### 2.2 Static vs. Dynamic Functional Rules

| Rule / Behavior | **Static QR (`qr_mode = STATIC`)** | **Dynamic QR (`qr_mode = DYNAMIC`)** |
|---|---|---|
| **Creation Quota (Free User)** | **Unlimited** | **10 Free Dynamic QRs** per account |
| **Creation Quota (Paid Subscription)** | **Unlimited** | **Unlimited** |
| **Pay-Per-QR Option** | — | **₹9 per QR** to create beyond 10 free OR unlock 1 Static QR |
| **Destination Editing** | **Locked (Not Editable)** until user pays (`₹9` unlock or active Subscription) | **Fully Editable anytime** (with version history & 1-click restore) |
| **Encoded Image & URL Stability** | Permanent `/r/:shortCode` never changes if unlocked later | Permanent `/r/:shortCode` and QR image never change on destination edits |
| **Active / Pause Status Toggle** | Allowed | Allowed (`410 Gone` page when paused) |
| **Scan Analytics** | **Gated (Subscription Only)** — scans are logged, charts/metrics require active subscription | **Gated (Subscription Only)** — full analytics require active subscription |

### 2.3 Static-to-Dynamic Unlock Workflow
1. User on the Free plan has created a `STATIC` QR code (or exhausted their 10 free `DYNAMIC` QRs).
2. Clicking **Edit Destination** on a `STATIC` QR displays a lock prompt with two options:
   - **Unlock This QR Only — ₹9 (One-Time)** via Razorpay → flips `qr_codes.qr_mode = 'DYNAMIC'`, sets `is_unlocked_paid = true`, records a `qr_unlocks` row, and immediately enables destination editing for that QR **without altering its `short_code` or printed QR image**.
   - **Upgrade to Unlimited Subscription** (`₹99/mo`, `₹349/6mo`, or `₹599/yr`) via Razorpay → enables creating unlimited Dynamic QRs, editing any existing Static/Dynamic QR, and viewing full analytics.
3. **Backend Enforcement:** `PATCH /api/v1/qr-codes/:id/destination` MUST reject requests (`403 PAYMENT_REQUIRED`) whenever `qr_mode === 'STATIC'` and the user lacks both an active paid subscription and a paid per-QR unlock.

---

## 3. Supported QR Types (10 Core Types + Expanded Features)

1. **Website URL** (`http://` / `https://` validated redirect)
2. **Custom Text** (hosted text view `/t/:shortCode` so it remains unlockable, or optional offline raw text)
3. **Phone Number** (`tel:` redirect / mobile tap card)
4. **Email** (`mailto:` with subject & body)
5. **WhatsApp** (`https://wa.me/<e164>?text=...`)
6. **Wi-Fi** (hosted Wi-Fi credentials card or direct offline `WIFI:T:...;S:...;P:...;;`)
7. **Google Maps Location** (coordinates `lat,lng` or validated Google Maps URL)
8. **vCard Contact** (hosted mobile contact card `/v/:shortCode` with 1-tap `.vcf` download)
9. **Social Media Links** (Instagram, LinkedIn, YouTube, X, TikTok, Facebook, GitHub, etc.)
10. **PDF & Document Links** (uploaded PDF on Cloudinary/S3 or external document link)

### 3.1 Additional QR Features (Platform Expansion)
1. **Password-Protected QR:** Optional access PIN/password prompt before `/r/:shortCode` reveals or redirects to the destination.
2. **Scheduled Activation & Expiry Dates:** `active_from` and `expires_at` timestamps; expired QRs show a clean branded expiration notice instead of redirecting.
3. **Max Scan Limit:** Automatically pause redirect after `N` scans (`max_scans`).
4. **Custom Branded Short Alias (Slug):** Subscribers can customize `/r/my-brand` instead of random 9-char codes (enforcing uniqueness and reserved/profanity filtering).
5. **Multi-Link / Link-in-Bio QR Page:** Single QR opening a customizable mini landing page with multiple social/action links.
6. **Smart Device/OS Routing:** Redirect iOS scanners to App Store, Android scanners to Play Store, and Desktop to a fallback URL from the same QR.
7. **Bulk Creation & Export:** CSV import to generate batches of QRs and bulk ZIP download (Subscription feature).

---

## 4. Expanded QR Customization Flexibility

1. **Color & Gradient Controls:**
   - Independent colors for **Data Modules**, **Outer Finder Eye Frames**, **Inner Finder Eye Dots**, and **Background**.
   - **Foreground Gradients:** `linear-45`, `linear-90`, `linear-135`, `radial`, plus **Background Gradients** and **Transparent Background** option.
2. **Module & Finder Shapes:**
   - Data modules: `square`, `rounded`, `dots`, `diamond`, `classy`, `classy-rounded`, `star`.
   - Finder corners: `square`, `rounded`, `extra-rounded`, `dots`, `leaf`.
   - Finder inner dots: `square`, `dot`, `rounded`, `diamond`.
3. **Logo & Center Badge Flexibility:**
   - Upload custom PNG/JPG/WebP logos (magic-byte validated, ≤ 2 MB) **plus** built-in crisp vector icon presets (WhatsApp, Instagram, YouTube, Phone, Mail, Wi-Fi, PDF, Location).
   - Adjustable **Logo Size Ratio** (`10%–24%`), **Cutout Shape** (`square`, `rounded`, `circle`), **Cutout Background Color**, and **Padding/Border Ring**; auto-elevates Error Correction Level to `H` (`30%`).
4. **Frames, Typography & Templates:**
   - Frames: `none`, `simple`, `bottom-label`, `top-label`, `badge`, `ribbon`, `card-caption`.
   - Customizable CTA text, font family, font size, frame background color, and text color.
   - **Saved Brand Presets (`brand_presets`):** Users can save and reuse their favorite color/logo/frame configurations in 1 click.
5. **High-Resolution & Print Exports:**
   - Formats: **PNG** (`512`, `1024`, `2048`, `4096 px`), **SVG** (vector), **WebP**, and print-ready **PDF** (with optional title, permanent link, and print margins).
   - Live WCAG contrast & scanability check before download.

---

## 5. Subscription Plans, Pricing & Razorpay Billing

### 5.1 Default Seeded Plans (INR ₹ — Fully Dynamic in DB)

| Plan Slug | Display Name | Price (INR) | Duration | Dynamic QR Quota | Static QR Quota | Analytics Access |
|---|---|---|---|---|---|---|
| `free` | **Free** | **₹0** | Lifetime | **10 Free Dynamic QRs** | **Unlimited** (non-editable until paid) | **Locked** |
| `monthly` | **Pro Monthly** | **₹99** | 30 days | **Unlimited** | **Unlimited** (all editable) | **Enabled** |
| `half_yearly` | **Pro 6-Month** | **₹349** | 180 days | **Unlimited** | **Unlimited** (all editable) | **Enabled** |
| `yearly` | **Pro Yearly** | **₹599** | 365 days | **Unlimited** | **Unlimited** (all editable) | **Enabled** |

- **Pay-Per-QR Unlock:** **₹9** one-time per QR (stored dynamically in `billing_settings.per_qr_price_paise = 900`).
  - Unlocks destination editing for 1 existing Static QR (or adds 1 Dynamic QR credit beyond the 10 free limit).
  - Does **not** unlock the Analytics dashboard (Analytics remains **Subscription Only**).

### 5.2 Analytics Gating Rule (`Subscription Only`)
- Scan events continue to be collected cleanly in `qr_scan_logs` whenever `/r/:shortCode` redirects.
- **API Gate (`requireActiveSubscription`):**
  - `GET /api/v1/analytics/qr/:id` and `GET /api/v1/analytics/qr/:id/scans` return `403 SUBSCRIPTION_REQUIRED` (with `{ requiredFeature: "analytics", plansUrl: "/dashboard/billing" }`) if the authenticated user does not have an `ACTIVE` paid subscription (`plan.priceInrPaise > 0` and `currentPeriodEnd > now()`), unless `user.role === 'ADMIN'`.
  - `GET /api/v1/analytics/overview` returns basic QR counts (`totalQrCodes`, `activeQrCodes`) for free users while locking/redacting scan charts & visitor breakdowns behind a subscription upgrade CTA.

### 5.3 Razorpay Payment Gateway Flow
1. **Order Creation (Backend Authoritative Pricing):**
   - Frontend calls `POST /api/v1/billing/razorpay/create-order` with `{ purpose: 'SUBSCRIPTION', planId }` or `{ purpose: 'QR_UNLOCK', qrCodeId }`.
   - Backend looks up the active plan price (`price_inr_paise`) or `billing_settings.per_qr_price_paise` directly from PostgreSQL—**never trusting client-submitted amounts**.
   - Backend calls Razorpay Orders API (`razorpay.orders.create({ amount, currency: 'INR', receipt, notes })`) and inserts a `PENDING` row in `payment_transactions`.
2. **Checkout UI:**
   - Frontend opens Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`) with `key`, `order_id`, `amount`, `currency: 'INR'`, and prefilled user name/email.
3. **Signature Verification & Activation:**
   - On payment success, frontend posts `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` to `POST /api/v1/billing/razorpay/verify`.
   - Backend verifies `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`.
   - Inside a PostgreSQL transaction (`idempotent` on `razorpay_order_id` where status is not yet `PAID`):
     - Marks `payment_transactions.status = 'PAID'`.
     - If `SUBSCRIPTION`: activates or extends user's `subscriptions` row (`current_period_end`), unlocking unlimited Dynamic QRs & Analytics.
     - If `QR_UNLOCK`: creates `qr_unlocks` record and flips `qr_codes.qr_mode = 'DYNAMIC'` (or increments `users.extra_dynamic_credits`).
4. **Razorpay Webhooks (Reliability Safety Net):**
   - `POST /api/v1/billing/razorpay/webhook` reads raw request body, verifies `X-Razorpay-Signature` against `RAZORPAY_WEBHOOK_SECRET`, and processes `payment.captured` / `payment.failed` idempotently in case the user closed the browser before client verification completed.

---

## 6. Theme System (Dark & Light Mode)

- **Modes:** `light`, `dark`, and optional `system` preference.
- **Persistence:** Saved in `localStorage` (`qrforge_theme`), applied before first paint via a lightweight inline script on `<html>` (`class="dark"`) to eliminate white flash (FOUC).
- **UI Coverage:**
  - Theme toggle (`Sun` / `Moon` icon button) accessible on Landing navbar, Login/Register pages, Dashboard sidebar/topbar, Admin panel, and Hosted vCard `/v/:shortCode`.
  - Dark-mode tokens across backgrounds (`slate-950` / `slate-900`), borders (`slate-800`), inputs, modals, toast notifications, and Recharts gridlines/tooltips.
  - QR Live Preview canvas preserves an isolated light/custom background card so dark UI chrome never interferes with QR code contrast readability.

---

## 7. Authentication & Dynamic Admin Panel

### 7.1 Unified Login Page (`/login`)
- **Single Login Form:** Both standard `USER` accounts and `ADMIN` accounts authenticate through the **same `/login` page** (`POST /api/v1/auth/login`) and Google Sign-In (`POST /api/v1/auth/google`).
- **Role-Based Post-Login Redirect:**
  - If `user.role === 'ADMIN'`: redirects to `/admin` (with seamless toggle to switch between Admin Console and personal QR Dashboard).
  - If `user.role === 'USER'`: redirects to `/dashboard`.

### 7.2 Environment-Bootstrapped Admin Account
- **Env Variables (Server-Side Only — Never Committed to Git):**
  - `ADMIN_EMAIL=harsh.8dots@gmail.com`
  - `ADMIN_PASSWORD=<secure-password-set-in-env>`
- **Startup Bootstrap (`bootstrapAdminFromEnv()`):**
  - Runs automatically on backend boot (`server.ts`) inside a safe idempotent routine.
  - When `ADMIN_EMAIL` and `ADMIN_PASSWORD` are provided:
    - Hashes `ADMIN_PASSWORD` with `bcryptjs` (12 rounds).
    - Upserts user in `users` with `email = ADMIN_EMAIL.toLowerCase()`, `role = 'ADMIN'`, `isActive = true`, `emailVerified = true`, `authProvider = 'HYBRID'` (allowing login via the env password OR Google Sign-In with `harsh.8dots@gmail.com`).
    - Ensures the admin user is exempt from free-tier Dynamic QR caps and analytics subscription paywalls.
  - **Security Rule:** `ADMIN_PASSWORD` must never be logged, serialized in API responses, or stored in plaintext.

### 7.3 Fully Dynamic Admin Capabilities (`/admin` & `/api/v1/admin/*`)
Protected by `requireAuth` + `requireRole('ADMIN')`:

1. **Dynamic Subscription Plan Manager (`/admin/plans`):**
   - Create, edit, archive, or reorder subscription plans (`name`, `slug`, `priceInrPaise`, `durationDays`, `maxDynamicQrs`, `analyticsEnabled`, `customSlugEnabled`, `bulkEnabled`, `isActive`, `badgeText`).
   - Edit global billing settings (`free_dynamic_qr_limit` default `10`, `per_qr_unlock_price_paise` default `900` = ₹9).
   - All changes take effect immediately on `/pricing`, `/dashboard/billing`, backend quota enforcement, and Razorpay checkout orders with **zero code redeploy**.
2. **User & Subscription Management (`/admin/users`):**
   - Search and filter users by email, name, role, or subscription status.
   - Manually grant, upgrade, extend expiry date, pause, or cancel any user's subscription.
   - Grant bonus Dynamic QR credits or manually unlock specific QR codes.
   - Activate/deactivate abusive accounts (`users.is_active`).
3. **Payment & Revenue Console (`/admin/payments`):**
   - View total revenue (INR), active paid subscribers, per-QR unlock sales, and filterable Razorpay transaction logs (`order_id`, `payment_id`, `status`, `amount`, `purpose`, timestamps).
4. **Platform Overview & QR Moderation (`/admin/qrs`):**
   - Monitor platform-wide scan metrics, inspect flagged destinations, and disable malicious/phishing QR codes.

---

## 8. Database Schema Specification (PostgreSQL + Prisma)

### 8.1 Existing Core Tables (Enhanced)
- **`users`**: adds `extra_dynamic_credits INT DEFAULT 0` and `preferred_theme VARCHAR(16) DEFAULT 'light'`.
- **`subscriptions`**: links `plan_id UUID REFERENCES subscription_plans(id)`, tracks `plan_tier`, `status`, `max_dynamic_qrs INT NULL` (`NULL` = unlimited), `analytics_enabled BOOLEAN`, `current_period_start`, `current_period_end`, `assigned_by_admin_id UUID NULL`.
- **`qr_codes`**: adds `custom_slug VARCHAR(64) UNIQUE NULL`, `is_unlocked_paid BOOLEAN DEFAULT false`, `unlocked_at TIMESTAMPTZ NULL`, `password_hash VARCHAR(255) NULL`, `active_from TIMESTAMPTZ NULL`, `expires_at TIMESTAMPTZ NULL`, `max_scans BIGINT NULL`, `routing_rules JSONB NULL`.
- **`qr_destinations`**: versioned history (`version`, `destination_url`, `payload_data`, `is_active`, partial unique index `uq_active_destination_per_qr`).
- **`qr_scan_logs`**: `visitor_hash` (HMAC-SHA256, never raw IP), `device_type`, `os_name`, `browser_name`, `country_code`, `country_name`, `city`, `referer_domain`, `is_bot`.
- **`refresh_tokens`**: SHA-256 hashed rotating refresh sessions with reuse detection.

### 8.2 New Billing, Admin & Customization Tables
1. **`subscription_plans`**
   - `id` (`UUID PK`), `slug` (`VARCHAR(64) UNIQUE`), `name` (`VARCHAR(100)`), `description` (`TEXT`), `price_inr_paise` (`INT NOT NULL`), `duration_days` (`INT NOT NULL`), `max_dynamic_qrs` (`INT NULL` — `NULL` = unlimited), `analytics_enabled` (`BOOLEAN DEFAULT true`), `features_json` (`JSONB`), `is_active` (`BOOLEAN DEFAULT true`), `sort_order` (`INT DEFAULT 0`), `created_at`, `updated_at`.
2. **`billing_settings`** *(singleton config row edited by Admin)*
   - `id` (`INT PK DEFAULT 1`), `free_dynamic_qr_limit` (`INT NOT NULL DEFAULT 10`), `per_qr_unlock_price_paise` (`INT NOT NULL DEFAULT 900`), `currency` (`CHAR(3) DEFAULT 'INR'`), `updated_by` (`UUID NULL`), `updated_at`.
3. **`payment_transactions`**
   - `id` (`UUID PK`), `user_id` (`UUID FK -> users.id`), `purpose` (`ENUM('SUBSCRIPTION', 'QR_UNLOCK', 'EXTRA_QR_CREDIT')`), `plan_id` (`UUID NULL FK -> subscription_plans.id`), `qr_code_id` (`UUID NULL FK -> qr_codes.id`), `amount_paise` (`INT NOT NULL`), `currency` (`CHAR(3) DEFAULT 'INR'`), `razorpay_order_id` (`VARCHAR(128) UNIQUE NOT NULL`), `razorpay_payment_id` (`VARCHAR(128) UNIQUE NULL`), `razorpay_signature` (`VARCHAR(255) NULL`), `status` (`ENUM('CREATED', 'PAID', 'FAILED', 'REFUNDED')`), `metadata` (`JSONB`), `paid_at` (`TIMESTAMPTZ NULL`), `created_at`, `updated_at`.
4. **`qr_unlocks`**
   - `id` (`UUID PK`), `user_id` (`UUID FK`), `qr_code_id` (`UUID UNIQUE FK -> qr_codes.id`), `transaction_id` (`UUID NULL FK -> payment_transactions.id`), `unlocked_via` (`ENUM('RAZORPAY_PER_QR', 'ADMIN_GRANT')`), `created_at`.
5. **`brand_presets`**
   - `id` (`UUID PK`), `user_id` (`UUID FK -> users.id ON DELETE CASCADE`), `name` (`VARCHAR(80)`), `design_config` (`JSONB`), `created_at`, `updated_at`.

---

## 9. REST API Endpoints Specification

### 9.1 Public & Billing Catalog
- `GET /api/v1/plans` — Public list of active `subscription_plans` and `perQrUnlockPricePaise` / `freeDynamicQrLimit` from `billing_settings`.
- `GET /r/:shortCode` — Dynamic redirect engine (`302`, `Cache-Control: no-store`, enforces `ACTIVE` status, schedule/expiry window, max-scan cap, optional PIN check, OS routing, and async scan logging).

### 9.2 User Billing & Razorpay (`/api/v1/billing`)
- `GET /api/v1/billing/status` *(Auth)* — Current plan, quota (`usedDynamicQrs / 10` or unlimited), `analyticsEnabled`, unlocked QRs, and user payment history.
- `POST /api/v1/billing/razorpay/create-order` *(Auth)* — Creates Razorpay order from DB plan/settings price.
- `POST /api/v1/billing/razorpay/verify` *(Auth)* — Verifies HMAC signature and activates subscription or unlocks target QR.
- `POST /api/v1/billing/razorpay/webhook` *(Public, Raw Body + `X-Razorpay-Signature`)* — Idempotent webhook sync.

### 9.3 QR Management & Customization (`/api/v1/qr-codes`, `/api/v1/presets`)
- `POST /api/v1/qr-codes` — Allows unlimited `STATIC` QRs; enforces 10 free `DYNAMIC` QRs (plus `extra_dynamic_credits` or active subscription).
- `PATCH /api/v1/qr-codes/:id/destination` — Requires `qr_mode === 'DYNAMIC'` **or** active subscription **or** `qr_unlocks` record (`403 PAYMENT_REQUIRED` otherwise).
- `GET/POST/DELETE /api/v1/presets` — Manage saved QR design presets.

### 9.4 Subscription-Gated Analytics (`/api/v1/analytics`)
- `GET /api/v1/analytics/qr/:id` & `/api/v1/analytics/qr/:id/scans` — Requires active paid subscription (`ADMIN` exempt); returns `403 SUBSCRIPTION_REQUIRED` for free users.

### 9.5 Admin APIs (`/api/v1/admin` — `requireAuth` + `requireRole('ADMIN')`)
- `GET /api/v1/admin/overview` — Platform users, active subscriptions, revenue (INR), total QRs, total scans.
- `GET / POST / PATCH / DELETE /api/v1/admin/plans` — Full dynamic CRUD on `subscription_plans`.
- `PATCH /api/v1/admin/billing-settings` — Update `freeDynamicQrLimit` (`10`) and `perQrUnlockPricePaise` (`900`).
- `GET /api/v1/admin/users` & `PATCH /api/v1/admin/users/:id/subscription` — Inspect users and manually grant/extend/revoke subscriptions or dynamic QR credits.
- `GET /api/v1/admin/payments` — Inspect Razorpay orders and payment logs.
- `GET / PATCH /api/v1/admin/qr-codes/:id/status` — Moderate/disable flagged QRs.

---

## 10. Environment Variables Reference

| Variable | Scope | Purpose |
|---|---|---|
| `DATABASE_URL` | Backend | PostgreSQL connection string |
| `FRONTEND_URL` | Backend | CORS + Hosted vCard origin (`https://easeqr.netlify.app`) |
| `QR_REDIRECT_BASE_URL` | Backend | Permanent base URL encoded in QR images (`https://qr-djcp.onrender.com`) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` / `ANALYTICS_HMAC_SECRET` | Backend | Cryptographic token & privacy-hash keys |
| `ADMIN_EMAIL` | Backend | Seeded admin login email (`harsh.8dots@gmail.com`) |
| `ADMIN_PASSWORD` | Backend | Seeded admin login password (set securely in `.env` / Render only) |
| `RAZORPAY_KEY_ID` | Backend + Frontend (`NEXT_PUBLIC_RAZORPAY_KEY_ID`) | Razorpay API key ID |
| `RAZORPAY_KEY_SECRET` | Backend | Razorpay secret for Orders API & HMAC signature verification |
| `RAZORPAY_WEBHOOK_SECRET` | Backend | Razorpay webhook signature verification secret |
| `GOOGLE_CLIENT_ID` / `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Backend + Frontend | Google OAuth 2.0 login |
| `STORAGE_PROVIDER` + `CLOUDINARY_*` or `AWS_*` | Backend | Persistent storage for logos, PDFs, and QR backgrounds |

---

## 11. Security & Integrity Rules

1. **Authoritative Server Pricing:** Plan prices (`₹99`, `₹349`, `₹599`) and per-QR fee (`₹9`) are always fetched from PostgreSQL during Razorpay order creation; client-supplied amounts are ignored.
2. **Payment Verification & Idempotency:** Subscriptions and QR unlocks activate strictly after server-side `HMAC-SHA256` signature verification (`razorpay_order_id|razorpay_payment_id`) or signed Razorpay webhook delivery, preventing replay/double-crediting.
3. **No Hardcoded Secrets:** `ADMIN_PASSWORD`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and JWT/HMAC keys live strictly in `.env` / Render Environment Variables and are never committed to Git.
4. **Role & Ownership Enforcement:** Every `/api/v1/admin/*` route enforces `user.role === 'ADMIN'`; every `/api/v1/qr-codes/*` route enforces `qr.userId === req.auth.userId`.
5. **URL & Upload Hardening:** Destination URLs block `javascript:`, `data:`, `file:`, credentials, and private/loopback/metadata IPs; file uploads validate magic bytes (`file-type`) and reject scriptable SVG logos.

---

## 12. Recommended Implementation Phases (Next Steps)

1. **Phase A — Schema & Billing Core:** Add `subscription_plans`, `billing_settings`, `payment_transactions`, `qr_unlocks`, `brand_presets`, update `users`/`qr_codes`/`subscriptions` in Prisma, seed default plans (`₹99`, `₹349`, `₹599`, `₹9` per QR, `10` free dynamic QRs), and implement `bootstrapAdminFromEnv()`.
2. **Phase B — Quota, Unlock & Analytics Gating:** Enforce `10` free dynamic QRs, unlimited static QRs (locked until paid), `403 PAYMENT_REQUIRED` on locked static edits, and `403 SUBSCRIPTION_REQUIRED` on analytics endpoints.
3. **Phase C — Razorpay Integration:** Implement `/billing/razorpay/create-order`, `/verify`, and `/webhook`, plus frontend Razorpay Checkout modal for Plans and `₹9` QR unlocks.
4. **Phase D — Admin Console (`/admin`):** Build unified role-aware login routing and dynamic Admin UI for managing plans, billing settings, users, subscriptions, and payments.
5. **Phase E — Dark/Light Theme & Advanced QR Studio:** Implement global theme toggle, 3-color eye/module styling, background gradients, preset icons, saved brand templates, password/expiry/scan-limit QR rules, and bulk tools.
6. **Phase F — Full Verification:** Automated Vitest/Supertest tests covering Razorpay signature verification, 10-QR free quota, static lock/₹9 unlock preserving `short_code`, analytics paywall, env admin login, and Dark/Light responsive UI checks.
