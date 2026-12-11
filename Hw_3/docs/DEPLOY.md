# Deploying Homework 3

**Live:** https://two4520080-vuhoangan.onrender.com (Render free tier; after a pause the first visit takes up to a minute).

| Checked on 2026-12-12 | Result |
| --------------------- | ------ |
| `GET /healthz` | `200` |
| `GET /api/rooms/appeal/messages` without a token | `401` |
| "Sign in with Google" (Edge) | opens accounts.google.com |
| Lighthouse accessibility, signed-out page, mobile | 100 |
| Console errors on load | none |
| Sign-in and chat with a real account | confirmed by the student |

One web service serves the API and the built page. Free tiers are enough. **No value below goes into git.**

## 1. Accounts

| Service | Do this | Gives |
| ------- | ------- | ----- |
| MongoDB Atlas | free cluster; database user; allow the host's addresses (Render's free tier has no fixed one: `0.0.0.0/0` with a strong password) | `MONGODB_URI` (add a database name, e.g. `/hw3`) |
| Firebase | new project; Authentication → Google → enable; add a Web app | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, and `FIREBASE_PROJECT_ID` (same id) |
| Pusher Channels | new app, cluster `ap1` | `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`; `VITE_PUSHER_KEY` and `VITE_PUSHER_CLUSTER` repeat the last two public ones |

## 2. Web service (Render)

New → Web Service → this repository, branch `lab-5`.

| Setting | Value |
| ------- | ----- |
| Root Directory | `Hw_3` |
| Build Command | `npm ci --include=dev --prefix client && npm run build --prefix client && npm ci --omit=dev --prefix server` |
| Start Command | `node server/src/index.js` |
| Health Check Path | `/healthz` |
| Environment | all values above, plus `NODE_ENV=production`, `TRUST_PROXY=1`, `NODE_VERSION=22` |

Do not set `PUSHER_HOST`, `PUSHER_PORT`, `FIREBASE_AUTH_EMULATOR_HOST` or any other local-only variable. The `VITE_*` values are read at build time: after changing one, deploy again.

## 3. After the first deploy

1. Firebase → Authentication → Settings → Authorized domains: add `<name>.onrender.com`.
2. Open the address in two browsers with two Google accounts. Send a message each way in both rooms.
3. `curl -i https://<name>.onrender.com/api/rooms/appeal/messages` must answer `401`.

Run one instance only: every instance would publish each message again.
