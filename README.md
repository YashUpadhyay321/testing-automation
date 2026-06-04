
# WebTestPro

Beginner-friendly, open-source website testing tool (BrowserStack-like) built with:
- **Client:** React + Vite, TailwindCSS, Axios
- **Server:** Node.js + Express
- **Automation (next steps):** Playwright
- **Database:** SQLite (via `sql.js` file-backed DB)

## Folder structure

`root/`
- `client/` React app (pages, components, router, API client)
- `server/` Express API (routes, controllers, services, database, screenshots)

### Server folders (Step 1)
- `server/src/routes/` Express route definitions
- `server/src/controllers/` Request validation + response shaping
- `server/src/services/` Business logic (Step 2 adds Playwright here)
- `server/src/database/` SQLite init + helpers (file-backed)
- `server/database/` SQLite file location (created at runtime)
- `server/screenshots/` Screenshot output folder (created at runtime)

## Install

From the repo root:

```bash
cd server
npm install

cd ../client
npm install
```

## Run (dev)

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

## Step 1 API

- `GET /api/health` → `{ ok: true }`
- `POST /api/test/start` body: `{ "url": "https://example.com" }` → runs Chromium screenshots for mobile/tablet/desktop

## Playwright (required for Step 2)

Install the browsers once:
```bash
cd server
npx playwright install chromium firefox webkit
```

=======
# testing-tool
