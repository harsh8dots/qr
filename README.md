# QRForge — Dynamic QR Code Generator Platform

A full-stack Dynamic QR Code Generator SaaS application built with **Next.js (App Router, TypeScript, Tailwind CSS)**, **Node.js + Express.js**, **PostgreSQL + Prisma ORM**, **JWT + Google OAuth**, **Recharts**, and **AWS S3 / Cloudinary** storage.

## Key Capabilities

- **Permanent Unique Redirect URLs:** Every dynamic QR code encodes `${QR_REDIRECT_BASE_URL}/r/<9-char-shortCode>`. Destinations can be updated anytime (e.g., `https://google.com` -> `https://youtube.com`) while keeping the QR ID, permanent short URL, and QR image byte-for-byte identical.
- **Honest QR Type Support (10 Types):**
  - **Dynamic Redirects:** Website URL, WhatsApp, Google Maps Location, Social Media Links, PDF & Document Links, plus Dynamic modes for Phone Number, Email, and Hosted vCard Contact (`/v/:shortCode` + `.vcf`).
  - **Direct-Payload (Static):** Wi-Fi (`WIFI:...`) and Custom Text (offline-scannable; clearly distinguished in UI and API validation because native OS scanners do not update offline payloads via redirects).
- **QR Customization Studio & Exports:** Live SVG preview with WCAG contrast checks, solid & gradient foregrounds, custom module & finder eye shapes, frames with CTA labels, uploaded brand logos (auto `H` error correction), and high-resolution **PNG (512–4096 px)**, **SVG**, and **PDF** downloads.
- **Analytics:** Tracks total scans, daily/weekly/monthly trends, approximate unique visitors (privacy-safe HMAC hashes without storing raw IPs), device type, OS, browser, approximate country/city, and paginated scan history.
- **Security:** JWT access + rotating `HttpOnly` refresh cookies, Google OAuth token verification, user-scoped ownership checks, URL/SSRF scheme & private-IP blocking, rate limiting, and magic-byte upload validation.

## Workspace Structure

```text
├── packages/shared/       # Shared Zod validators, URL security, 10 payload builders & SVG QR renderer
├── apps/backend/          # Express.js REST API, /r/:shortCode redirect engine, Prisma schema & exports
└── apps/frontend/         # Next.js App Router dashboard, QR studio, Recharts analytics & /v/:code view
```

## Quick Start

1. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in `DATABASE_URL` (PostgreSQL), JWT secrets, and optionally `GOOGLE_CLIENT_ID` and S3/Cloudinary credentials (`STORAGE_PROVIDER=local` works out of the box for local development).

2. **Install dependencies and build shared package:**
   ```bash
   npm install
   npm run build:shared
   ```

3. **Run PostgreSQL migrations:**
   ```bash
   npm --workspace=@qr-platform/backend run prisma:migrate
   ```

4. **Start backend and frontend in separate terminals:**
   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```
   - Frontend: `http://localhost:3000`
   - Backend API & Redirect Server: `http://localhost:4000`

> **Mobile Scanning Note:** Physical Android/iOS phones cannot reach `http://localhost:4000`. Set `QR_REDIRECT_BASE_URL` and `NEXT_PUBLIC_REDIRECT_BASE_URL` to your LAN IP or an HTTPS tunnel (`cloudflared` / `ngrok`) when testing camera scans on mobile devices.

## Verification & Tests

- **Shared unit tests (payloads, URL security, SVG renderer):**
  ```bash
  npm --workspace=@qr-platform/shared test
  ```
- **Backend export & security tests (PNG/SVG/PDF, metadata, upload magic-bytes, auth guards):**
  ```bash
  npm --workspace=@qr-platform/backend exec vitest -- run tests/export-and-security.test.ts
  ```
- **PostgreSQL end-to-end integration tests (requires running PostgreSQL + migrated schema):**
  ```powershell
  $env:RUN_DB_TESTS="true"; npm --workspace=@qr-platform/backend exec vitest -- run tests/integration.db.test.ts
  ```
- **Full workspace build & frontend lint:**
  ```bash
  npm run build
  npm run lint
  ```
