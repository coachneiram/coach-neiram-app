/** Petit serveur statique du dossier app/ + navigateur sans ecran, pour le banc d'essai 3D. */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, normalize, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const APP = join(dirname(fileURLToPath(import.meta.url)), "../../app");
const TYPES = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json" };
export async function ouvrirBanc(page0 = "banc.html", { racines = {} } = {}) {
  const srv = createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, "http://x").pathname);
    let f = u === "/banc.html" ? join(dirname(fileURLToPath(import.meta.url)), "anatomie-banc.html") : join(APP, normalize(u));
    for (const [k, v] of Object.entries(racines)) if (u.startsWith(k)) f = join(v, normalize(u.slice(k.length)));
    if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const ctx = await nav.newContext({ viewport: { width: 1400, height: 1000 } });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") console.log("[page]", m.text()); });
  page.on("pageerror", (e) => console.log("[erreur]", e.message));
  await page.goto(`http://127.0.0.1:${srv.address().port}/${page0}`);
  await page.waitForFunction(() => window.pret);
  return { page, fermer: async () => { await nav.close(); srv.close(); } };
}
