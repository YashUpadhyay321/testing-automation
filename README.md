# WebTestPro

WebTestPro is a beginner-friendly, open-source website testing tool with a BrowserStack-like workflow. It helps you test responsive layouts, auth flows, page performance, accessibility, SEO, and design consistency from one app.

## What it does

- Run browser-based tests across selected browsers and viewports.
- Test normal login flows and Google/SSO auth flows.
- Capture screenshots, console errors, and network issues.
- Review saved history, group runs by status/project/folder, archive runs, compare runs, and share reports.
- Run Page Insights audits for Performance, SEO, and Accessibility.
- Run Design Validation from an upload or a Figma file.

## Tech stack

- Client: React, Vite, Tailwind CSS, Axios, React Router, Framer Motion
- Server: Node.js, Express
- Automation and audits: Playwright, Lighthouse, axe-core
- Storage: SQL.js local file-backed database by default, with optional MongoDB Atlas support
- Media: screenshot capture, image diffing, OCR helpers

## Repository layout

`root/`
- `client/` React app (pages, components, router, API client)
- `server/` Express API (routes, controllers, services, database, screenshots)

### Server folders

- `server/src/routes/` Express route definitions
- `server/src/controllers/` Request validation and response shaping
- `server/src/services/` Business logic for tests, audits, and validation
- `server/src/database/` Local database helpers and optional MongoDB connection helper
- `server/database/` Local SQL.js database file created at runtime
- `server/screenshots/` Generated screenshots created at runtime

## Prerequisites

- Node.js 18 or newer
- npm
- Optional: MongoDB Atlas if you want remote persistence

## Install

From the repo root:

```bash
cd server
npm install

cd ../client
npm install
```

## Environment variables

Server (`server/.env.example`):

- `PORT=5000`
- `CLIENT_ORIGIN=http://localhost:5173`
- `JWT_SECRET=change_me_in_production`
- `DB_PATH=./database/webtestpro.sqlite` (optional)
- `MONGODB_URI=` (optional)
- `ENABLE_MONGODB=true` to enable MongoDB
- `DNS_SERVERS=` and `DNS_RESULT_ORDER=` are optional helpers for SRV lookups
- `TEST_CONCURRENCY=2`
- `TEST_FAST=` (optional fast mode)
- `TEST_RENDER_SETTLE_MS=750`
- `TEST_SCREENSHOT_TIMEOUT_MS=90000`
- `SCREENSHOTS_DIR=./screenshots`
- `FIGMA_ACCESS_TOKEN=change_me`

Client (`client/.env.example`):

- `VITE_API_BASE_URL=http://localhost:5000`

## Run in development

Terminal 1:

```bash
cd server
copy .env.example .env
npm run dev
```

Terminal 2:

```bash
cd client
copy .env.example .env
npm run dev
```

If you are on macOS or Linux, replace `copy` with `cp`.

## First-time Playwright setup

Install the browsers once:

```bash
cd server
npx playwright install chromium firefox webkit
```

## API quick reference

- `GET /api/health`
- `POST /api/test/start`
- `POST /api/test/auth-start`
- `GET /api/test/history`
- `GET /api/test/:id`
- `DELETE /api/test/:id`
- `POST /api/audit/performance`
- `POST /api/audit/accessibility`
- `POST /api/audit/seo`
- `POST /api/audit/suite`
- `GET /api/audit/history`
- `GET /api/audit/:id`
- `GET /api/audit/suite/history`
- `GET /api/audit/suite/:id`
- `DELETE /api/audit/suite/:id`
- `POST /api/design/validate-upload`
- `POST /api/design/validate-figma`
- `GET /api/design/history`
- `GET /api/design/:id`

## Build and preview

Client:

```bash
cd client
npm run build
npm run preview
```

Server:

```bash
cd server
npm run start
```

## Notes

- The server serves generated screenshots from `/screenshots`.
- If MongoDB is not enabled or the connection is unavailable, the app still works with local SQL.js storage.
- If tests fail to start because browser binaries are missing, rerun the Playwright install command above.
