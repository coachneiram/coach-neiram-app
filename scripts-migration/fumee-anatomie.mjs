/**
 * Fumée : corps 3D (app/src/anatomie/Mouvement3D.jsx), monté seul, avec les
 * vrais fichiers de l'app et une vraie carte graphique logicielle.
 *
 *   1. le corps s'affiche et bouge ; pause, vitesses, quatre angles, muscles qui s'allument à l'effort ;
 *   2. le rouge est à l'écran, la légende dit les mêmes muscles ;
 *   3. glisser tourne le corps, sans bloquer le défilement vertical ;
 *   4. animations réduites : pose fixe, bouton lecture ;
 *   5. perte du contexte graphique : la scène revient seule ;
 *   6. hors ligne au premier affichage : message et « Réessayer » ; hors
 *      ligne ensuite : le corps vient du cache ;
 *   7. sans WebGL : message, légende conservée ; exercice inconnu : rien ;
 *   8. 320 px : aucun débordement, cibles de 44 px, textes de 12 px au moins ;
 *   9. vingt ouvertures de suite : aucun contexte graphique perdu ni erreur.
 *
 * En deux lots, car le dessin logiciel prend 230 s sur les machines de GitHub
 * pour une limite de 240 s par script : ce fichier joue les points 1 a 3 ;
 * fumee-anatomie-cas.mjs joue les points 4 a 9.
 *
 *   CHROMIUM_PATH=… node scripts-migration/fumee-anatomie.mjs [dossier des captures]
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { appareil } from "./appareil.mjs";

const CAS = process.env.ANATOMIE_LOT === "cas";
const RACINE = join(dirname(fileURLToPath(import.meta.url)), ".."), APP = join(RACINE, "app"), CAPTURES = process.argv[2];
const vite = await import(pathToFileURL(createRequire(join(APP, "package.json")).resolve("vite")).href);
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/src/styles.css"><style>body{margin:0;background:#0B0B0C;color:#F5F5F2}#r{padding:20px 16px 900px}</style></head><body><div id="r"></div><script type="module">
import React, { StrictMode, useState } from "react"; import { createRoot } from "react-dom/client"; import M from "/src/anatomie/Mouvement3D.jsx";
const q = new URLSearchParams(location.search);
function Essai(){ const [p, setP] = useState({ exercice: q.get("ex"), sexe: q.get("sexe") || "homme", la: true }); window.montrer = (x) => setP((a) => ({ ...a, ...x })); return p.la ? React.createElement(M, p) : null; }
createRoot(document.getElementById("r")).render(React.createElement(StrictMode, null, React.createElement(Essai)));
</script></body></html>`;
const serveur = await vite.createServer({
  root: APP, configFile: join(APP, "vite.config.js"), logLevel: "error", server: { port: 0, host: "127.0.0.1", hmr: false, watch: null }, cacheDir: join(process.env.TMPDIR || "/tmp", "vite-anatomie-" + process.pid),
  plugins: [{ name: "essai", configureServer(s) { s.middlewares.use(async (q, r, suite) => { if (!q.url.startsWith("/essai")) return suite(); r.setHeader("Content-Type", "text/html"); r.end(await s.transformIndexHtml("/essai.html", PAGE)); }); } }]
});
await serveur.listen();
const BASE = `http://127.0.0.1:${serveur.httpServer.address().port}/essai?ex=`;
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let ok = true;
const ligne = (n, r, d = "") => { if (!r) ok = false; console.log(`${r ? "OK  " : "RATE"} ${n}${d ? " : " + d : ""}`); };
if (CAPTURES) mkdirSync(CAPTURES, { recursive: true });
const photo = (p, n) => CAPTURES && p.screenshot({ path: join(CAPTURES, n + ".png") });

async function ouvrir(ex, { sexe = "homme", w = 390, h = 844, ctx: o = {}, init, attendre = true } = {}) {
  const ctx = await nav.newContext({ ...appareil("Pixel 7"), viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1, locale: "fr-FR", ...o });
  // Lecture des pixels de la scene : le tampon doit rester lisible apres l'affichage.
  await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { const c = g.call(this, t, t === "webgl2" ? { ...a, preserveDrawingBuffer: true } : a); if (t === "webgl2") window.__gl = c; return c; }; });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message)); page.on("console", (m) => m.type() === "error" && !/favicon|ERR_FAILED|ERR_INTERNET/.test(m.text() + m.location().url) && erreurs.push(m.text()));
  await page.goto(BASE + encodeURIComponent(ex) + "&sexe=" + sexe);
  if (attendre) await page.getByRole("button", { name: "Face" }).waitFor({ timeout: 60000 });
  if (attendre) await page.waitForTimeout(700);
  return { ctx, page, erreurs };
}
const empreinte = (p) => p.evaluate(() => { const g = window.__gl, w = g.drawingBufferWidth, h = g.drawingBufferHeight, x = new Uint8Array(4 * w * h); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, x); let s = 0, rouge = 0; for (let i = 0; i < x.length; i += 4) { s = (s * 31 + x[i] * 3 + x[i + 1] * 5 + x[i + 2]) % 1000000007; if (x[i] > 90 && x[i] > 3 * x[i + 1] && x[i] > 3 * x[i + 2]) rouge++; } return { s, rouge: rouge / (w * h) }; });
/** Bouge-t-il ? Une pause du geste (jusqu'a 1 s au ralenti) ne compte pas comme un arret. */
const bougeEncore = async (p) => { for (let i = 0; i < 6; i++) if (await differe(p)) return true; return false; };
const differe = async (p, ms = 500) => { const a = await empreinte(p); await p.waitForTimeout(ms); return a.s !== (await empreinte(p)).s; };

