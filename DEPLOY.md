# Deploying Maison Center to Vercel

The whole platform is **one Vercel project**. Everything about how it
builds and routes is in [vercel.json](vercel.json), so the dashboard
settings can stay at their defaults.

| Path | Served by |
| --- | --- |
| `/` | customer site (`client/` → `dist/`) |
| `/admin` | staff dashboard (`admin/` → `dist/admin/`) |
| `/api/*` | Express API as a serverless function (`api/index.js` → `server/`) |

What `vercel.json` does:

- **Install:** `npm ci` at the root, then in `client/` and `admin/`.
- **Build:** `npm run build` (`scripts/build.js`) builds both front ends
  and combines them into `dist/`.
- **Routing:** `/api/*` goes to the function, `/admin/*` to the admin
  app, everything else to the customer app. Real files (JS, images) are
  served first, so deep links like `/rooms` or `/admin/calendar` work
  on refresh.

Because the site and API share one address there's **no API URL to set
and no CORS list to maintain**.

---

## 1. Before you deploy

```bash
npm run build      # must succeed locally — Vercel runs the same command
npm test
npm run lint
```

Commit and **push** — Vercel builds what's on GitHub, not your disk.

Have these from Supabase → Project Settings → API:

- Project URL
- `anon` / publishable key
- `service_role` / secret key (server only — bypasses RLS)

## 2. Create the project

1. vercel.com → **Add New → Project** → import `404Temi/MaisonCenter`.
2. **Project Name:** `maisoncenter`. Leave Root Directory, Framework
   Preset and the Build/Output/Install commands **as they are** —
   `vercel.json` overrides them.
3. **Environment Variables:**

   | Name | Value |
   | --- | --- |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key |

4. **Deploy.** A good build takes about a minute and the log shows both
   `vite build` runs and `Built dist/ (customer site at /, admin at /admin).`
5. Settings → **Node.js Version** → `22.x` (redeploy if you change it).

## 3. Check it

```bash
npm run smoke -- https://maisoncenter.vercel.app
```

Use the address Vercel shows on the project page — if `maisoncenter`
was taken it'll be different. Every line should say `ok`. Then by hand:

- [ ] Book a room on `/book`, get an `MC-…` code
- [ ] Find it on `/my-booking` with that code + email
- [ ] Sign in at `/admin`, see the booking on the dashboard / calendar

## 4. Email (optional)

Add these to the project's Environment Variables, then **Redeploy**
(Deployments → ⋯ → Redeploy — env changes never apply to an existing
deployment):

| Name | Value |
| --- | --- |
| `SMTP_HOST` | `smtp-relay.brevo.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | Brevo SMTP **Login** (`xxxx@smtp-brevo.com`) |
| `SMTP_PASS` | a Brevo SMTP key made for Vercel |
| `FROM_EMAIL` | a sender verified in Brevo |
| `FROM_NAME` | `Maison Center` |
| `REPLY_TO` | the inbox replies should reach |
| `HOTEL_NAME` `HOTEL_ADDRESS` `HOTEL_PHONE` `HOTEL_EMAIL` | shown in the email |
| `SITE_URL` | the site's address, no trailing slash — builds the "Manage booking" link |

Walkthrough: [docs/EMAIL_SETUP.md](docs/EMAIL_SETUP.md).

## 5. Custom domain (later)

1. Buy the domain (Vercel → Domains → Buy is simplest: Vercel then
   manages its DNS).
2. Project → Settings → Domains → add `yourdomain.com` and
   `www.yourdomain.com`. The admin is automatically at
   `yourdomain.com/admin`.
3. Update `SITE_URL` (and `FROM_EMAIL` once the domain is authenticated
   in Brevo), then redeploy.

Nothing else changes — there are no other URLs baked into the build.

---

## Environment variable reference

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | **yes** | API throws at startup without it |
| `SUPABASE_ANON_KEY` | **yes** | API throws at startup without it |
| `SUPABASE_SERVICE_ROLE_KEY` | for admin | Staff login and staff checks |
| `SMTP_*`, `FROM_*`, `REPLY_TO`, `BCC_EMAIL`, `HOTEL_*`, `SITE_URL` | for email | Absent = email disabled, bookings still work |
| `CORS_ORIGINS` | no | Only if a front end is hosted on a *different* site |
| `EMAIL_TIMEOUT_MS` | no | How long a booking waits for the email (default 8000) |

Don't set `PORT` or any `VITE_*` variable on Vercel.

---

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `npm error Missing script: "build"` | The project's Root Directory isn't the repo root (or an old per-app project is being built). Settings → Build and Deployment → Root Directory → empty / `./`, then redeploy. |
| Build fails in `tsc` | A TypeScript error — run `npm run build` locally; it fails the same way, faster. |
| `404: NOT_FOUND` on every page | `vercel.json` wasn't used: check it's committed at the repo root and Root Directory is the repo root. |
| Pages load but Rooms is empty | API failing. Open `/api/health`; if that errors, check project → **Logs**. Usually a missing `SUPABASE_*` variable. |
| API 500s on every route | `SUPABASE_URL` / `SUPABASE_ANON_KEY` missing. |
| Admin sign-in fails, site fine | `SUPABASE_SERVICE_ROLE_KEY` missing, or the account isn't in the `staff` table. |
| Bookings work, no email | `SMTP_*` not set or not redeployed. Logs show an `[email]` line; Brevo → Transactional → Logs shows delivery. |
| First request after idle is slow | Serverless cold start. Normal. |

**Where errors show up:** a failed deployment → **Build Logs** for build
problems; project → **Logs** for API errors at runtime (`console.warn` /
`console.error` from the API land there).

---

## How the API runs on Vercel

`api/index.js` exports the Express app (an Express app *is* a
`(req, res)` handler). `server/index.js` skips `app.listen()` when
`process.env.VERCEL` is set, so the same code runs as a normal server
locally. Requests keep their original path, so `/api/rooms` still
matches `app.use("/api", ...)`.

On serverless the instance can freeze as soon as the response is sent,
so `routes/bookings.js` **awaits** the confirmation email there (capped
at `EMAIL_TIMEOUT_MS`) instead of firing it in the background, and SMTP
connection pooling is turned off.

---

## Before real guests use it

- [ ] Custom domain connected, `SITE_URL` updated
- [ ] Brevo sending from your own authenticated domain, not a Gmail address
- [ ] Tailwind moved from the CDN to a real build (see README)
- [ ] Admin access reviewed (Vercel Password Protection or MFA)
- [ ] Supabase on a plan with backups
