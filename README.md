# Maison Center

Hotel booking platform: a public customer site, a staff admin dashboard,
and an Express API backed by Supabase (Postgres + Auth + RLS) — all
deployed together as **one Vercel project on one address**.

Guests book without an account. Each reservation gets a short booking
code (`MC-7K4PQ9RD`) which, paired with the email address on the
booking, is the only thing needed to retrieve it later.

| URL path | What it is |
| --- | --- |
| `/` | Customer site (`client/`) |
| `/admin` | Staff dashboard (`admin/`) |
| `/api` | Express API (`server/`, run by `api/index.js`) |

---

## Structure

```
MaisonCenter/
├── api/index.js         Vercel function entry — hands requests to server/
├── server/              Express API
│   ├── index.js           app setup, CORS, error handling
│   ├── routes/            /auth /rooms /bookings /guests /reports
│   ├── middleware/        auth.js — attaches req.db and req.user
│   ├── lib/               supabase, email, emailTemplate, validate (+ tests)
│   └── scripts/           test-email.js
├── client/              Customer site (React 19 + Vite 8 + TypeScript)
├── admin/               Staff dashboard (same stack, built with base /admin/)
├── scripts/
│   ├── build.js           builds both front ends into one dist/
│   └── smoke.js           read-only check of a running site
├── supabase/migrations/ Numbered SQL — the schema source of truth
├── vercel.json          the whole deployment: install, build, routing
└── docs/                Deeper guides (see below)
```

---

## How it fits together

Both front ends call the API at the relative path `/api`. In production
Vercel serves all three from one origin; locally the Vite dev servers
proxy `/api` to Express on port 3000. So there's no API address to
configure and no cross-site (CORS) setup.

Business logic that must be atomic lives in Postgres, not the API:

| Concern | Where it lives | Why |
| --- | --- | --- |
| Booking creation | `create_booking` RPC | Room selection and insert must be one transaction, or two guests get the same room. Uses `FOR UPDATE ... SKIP LOCKED` plus an exclusion constraint. |
| Booking lookup | `get_booking_by_code` RPC | `SECURITY DEFINER` so it can read past RLS, but returns only safe fields, and only when code **and** email match. |
| Booking changes | `guest_update_booking`, `guest_cancel_booking`, `staff_update_booking` RPCs | Changing dates or room type re-picks a room under the same locks as creation (keeps the current room if it still fits), so an edit can't double-book. Guest rules are enforced here, not just in the API. |
| Access control | Row-level security | Staff see everything, customers see their own. The API forwards the user's JWT so `auth.uid()` resolves correctly. |

`server/middleware/auth.js` gives every request a `req.db` Supabase
client scoped to the caller — the user's token if present, anon
otherwise — so RLS does the authorisation rather than route code.
`requireAuth` / `requireStaff` guard the protected routes. Input checks
with friendly messages live in `server/lib/validate.js`.

### Pages

Both SPAs use a tiny hand-rolled router in `App.tsx` (an `if` chain on
`window.location.pathname`, no React Router). `vercel.json` rewrites
unknown paths to the right `index.html` so deep links work.

| App | Paths |
| --- | --- |
| client | `/` home, `/rooms`, `/details`, `/book`, `/my-booking`, `/about` |
| admin | `/admin` or `/admin/sign-in`, then (behind `RequireAuth`) `/admin/dashboard`, `/admin/rooms`, `/admin/room-detail`, `/admin/new-room`, `/admin/calendar`, `/admin/booking-detail?id=…`, `/admin/new-booking`, `/admin/booking-confirmation`, `/admin/guests` |

### API

All under `/api`. `GET /api/health` returns `{"ok":true}`.

