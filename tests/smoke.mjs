// Smoke test against a running copy of the app (no login, no real data, no brokers).
// Checks: public pages load with the legal footer, private pages send you to login,
// private API routes refuse without a login, and security headers are on.
// Run: BASE_URL=http://localhost:3000 node tests/smoke.mjs
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
// Keep in sync with PUBLIC_PATHS in middleware.ts: these may answer without a login.
const PUBLIC_API = ["/api/auth/login", "/api/auth/register", "/api/auth/webauthn/auth-options", "/api/auth/webauthn/auth-verify", "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/google", "/api/auth/legacy-salt"];
const PUBLIC_PAGES = ["/login", "/register", "/forgot-password", "/privacy", "/terms", "/consumer-health-data"];
const PRIVATE_PAGES = ["/", "/dashboard", "/settings", "/uploads", "/ai-analysis", "/doctor-briefing", "/setup", "/agree"];
const HEADERS = ["strict-transport-security", "content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy"];

const apiRoutes = (dir = "app/api", base = "/api") =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (!statSync(p).isDirectory()) return n === "route.ts" ? [base] : [];
    return apiRoutes(p, `${base}/${n.replace(/^\[.*\]$/, "TEST")}`);
  });

let fails = 0;
const check = (ok, msg) => { if (!ok) fails++; console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); };
const get = (path, method = "GET") => fetch(BASE + path, { method, redirect: "manual" });

for (const p of PUBLIC_PAGES) {
  const r = await get(p);
  const html = r.status === 200 ? (await r.text()).replace(/<!-- -->/g, "") : "";
  check(r.status === 200, `${p} loads (${r.status})`);
  check(/©.*Bradley Cleary\. All rights reserved\./s.test(html), `${p} shows the copyright line`);
  for (const h of HEADERS) check(r.headers.has(h), `${p} has ${h}`);
}

for (const p of PRIVATE_PAGES) {
  const r = await get(p);
  const loc = r.headers.get("location") || "";
  check([307, 308, 302].includes(r.status) && loc.includes("/login"), `${p} sends a logged-out visitor to login (${r.status})`);
}

const priv = apiRoutes().filter((p) => !PUBLIC_API.some((x) => p === x || p.startsWith(x)));
for (const p of priv) {
  for (const m of ["GET", "POST"]) {
    const r = await get(p, m);
    const toLogin = [302, 307, 308].includes(r.status) && (r.headers.get("location") || "").includes("/login");
    // 405 = the route has no handler for this method, so nothing is served: also a refusal.
    check(r.status === 401 || r.status === 403 || r.status === 405 || toLogin, `${m} ${p} refuses without login (${r.status})`);
  }
}

console.log(`\n${fails ? `${fails} check(s) failed` : "all checks passed"} (${priv.length} private API routes)`);
process.exit(fails ? 1 : 0);
