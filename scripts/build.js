#!/usr/bin/env node
// =====================================================================
// build.js — builds both front ends and assembles ONE static site:
//
//   dist/            <- client/dist   (customer site, served at /)
//   dist/admin/      <- admin/dist    (staff dashboard, served at /admin)
//
// The API isn't built: Vercel deploys api/index.js as a function and
// vercel.json routes /api/* to it. Run with `npm run build`.
// =====================================================================

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const out = path.join(root, "dist");

function run(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: root, stdio: "inherit" });
}

run("npm --prefix client run build");
run("npm --prefix admin run build");

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, "client", "dist"), out, { recursive: true });
fs.cpSync(path.join(root, "admin", "dist"), path.join(out, "admin"), { recursive: true });

console.log("\nBuilt dist/ (customer site at /, admin at /admin).");
