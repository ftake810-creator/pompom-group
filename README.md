# POM POM GROUP — Frontend Video & Creator Platform

A responsive, bilingual (Bengali & English) video-sharing and creator platform built with **React**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **React Router**, and **Lucide React**.

Designed for **free public deployment on Cloudflare Pages** with clean backend separation ready to connect to your existing **DIGITAL HUB BD Cloudflare Worker**.

---

## Features Preserved

- **Public Video Platform**: Hero banner carousel, categories, Trending, Latest, Most Viewed, Featured Creators, Premium Videos, Creator Subscription promo banner, and search/sort browse page.
- **Video Details & Custom Player**: HD badges, duration, views, likes, save later, share, permitted downloads, comments, related videos, report/copyright complaint modal, and protected locked overlays.
- **Five-Advertisement Unlock Modal**: Configurable ad steps, countdown, progress indicators, safe URL validation (`http:`/`https:` only), and server-side verification integration points. Never marks ads completed solely from a browser timer.
- **Authentication UI**: Email + Password login, Mobile + Password login, Registration form, and in-memory Bearer token session support designed for your existing DIGITAL HUB BD auth system.
- **User Dashboard**: Profile, channels, watch history, saved videos, liked videos, comments, notifications, membership plans, premium access library, account settings, and help.
- **Creator Studio**: Channel application, video upload with consent declaration, video management, audience analytics, comments, earnings, and monthly membership plans.
- **Admin Dashboard (23 Sections)**: Overview, Users, Creators, Channels, Videos, Video Approval, Advertisement Management, Advertisement Groups, Advertisement Analytics, Categories, Premium Content, Membership Plans, Payments, Transactions, Reports, Comments Moderation, Notifications, Website Settings, Logo & Banners, Privacy Policy, Terms & Conditions, Age Verification, and Security Settings.
- **Content Safety**: 18+ age confirmation gate, ownership/consent declaration requirements, copyright complaint portal, and zero explicit demo imagery.

---

## Project Structure

```text
├── public/
│   ├── _headers                # Security & static asset caching headers for Cloudflare Pages
│   └── _redirects              # SPA fallback (/* /index.html 200) for React Router
├── src/
│   ├── admin/
│   │   ├── AdminAdsAndSettings.tsx
│   │   └── AdminDashboard.tsx
│   ├── assets/images/          # Bundled neutral cinematic visual assets
│   ├── auth/
│   │   ├── LoginForm.tsx
│   │   └── RegisterForm.tsx
│   ├── components/
│   │   ├── AgeGateModal.tsx
│   │   ├── BrandMark.tsx
│   │   ├── ConfirmDialog.tsx
│   │   ├── Footer.tsx
│   │   ├── Header.tsx
│   │   ├── MediaFrame.tsx
│   │   ├── MobileBottomNav.tsx
│   │   ├── NotificationPanel.tsx
│   │   ├── PaymentCard.tsx
│   │   ├── Sidebar.tsx
│   │   ├── Skeletons.tsx
│   │   └── ToastContainer.tsx
│   ├── context/
│   │   ├── AuthContext.tsx
│   │   ├── LanguageContext.tsx
│   │   └── PlatformContext.tsx
│   ├── creator/
│   │   └── CreatorDashboard.tsx
│   ├── layouts/
│   │   └── MainLayout.tsx
│   ├── pages/
│   │   ├── AuthPage.tsx
│   │   ├── CategoryPage.tsx
│   │   ├── ChannelPage.tsx
│   │   ├── HomePage.tsx
│   │   ├── LegalPage.tsx
│   │   ├── NotFoundPage.tsx
│   │   ├── PurchasePage.tsx
│   │   └── VideoDetailsPage.tsx
│   ├── services/
│   │   ├── apiClient.ts        # Fetch client, in-memory token, ad verification helper
│   │   ├── apiConfig.ts        # Placeholder Cloudflare Worker endpoint configuration
│   │   └── demoData.ts         # Isolated demo data for frontend preview mode
│   ├── types/
│   │   └── index.ts
│   ├── user/
│   │   └── UserDashboard.tsx
│   ├── utils/
│   │   └── format.ts           # Formatting, validation, and URL safety helpers
│   ├── video/
│   │   ├── AdUnlockModal.tsx
│   │   ├── VideoCard.tsx
│   │   └── VideoPlayer.tsx
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── README.md
├── tsconfig.json
└── vite.config.ts
```

