// =====================================================================
// Express API entry point.
//
// Local:  npm run dev  (nodemon)  or  npm start  -> listens on :3000
// Vercel: api/index.js imports this module and hands `app` to the
//         serverless runtime. See DEPLOY.md.
//
// The app is built and exported unconditionally; only the app.listen()
// call at the bottom is guarded, because a serverless function must not
// bind a port.
// =====================================================================

// On Vercel there is no .env file — config comes from the dashboard.
// dotenv silently no-ops when a file is missing, so this is safe.
// server/.env wins; a repository-root .env (the frontend team's local
// setup) only fills in anything server/.env doesn't set.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const express = require("express");
const cors = require("cors");
const { attachAuth } = require("./middleware/auth");
const routes = require("./routes");

const app = express();

// Vercel terminates TLS at its edge and forwards X-Forwarded-* headers.
// Without this, req.protocol and req.ip report the proxy, not the client.
app.set("trust proxy", 1);

// ----- CORS ----------------------------------------------------------
// The customer site, the admin dashboard and this API are served from
// ONE origin (see vercel.json), so browsers never need CORS for them.
// Same-origin requests are always allowed. CORS_ORIGINS is only for a
// front end hosted somewhere else (comma-separated, no trailing slash).
// Locally (not on Vercel) with CORS_ORIGINS unset, everything is allowed.
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowAllInDev = !process.env.VERCEL && !allowedOrigins.length;

function isOriginAllowed(origin, host) {
  // Same-origin GETs, curl, and server-to-server requests send no Origin.
  if (!origin) return true;
  if (allowAllInDev) return true;
  const o = origin.replace(/\/+$/, "");
  if (host && (o === `https://${host}` || o === `http://${host}`)) return true;
  return allowedOrigins.includes(o);
}

app.use(
  cors((req, cb) => {
    const origin = req.headers.origin;
    const ok = isOriginAllowed(origin, req.headers.host);
    // Not an error: omitting Access-Control-Allow-Origin is what blocks
    // the browser. Real authorisation is Supabase JWT + row-level security.
    if (!ok) console.warn(`[cors] Blocked origin: ${origin}`);
    cb(null, { origin: ok, credentials: true });
  })
);

app.use(express.json());

// Every request gets req.db (+ req.user when a valid token is present).
app.use(attachAuth);

// Health check, reachable at /health locally and /api/health everywhere.
const health = (_req, res) => res.json({ ok: true });
app.get("/health", health);
app.get("/api/health", health);
app.use("/api", routes);

// 404 for unknown API routes.
app.use((req, res) => res.status(404).json({ error: `Not found: ${req.method} ${req.path}` }));

// Central error handler — keeps route code tidy (they just call next(e)).
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error("[API error]", err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

// ----- Listen (local only) -------------------------------------------
// A serverless function is handed each request by the platform; it must
// never bind a port. process.env.VERCEL is set automatically by Vercel.
if (!process.env.VERCEL) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`API running on http://localhost:${port}`);

    // Optional: prove the SMTP credentials work at boot instead of
    // discovering they're wrong when the first guest books.
    if (process.env.VERIFY_SMTP_ON_BOOT === "true") {
      require("./lib/email")
        .verifyTransport()
        .then(() => console.log("[email] SMTP connection verified."))
        .catch((e) => console.warn("[email] SMTP verification FAILED:", e?.message || e));
    }
  });
}

module.exports = app;
module.exports.isOriginAllowed = isOriginAllowed;
