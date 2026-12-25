/**
 * Fumée : mes performances, niveau officiel et transformation (24 octobre 2026).
 *
 *   1. Séances → « Mes performances » : les trois maxis donnent le total,
 *      le niveau FFForce et les points IPF GL ;
 *   2. course : un 10 km en 45:00 donne le niveau FFA ; une faute de frappe
 *      est signalée sans effacer le chrono ;
 *   3. Mesures → « Ma transformation » : gras perdu sur 90 jours ;
 *   4. Tendances → comparateur avant / après entre deux semaines de photos.
 *
 *   cd app && npm run build && cd ..
 *   node scripts-migration/fumee-performances.mjs
 */

import { chromium } from "playwright";
import { appareil, sansAides, ouvrirEcran } from "./appareil.mjs";
import { fermerTuiles, ouvrirTuile } from "./parcours.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveur = createServer((req, res) => {
  const c = join(DIST, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(4722, r));

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ctx = await nav.newContext(appareil());
await ctx.addInitScript(sansAides);
const page = await ctx.newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
const net = (t) => t.replace(/[  ]/g, " ").replace(/\s+/g, " ");

await page.addInitScript(() => {
  if (localStorage.getItem("coach_profile")) return;
  const jour = (k) => {
    const d = new Date();
    d.setDate(d.getDate() - k);
    return d.toISOString().slice(0, 10);
  };
  localStorage.setItem("coach_profile", JSON.stringify({
    firstName: "Thomas", name: "Thomas", sex: "homme", age: 30, heightCm: 180, startWeightKg: 86,
    activityLevel: "modere", goal: "perte", sessionsPerWeek: 3,
    trainingMode: "app", coachingMode: "presentiel", dietType: "aucun", allergies: []
  }));
  const px = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  localStorage.setItem("coach_photos_2026-08-03", JSON.stringify({ face: px }));
  localStorage.setItem("coach_photos_2026-10-19", JSON.stringify({ face: px }));
  localStorage.setItem("coach_body_logs", JSON.stringify([
    { id: "b1", date: jour(80), weightKg: 86, bodyFatPct: 20 },
    { id: "b2", date: jour(2), weightKg: 82.4, bodyFatPct: 17 }
  ]));
});

try {
  await page.goto("http://localhost:4722/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /^(Séances|Entraînements)$/ }).last().click();
  await page.waitForTimeout(600);

  // 1. Force.
  await ouvrirTuile(page, "progres", "performances");
  const carte = page.locator("[data-carte-performances]");
  for (const [id, v] of [["squat", "180"], ["bench", "120"], ["deadlift", "220"]]) await carte.locator(`[data-perf="pl_${id}"]`).fill(v);
  await page.waitForTimeout(300);
  const t1 = net(await carte.locator("[data-niveau-force]").innerText().catch(() => ""));
  // Source des barèmes (28 octobre 2026) : fédération, saison et date de relevé.
  const sourceForce = net(await carte.locator('[data-sources-baremes="force"]').first().innerText().catch(() => ""));
  console.log(
    "1. FORCE ATHLÉTIQUE     :",
    /Total 520 kg : niveau/.test(t1) && /grille FFForce/.test(t1) && /Points IPF GL : \d/.test(t1) && /^Barèmes : FFForce .+ \(relevé le \d{2}\/\d{2}\/\d{4}\) et IPF 2026 \(relevé le \d{2}\/\d{2}\/\d{4}\)\./.test(sourceForce)
      ? `${t1.split(" Catégorie")[0]} · « ${sourceForce.slice(0, 60)}… »`
      : `*** « ${t1.slice(0, 200)} » · source « ${sourceForce} » ***`
  );

  // 2. Course.
  await carte.locator('[data-discipline-perf="course"]').click();
  await page.waitForTimeout(200);
  const champ10 = carte.locator('[data-perf="course_10k"]');
  await champ10.fill("45:00");
  await champ10.blur();
  await page.waitForTimeout(200);
  const t2 = net(await carte.locator('[data-niveau-course="course_10k"]').innerText().catch(() => ""));
  await champ10.fill("45:9x");
  await champ10.blur();
  await page.waitForTimeout(200);
  const erreur = /Temps à écrire comme 24:35/.test(net(await carte.innerText()));
  const garde = await page.evaluate(() => JSON.parse(localStorage.getItem("cn_performances") || "{}").course_10k?.valeur);
  const sourceCourse = net(await carte.locator('[data-sources-baremes="course"]').first().innerText().catch(() => ""));
  console.log(
    "2. COURSE 10 KM         :",
    /^Niveau FFA : /.test(t2) && erreur && garde === 2700 && /^Barèmes : FFA barème 2010 \(relevé le \d{2}\/\d{2}\/\d{4}\), FFA running .+ et records du monde World Athletics \(relevé le \d{2}\/\d{2}\/\d{4}\)\./.test(sourceCourse)
      ? `« ${t2} », faute signalée, chrono gardé, source FFA affichée`
      : `*** « ${t2} », erreur ${erreur}, gardé ${garde}, source « ${sourceCourse} » ***`
  );

  // 3. Transformation.
  await ouvrirEcran(page, "Mesures", "transformation");
  await page.waitForTimeout(600);
  const t3 = net(await page.locator("[data-carte-transformation]").innerText().catch(() => ""));
  console.log(
    "3. TRANSFORMATION       :",
    /Poids : 86 kg → 82,4 kg/.test(t3) && /Gras perdu : 3,2 kg/.test(t3) ? "poids 86 → 82,4 kg, 3,2 kg de gras perdus sur 90 jours" : `*** « ${t3.slice(0, 200)} » ***`
  );

  // 4. Comparateur.
  await ouvrirEcran(page, "Tendances", "photos");
  await page.waitForTimeout(700);
  const comp = page.locator("[data-comparateur]");
  const avant = await comp.locator("[data-choix-avant] option").count();
  await comp.locator("[data-curseur-comparateur]").fill("20");
  const valeur = await comp.locator("[data-curseur-comparateur]").inputValue();
  console.log(
    "4. AVANT / APRÈS        :",
    (await comp.count()) === 1 && avant === 2 && valeur === "20" ? "deux semaines de photos, curseur à 20 %" : `*** comparateur ${await comp.count()}, ${avant} semaines, curseur ${valeur} ***`
  );
} catch (e) {
  console.log("ECHEC :", e.message.split("\n")[0]);
}

console.log("ERREURS JS :", erreurs.length ? JSON.stringify(erreurs) : "aucune");
await nav.close();
serveur.close();