try {
  if (!CAS) {
    const { ctx, page, erreurs } = await ouvrir("Développé couché (barre)");
    ligne("le mouvement s'anime", await bougeEncore(page));
    // Le rouge suit l'effort : on garde le plus fort sur une repetition.
    let e = { rouge: 0 }; for (let i = 0; i < 12; i++) { const x = await empreinte(page); if (x.rouge > e.rouge) e = x; await page.waitForTimeout(350); }
    ligne("le muscle principal est en rouge", e.rouge > 0.006, (100 * e.rouge).toFixed(1) + " % de l'image");
    ligne("légende", await page.getByText("Principal").first().isVisible() && await page.getByText(/Pectoraux/).first().isVisible());
    ligne("libellé de phase", (await page.locator("[data-phase]").innerText()).length > 3, await page.locator("[data-phase]").innerText());
    await photo(page, "390-developpe-couche");
    await page.getByRole("button", { name: "Mettre en pause" }).click(); await page.waitForTimeout(400);
    ligne("pause", !(await differe(page)));
    for (const v of ["Face", "Profil", "3/4", "Dos"]) { const a = await empreinte(page); await page.getByRole("button", { name: v }).click(); await page.waitForTimeout(1500); ligne("vue " + v, a.s !== (await empreinte(page)).s && (await page.getByRole("button", { name: v }).getAttribute("aria-pressed")) === "true"); await photo(page, "390-vue-" + v.toLowerCase().replace("/", "-")); }
    const b = await page.locator("[role=img]").boundingBox(), a = await empreinte(page);
    await page.mouse.move(b.x + 80, b.y + 150); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + 155, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(300);
    ligne("glisser tourne le corps", a.s !== (await empreinte(page)).s);
    ligne("défilement vertical laissé à la page", (await page.locator("[role=img]").evaluate((n) => getComputedStyle(n).touchAction)) === "pan-y");
    const cdp = await ctx.newCDPSession(page);
    const doigt = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: Math.round(b.x + 150), y }] });
    const y0 = Math.round(b.y + b.height - 30); await doigt("touchStart", y0); for (let k = 1; k <= 12; k++) { await doigt("touchMove", y0 - 18 * k); await page.waitForTimeout(30); } await doigt("touchEnd"); await page.waitForTimeout(500);
    ligne("un geste vertical sur le corps fait défiler", (await page.evaluate(() => scrollY)) > 100, String(await page.evaluate(() => scrollY)));
    await page.evaluate(() => scrollTo(0, 0));
    // Vitesses : la jauge d'effort parcourt moins de chemin au ralenti.
    await page.getByRole("button", { name: "Lire le mouvement" }).click();
    // Une repetition entiere, d'un debut de poussee au suivant : la duree suit la vitesse, meme sur une machine chargee.
    const cycle = async (nom) => { await page.getByRole("button", { name: nom, exact: true }).click(); return page.evaluate(async () => { const b = document.querySelector("[data-effort]"), l = document.querySelector("[data-phase]"), lire = () => new DOMMatrix(getComputedStyle(b).transform).a; let avant = l.innerText, debut = 0, mn = 1, mx = 0; const limite = performance.now() + 60000; while (performance.now() < limite) { await new Promise((k) => setTimeout(k, 25)); const x = lire(), n = l.innerText; if (n !== avant && n === "Pousse") { if (debut) return { s: (performance.now() - debut) / 1000, mn, mx }; debut = performance.now(); } avant = n; if (debut) { mn = Math.min(mn, x); mx = Math.max(mx, x); } } return { s: 0, mn, mx }; }); };
    const vite = await cycle("1,5×"), lent = await cycle("0,5×");
    ligne("la vitesse choisie s'applique", vite.s > 0 && lent.s > 1.7 * vite.s, `${vite.s.toFixed(1)} s à 1,5×, ${lent.s.toFixed(1)} s à 0,5×`);
    ligne("le muscle s'allume et s'éteint pendant le geste", vite.mx > 0.85 && vite.mn < 0.45, `${vite.mn.toFixed(2)} à ${vite.mx.toFixed(2)}`);
    ligne("quatre vitesses proposées", (await page.getByRole("group", { name: "Vitesse" }).getByRole("button").count()) === 4 && (await page.getByRole("group", { name: "Angle" }).getByRole("button").allInnerTexts()).join() === "Face,Profil,3/4,Dos");
    await page.getByRole("button", { name: "1×", exact: true }).click();
    await page.evaluate(() => scrollTo(0, 1200)); await page.waitForTimeout(500); ligne("arrêt hors de l'écran", !(await differe(page)));
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); ligne("reprise à l'écran", await bougeEncore(page));
    ligne("aucune erreur", !erreurs.length, erreurs.slice(0, 3).join(" | "));
    await ctx.close();
  }
  if (CAS) {
    const { ctx, page, erreurs } = await ouvrir("Développé couché (barre)");
    await page.evaluate(() => window.__gl.getExtension("WEBGL_lose_context").loseContext()); await page.waitForTimeout(3000);
    ligne("contexte graphique perdu puis refait", await page.evaluate(() => !window.__gl.isContextLost()) && await bougeEncore(page));
    await page.evaluate(() => { window.__ctx = 0; });
    for (let i = 0; i < 20; i++) { await page.evaluate(() => window.montrer({ la: false })); await page.waitForTimeout(30); await page.evaluate((i) => window.montrer({ la: true, exercice: i % 2 ? "Squat barre" : "Hip thrust barre", sexe: i % 2 ? "femme" : "homme" }), i); await page.waitForTimeout(250); }
    await page.waitForTimeout(2000);
    ligne("vingt ouvertures de suite", await page.evaluate(() => document.querySelectorAll("canvas").length === 1 && !window.__gl.isContextLost()));
    await page.evaluate(() => window.montrer({ exercice: "Yoga" })); await page.waitForTimeout(300); ligne("exercice inconnu : rien d'affiché", (await page.locator("#r").innerText()).trim() === "");
    await page.evaluate(() => window.montrer({ exercice: "Crunch" })); await page.getByRole("button", { name: "Face" }).waitFor(); ligne("retour à un exercice connu", true);
    ligne("aucune erreur", !erreurs.length, erreurs.slice(0, 3).join(" | ")); 
    // Le corps est en cache : plus besoin du reseau.
    const cles = await page.evaluate(async () => (await (await caches.open("cn-anatomie-v1")).keys()).length); ligne("corps gardé pour le hors ligne", cles === 3, cles + " fichiers");
    await ctx.close();
  }
  if (CAS) {
    const { ctx, page } = await ouvrir("Squat barre", { ctx: { reducedMotion: "reduce" } });
    ligne("animations réduites : pose fixe et bouton lecture", !(await differe(page)) && await page.getByRole("button", { name: "Lire le mouvement" }).isVisible()); await photo(page, "390-pose-fixe"); await ctx.close();
  }
  if (CAS) {
    const ctx = await nav.newContext({ ...appareil("Pixel 7"), viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), page = await ctx.newPage(); let coupe = true;
    await page.route("**/anatomie/*.bin*", (r) => (coupe ? r.abort() : r.continue())); await page.goto(BASE + "Squat%20barre");
    await page.getByRole("button", { name: "Réessayer" }).waitFor({ timeout: 30000 }); await photo(page, "390-hors-ligne"); ligne("hors ligne sans corps : message clair", await page.getByText("Quadriceps").first().isVisible());
    coupe = false; await page.getByRole("button", { name: "Réessayer" }).click(); await page.getByRole("button", { name: "Face" }).waitFor({ timeout: 60000 }); ligne("Réessayer recharge le corps", true);
    coupe = true; await page.reload(); await page.getByRole("button", { name: "Face" }).waitFor({ timeout: 60000 }); ligne("hors ligne ensuite : corps lu dans le cache", true); await ctx.close();
  }
  if (CAS) {
    const { ctx, page } = await ouvrir("Squat barre", { attendre: false, init: () => { HTMLCanvasElement.prototype.getContext = () => null; } });
    await page.getByText("ne s'affiche pas sur ce téléphone").waitFor({ timeout: 30000 }); await photo(page, "390-sans-webgl"); ligne("sans WebGL : message et légende", await page.getByText("Quadriceps").first().isVisible()); await ctx.close();
  }
  if (CAS) for (const [ex, sexe] of [["Développé couché (barre)", "femme"], ["Soulevé de terre roumain", "homme"], ["Tirage vertical", "femme"]]) {
    const { ctx, page } = await ouvrir(ex, { sexe, w: 320, h: 700 });
    const m = await page.evaluate(() => ({ large: document.documentElement.scrollWidth, cibles: [...document.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height < 44 || b.getBoundingClientRect().width < 44).map((b) => b.innerText), petits: [...document.querySelectorAll("#r *")].filter((n) => n.childElementCount === 0 && n.textContent.trim() && parseFloat(getComputedStyle(n).fontSize) < 12).length }));
    ligne(`320 px, ${ex}`, m.large <= 320 && !m.cibles.length && !m.petits, JSON.stringify(m)); await photo(page, "320-" + ex.replace(/[^a-zé]+/gi, "-").toLowerCase()); await ctx.close();
  }
} catch (e) { ligne("déroulé", false, e.message); }
await nav.close(); await serveur.close();
console.log(ok ? "\nCorps 3D : tout est bon." : "\nCorps 3D : des points à corriger.");
process.exit(ok ? 0 : 1);
