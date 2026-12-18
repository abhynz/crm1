# CH CRM

Clinic outreach CRM: leads, follow-ups, callbacks, filters, and agent queues. Protected by login.

## Requirements

- Node.js 18+

## Environment variables

Copy `.env.example` to `.env` for local development:

| Variable | Description |
|----------|-------------|
| `CRM_USERNAME` | Login username (default `admin` locally) |
| `CRM_PASSWORD` | Login password (default `admin` locally only) |
| `SESSION_SECRET` | JWT signing secret (required in production) |
| `TURSO_DATABASE_URL` | Turso/libSQL URL (required on Vercel) |
| `TURSO_AUTH_TOKEN` | Turso auth token (required on Vercel) |

Locally, if `TURSO_DATABASE_URL` is unset, data is stored in `data/crm.db`.

## Local development

```bash
npm install
cp .env.example .env   # edit CRM_PASSWORD and SESSION_SECRET
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). API runs on port **3001** (proxied by Vite).

Default dev login if `.env` is missing: **admin** / **admin**.

## Deploy to Vercel

1. Push this project to GitHub (or import folder in Vercel).

2. Create a **[Turso](https://turso.tech)** database (free tier works):
   ```bash
   turso db create chcrm
   turso db show chcrm --url
   turso db tokens create chcrm
   ```

3. In the Vercel project → **Settings → Environment Variables**, add:
   - `CRM_USERNAME`
   - `CRM_PASSWORD`
   - `SESSION_SECRET` (long random string)
   - `TURSO_DATABASE_URL`
   - `TURSO_AUTH_TOKEN`

4. Deploy (Vercel detects `vercel.json`):
   - Build: `npm run build` → `dist/`
   - API: `api/index.ts` serverless function
   - SPA fallback to `index.html`

5. Install Vercel CLI (optional):
   ```bash
   npm i -g vercel
   vercel
   ```

After deploy, sign in with your `CRM_USERNAME` / `CRM_PASSWORD`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | API + Vite dev servers |
| `npm run build` | Production frontend build |
| `npm start` | API only (local) |

## API (authenticated)

Cookie session after `POST /api/auth/login` with `{ "username", "password" }`.

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Session check |
| `GET` | `/api/leads` | List leads (filters) |
| `GET` | `/api/leads/:id` | Lead + history |
| `POST` | `/api/leads/:id/touch` | Log outreach |
| `GET` | `/api/actions/today` | Today’s queue |
| `GET` | `/api/actions/tomorrow` | Tomorrow’s callbacks |

See earlier sections in git history for full filter and field documentation.