---

## Local Development

```bash
npm install
npm run dev
```

To type-check and build for production:

```bash
npm run lint
npm run build
npm run preview
```

---

## Deploy Free on Cloudflare Pages

1. Push this repository to GitHub (confirm `.env` files, credentials, and private data are **not** committed — `.gitignore` already excludes `.env`, `.env.*`, `.dev.vars`, and `.wrangler/`).
2. In the **Cloudflare Dashboard**, open **Workers & Pages → Create → Pages → Connect to Git**.
3. Select your GitHub repository and configure the build:
   - **Framework preset**: `Vite` (or `None`)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. *(Optional until backend is connected)* Under **Settings → Environment variables**, add:
   - `VITE_API_BASE_URL` = `https://<your-existing-worker>.workers.dev`
5. Click **Save and Deploy**.

React Router page refreshes and direct links (such as `/video/vid-1`, `/category/trending`, `/creator`, `/admin`) are automatically served by `public/_redirects` (`/* /index.html 200`).

---

## API Configuration (DIGITAL HUB BD Cloudflare Worker)

All backend endpoint paths live in `src/services/apiConfig.ts` and are **documented placeholders** until connected to your live Cloudflare Worker:

| Area | Environment Variable | Config Path |
| --- | --- | --- |
| Worker Base URL | `VITE_API_BASE_URL` | `API_CONFIG.baseUrl` |
| Auth (Email/Mobile/Register/Session) | — | `API_CONFIG.endpoints.auth.*` |
| Videos & Signed Stream Tokens | — | `API_CONFIG.endpoints.videos.*` |
| Five-Ad Server Verification | — | `API_CONFIG.endpoints.adUnlock.*` |
| Creator Studio & Plans | — | `API_CONFIG.endpoints.creator.*` |
| Payments & Entitlement | — | `API_CONFIG.endpoints.payments.*` |
| Reports & Moderation | — | `API_CONFIG.endpoints.reports.*` |
| Admin Management | — | `API_CONFIG.endpoints.admin.*` |

### Important Security Rules

- **No Firebase / No Google OAuth / No second database**: Reuse your existing DIGITAL HUB BD Cloudflare Worker and database.
- **Admin Role Authorization**: The configured admin account (`ftake810@gmail.com`) is **never** authorized via frontend email matching. Every admin endpoint must verify the authenticated session and database role on the Worker.
- **Ad Unlock Integrity**: Client timers never prove an ad view. Your Worker must verify each completed step and issue a server-validated 1-hour unlock session.
- **Protected Media**: Private video URLs must never be placed in frontend code; serve short-lived signed URLs from `API_CONFIG.endpoints.videos.streamToken(id)`.
- **Sessions**: Access tokens are stored only in JS memory (`src/services/apiClient.ts`), never in `localStorage` or `sessionStorage`. When using cookies cross-origin, configure `HttpOnly; Secure; SameSite=None` on the Worker and allow only your Cloudflare Pages origin in CORS.

---

## GitHub Pre-Upload Checklist

- [x] `.env.example` contains only empty/non-secret placeholders.
- [x] `.gitignore` ignores `.env`, `.env.*`, `.dev.vars`, `node_modules/`, `dist/`, and `.wrangler/`.
- [x] No hardcoded API keys, passwords, database credentials, or personal user data.
- [x] Demo catalog data is isolated inside `src/services/demoData.ts`.