| Route | Access |
| --- | --- |
| `POST /auth/login`, `POST /auth/register`, `POST /auth/logout`, `GET /auth/me` | login/register public; others need a token. Used by the admin sign-in only. |
| `GET /rooms`, `GET /rooms/types`, `GET /rooms/availability` | public |
| `POST /rooms`, `PUT /rooms/:id`, `DELETE /rooms/:id` | staff |
| `POST /bookings` | public for online bookings (name, valid email, future dates, guests ≤ room capacity); `source: "walk_in"` / `roomId` are staff-only, and staff may omit email or back-date. Sends the confirmation email and returns `email_sent`. |
| `POST /bookings/lookup` | public — code + email. Also returns `can_manage`, `capacity`, `nightly_rate`. |
| `PATCH /bookings/manage`, `POST /bookings/manage/cancel` | public — code + email. Guests change dates, guest count, phone and requests, or cancel, for `pending` / `confirmed` bookings until the day before check-in. Emails the guest. |
| `GET /bookings` | signed in (RLS decides what you can see) |
| `GET /bookings/:id` | staff |
| `PATCH /bookings/:id` | staff — dates, room type, specific room, guest count, requests, guest name/email/phone, for pending, confirmed or checked-in bookings. Emails the guest unless `notifyGuest: false`. |
| `POST /bookings/:id/cancel` | signed in (the RPC allows staff, or the booking's owner). Only `pending` / `confirmed` bookings; anything else is a 409. Emails the guest a cancellation notice and returns `{ booking, email_sent }`. |
| `GET /bookings/calendar` | staff |
| `GET /guests`, `GET /guests/:id/bookings` | staff |
| `GET /reports/dashboard` | staff |

---

## Local setup

Requires **Node 22.12+** (see `.nvmrc`).

```bash
npm run install:all                    # installs root, client and admin
cp server/.env.example server/.env     # then fill in the Supabase keys
npm run dev                            # API + site + admin together
```

| Open | What |
| --- | --- |
| <http://localhost:5173> | customer site |
| <http://localhost:5174/admin/> | admin dashboard |
| <http://localhost:3000/api/health> | API, should return `{"ok":true}` |

`server/.env` is the only config file. If you still have `client/.env`
or `admin/.env` from the old setup, delete them — a `VITE_API_URL` in
them overrides the `/api` default and gets baked into builds.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | API, customer site and admin with hot reload (`dev:api`, `dev:client`, `dev:admin` run one each) |
| `npm run build` | builds both front ends into `dist/` exactly as Vercel does |
| `npm test` | unit tests (no network needed) |
| `npm run lint` | ESLint for both front ends |
| `npm run smoke` | read-only checks against the local API |
| `npm run smoke -- https://your-site.vercel.app` | same checks plus pages, deep links and `/admin` on a deployment |
| `npm run email:verify` / `email:test` / `email:preview` | see Email below |

### Database

Apply `supabase/migrations/*.sql` in numerical order in the Supabase SQL
editor. They're ordered deliberately — `003` adds the concurrency
constraints that `004`'s booking function relies on. `006_seed.sql` is
optional demo data; `007_booking_code.sql` adds booking codes and the
`get_booking_by_code` lookup; `008_booking_changes.sql` adds booking
changes and guest cancellation.

To use the admin dashboard you need a staff user — see "Make yourself a
staff user" in [docs/BACKEND_GUIDE.md](docs/BACKEND_GUIDE.md).

---

## Email

Booking confirmations send over SMTP (Brevo) via Nodemailer. **This is
optional** — with no `SMTP_*` variables set, the email module logs one
warning and no-ops, bookings work normally, and the confirmation page
tells the guest to save their code instead of promising an email.

```bash
npm run email:verify                              # test credentials, send nothing
npm run email:preview                             # render the email to email-preview.html
node server/scripts/test-email.js you@example.com # send a real test
```

Setup walkthrough: [docs/EMAIL_SETUP.md](docs/EMAIL_SETUP.md).

---

## Docs

| Document | What's in it |
| --- | --- |
| [DEPLOY.md](DEPLOY.md) | Deploying to Vercel (one project) and switching to a custom domain |
| [docs/EMAIL_SETUP.md](docs/EMAIL_SETUP.md) | Brevo SMTP setup and troubleshooting |
| [docs/BACKEND_GUIDE.md](docs/BACKEND_GUIDE.md) | Schema and API design walkthrough |
| [docs/MYBOOKING_CHANGES.md](docs/MYBOOKING_CHANGES.md) | Historical: the move from customer logins to booking codes |

---

## Notes for future work

- Both `client/index.html` and `admin/index.html` load Tailwind from
  `cdn.tailwindcss.com` (config inline in the HTML), which prints a
  production warning in the console. Move to a real Tailwind build
  before launch.
- The admin dashboard is reachable by anyone at `/admin` (sign-in still
  required). Consider Vercel Password Protection or Supabase MFA.
- Staff edit and cancel bookings from the Booking Detail page; guests
  change or cancel theirs on `/my-booking` until the day before check-in
  ("today" is UTC, the database's clock). Both email the guest. Guest
  name, email and phone live on the shared guest record, so a staff edit
  to them applies to all of that guest's bookings.
- `POST /api/auth/register` is left over from customer accounts; nothing
  in the front ends uses it now.
- Unit tests cover input validation and the cancellation email template; `npm run smoke` covers the
  running system read-only. There are no UI tests.
