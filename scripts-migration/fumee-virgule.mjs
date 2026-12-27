/**
 * Fumée : virgule décimale (5 décembre 2026).
 *
 * Constat : dans Chromium (Android, émulation iPhone), un champ
 * type="number" jette la virgule : « 62,5 » devient 625. Les champs
 * décimaux passent par ChampDecimal (ui/primitives.jsx). On tape ici,
 * touche par touche, comme un client au clavier français :
 *
 *   1. Journal → Poids « 70,4 » et Masse grasse « 18,5 » : le champ garde
 *      la virgule pendant la frappe, le stockage reçoit 70.4 et 18.5 ;
 *   2. Séances (programme sur tableur) → RPE « 6,5 » → « Séance faite » :
 *      la séance est enregistrée avec un RPE de 6.5 (et non 65) ;
 *   3. Réglages → Poids de départ « 72,5 » : affiché tel quel ;
 *   4. aucun champ décimal n'est un type="number" sur ces écrans ;
 *   5. aucune erreur dans la console.
 *
 *   cd app && npm run build && cd ..
 *   node scripts-migration/fumee-virgule.mjs
 */

import { chromium } from "playwright";
import { appareil, sansAides, ouvrirReglages } from "./appareil.mjs";
import { fermerTuiles, ouvrirTuile } from "./parcours.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4754;
const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveur = createServer((req, res) => {
  const chemin = req.url.split("?")[0];
  const c = join(DIST, chemin === "/" ? "index.html" : chemin);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(PORT, r));

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const ctx = await nav.newContext({ ...appareil("Pixel 7"), locale: "fr-FR" });
await ctx.addInitScript(sansAides);
await ctx.addInitScript(() => {
  if (localStorage.getItem("coach_profile")) return;
  localStorage.setItem(
    "coach_profile",
    JSON.stringify({
      name: "Test", sex: "homme", age: 34, heightCm: 178, startWeightKg: 78,
      activityLevel: "modere", goal: "maintien", trainingMode: "sheets",
      coachingMode: "presentiel", dietType: "aucun", allergies: [], slots: []
    })
  );
});
const page = await ctx.newPage();
const erreurs = [];
page.on("pageerror", (e) => erreurs.push(e.message));
page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));

let ok = true;
const ligne = (etiquette, reussi, detail) => {
  if (!reussi) ok = false;
  console.log(etiquette.padEnd(24), ":", reussi ? detail : `*** ${detail} ***`);
};
const lire = (cle) => page.evaluate((c) => JSON.parse(localStorage.getItem(c) || "null"), cle);
/** Le champ qui suit un libellé de Field (le libellé est un <label> au-dessus). */
const champ = (racine, libelle) => racine.locator(`label:text-is("${libelle}")`).locator("xpath=..").locator("input").first();

try {
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);

  // 1. Journal : poids et masse grasse.
  await page.getByRole("button", { name: "Journal", exact: true }).first().click();
  await page.waitForTimeout(400);
  await ouvrirTuile(page, "corps");
  const poids = champ(page, "Poids (kg)");
  await poids.scrollIntoViewIfNeeded();
  await poids.click();
  await poids.pressSequentially("70,4", { delay: 40 });
  const mg = champ(page, "Masse grasse (%)");
  await mg.click();
  await mg.pressSequentially("18,5", { delay: 40 });
  await page.waitForTimeout(300);
  const affPoids = await poids.inputValue();
  const affMg = await mg.inputValue();
  const corps = (await lire("coach_body_logs")) || [];
  const jour = corps[corps.length - 1] || {};
  // Correction au milieu du nombre (27 décembre 2026) : le curseur reste où il est.
  await poids.click();
  await poids.evaluate((el) => el.setSelectionRange(1, 1));
  await poids.pressSequentially("12", { delay: 40 });
  const affMilieu = await poids.inputValue();
  // Virgule seule : aucun poids, et surtout pas 0 kg.
  await poids.fill("");
  await poids.pressSequentially(",", { delay: 40 });
  const virguleSeule = ((await lire("coach_body_logs")) || []).at(-1)?.weightKg;
  await poids.pressSequentially("5", { delay: 40 });
  const affVirgule = await poids.inputValue();
  await fermerTuiles(page);
  ligne("1a. CURSEUR", affMilieu === "7120,4", `« 12 » inséré dans « 70,4 » après le 7 : « ${affMilieu} »`);
  ligne("1b. VIRGULE SEULE", virguleSeule == null && affVirgule === ",5", `enregistré ${virguleSeule}, puis « ${affVirgule} »`);
  ligne("1. JOURNAL", affPoids === "70,4" && affMg === "18,5" && jour.weightKg === 70.4 && jour.bodyFatPct === 18.5, `affiché « ${affPoids} » / « ${affMg} », enregistré ${jour.weightKg} kg / ${jour.bodyFatPct} %`);

  // 2. Séances : RPE au demi-point.
  await page.getByRole("button", { name: "Séances", exact: true }).first().click();
  await page.waitForTimeout(500);
  const duree = champ(page, "Durée (min)");
  await duree.fill("50");
  const rpe = champ(page, "RPE (1-10)");
  await rpe.click();
  await rpe.pressSequentially("6,5", { delay: 40 });
  const affRpe = await rpe.inputValue();
  await page.getByRole("button", { name: "Séance faite" }).click();
  await page.waitForTimeout(500);
  const seances = (await lire("coach_sessions")) || [];
  const derniere = seances[seances.length - 1] || {};
  ligne("2. SÉANCE RPE", affRpe === "6,5" && derniere.rpe === 6.5 && derniere.durationMin === 50, `affiché « ${affRpe} », séance enregistrée RPE ${derniere.rpe}, ${derniere.durationMin} min`);

  // 3. Réglages : poids de départ.
  await ouvrirReglages(page);
  await page.waitForTimeout(500);
  const fenetre = page.locator(".modal-panel").last();
  const depart = champ(fenetre, "Poids de départ (kg)");
  await depart.scrollIntoViewIfNeeded();
  await depart.click();
  await depart.fill("");
  await depart.pressSequentially("72,5", { delay: 40 });
  const affDepart = await depart.inputValue();
  ligne("3. RÉGLAGES", affDepart === "72,5", `poids de départ affiché « ${affDepart} »`);
  const typesFenetre = await fenetre.locator("input[data-decimal]").evaluateAll((l) => l.map((x) => x.type));
  await page.keyboard.press("Escape");

  // 4. Plus de type=number sur les champs décimaux vus.
  ligne("4. TYPE TEXTE", typesFenetre.length >= 3 && typesFenetre.every((t) => t === "text"), `${typesFenetre.length} champs décimaux dans les réglages, tous en texte`);

  // 5. Console.
  const vraies = erreurs.filter((e) => !/favicon|manifest/i.test(e));
  ligne("5. CONSOLE", vraies.length === 0, vraies.length ? vraies.join(" / ").slice(0, 300) : "aucune erreur");
} catch (e) {
  ok = false;
  console.log("*** ÉCHEC :", e.message);
} finally {
  await nav.close();
  serveur.close();
}
console.log(ok ? "\nFUMÉE VIRGULE : OK" : "\nFUMÉE VIRGULE : DÉFAUT");
process.exit(ok ? 0 : 1);
