#!/usr/bin/env node
// =====================================================================
// smoke.js — read-only check that a running deployment works.
//
//   npm run smoke                                   # local API on :3000
//   npm run smoke -- https://maisoncenter.vercel.app   # a deployment
//
// Checks the API, the database connection, and (when the URL also
// serves the front ends) the customer site, deep links and /admin.
// It never creates or changes data. Exit code 0 = all passed.
// =====================================================================

const base = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const isLocalApiOnly = /localhost:3000$/.test(base);

let failures = 0;
async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`  ok   ${name}${detail ? `  (${detail})` : ""}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL ${name}  -> ${e.message}`);
  }
}

async function get(path, { json = true } = {}) {
  const res = await fetch(base + path, { redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return json ? res.json() : res.text();
}

function isoDate(daysFromNow) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

(async () => {
  console.log(`Smoke test: ${base}\n`);

  await check("API health", async () => {
    const body = await get("/api/health");
    if (!body.ok) throw new Error("health did not return ok:true");
  });

  let types = [];
  await check("Room types load (API + Supabase)", async () => {
    types = await get("/api/rooms/types");
    if (!Array.isArray(types) || !types.length) throw new Error("no room types returned");
    return `${types.length} types`;
  });

  await check("Availability search", async () => {
    if (!types.length) throw new Error("skipped: no room types");
    const q = `roomTypeId=${types[0].id}&checkIn=${isoDate(60)}&checkOut=${isoDate(62)}`;
    const rooms = await get(`/api/rooms/availability?${q}`);
    if (!Array.isArray(rooms)) throw new Error("unexpected response");
    return `${rooms.length} free ${types[0].name}`;
  });

  await check("Booking lookup rejects a wrong code", async () => {
    const res = await fetch(`${base}/api/bookings/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: "MC-NOTREAL1", email: "nobody@example.com" }),
    });
    if (res.status !== 404) throw new Error(`expected 404, got ${res.status}`);
  });

  await check("Staff routes require sign-in", async () => {
    const res = await fetch(`${base}/api/reports/dashboard`);
    if (res.status !== 401) throw new Error(`expected 401, got ${res.status}`);
  });

  if (isLocalApiOnly) {
    console.log("\n  (front-end checks skipped: pass the site URL to include them)");
  } else {
    for (const [name, path] of [
      ["Customer site", "/"],
      ["Deep link /rooms", "/rooms"],
      ["Admin dashboard", "/admin/"],
      ["Admin deep link", "/admin/dashboard"],
    ]) {
      await check(name, async () => {
        const html = await get(path, { json: false });
        if (!/<div id="root">/.test(html)) throw new Error("did not return the app's index.html");
      });
    }
  }

  console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
})();
