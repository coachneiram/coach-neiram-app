/**
 * Fumée : application gardée ouverte la nuit, et effacement des données.
 *
 *   1. RÉVEIL : le Journal resté sur aujourd'hui passe au nouveau jour ;
 *   2. ANCIENNE DATE : un jour consulté exprès reste affiché ;
 *   2b. SÉANCE DU SOIR : remplie le soir, validée le matin, elle garde sa
 *      date et l'heure tapée, puis l'écran passe au nouveau jour ;
 *   3. PHOTOS : le lundi, celles de la semaine passée ne s'affichent plus ;
 *   4. REFUS : dire non à la confirmation n'efface rien ;
 *   5. EFFACEMENT : le suivi disparaît, le code d'accès reste, l'app
 *      redémarre sur l'accueil.
 *
 *   cd app && npm run build && cd ..
 *   node scripts-migration/fumee-nuit-effacement.mjs
 */

import { chromium } from "playwright";
import { appareil, sansAides, ouvrirEcran, ouvrirReglages } from "./appareil.mjs";
import { ouvrirRepli } from "./parcours.mjs";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4791;
const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveur = createServer((req, res) => {
  const c = join(DIST, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(PORT, r));
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const erreurs = [];
const verifier = (nom, ok, detail = "") => console.log(`${nom.padEnd(24)}: ${ok ? "ok" : "*** DÉFAUT ***"}${detail ? " · " + detail : ""}`);

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
// Dimanche soir ; la semaine change pendant la nuit.
const SOIR = new Date("2026-12-13T22:30:00");
const MATIN = new Date("2026-12-14T07:30:00");

const ctx = await nav.newContext({ ...appareil(), serviceWorkers: "block", locale: "fr-FR" });
await ctx.addInitScript(sansAides);
await ctx.addInitScript((PIXEL) => {
  if (sessionStorage.getItem("prepare")) return;
  sessionStorage.setItem("prepare", "1");
  localStorage.setItem("coach_profile", JSON.stringify({
    name: "Sabine", sex: "femme", age: 40, heightCm: 165, startWeightKg: 62, activityLevel: "modere", goal: "forme",
    sessionsPerWeek: 3, trainingMode: "app", coachingMode: "presentiel", dietType: "aucun", allergies: []
  }));
  localStorage.setItem("coach_photos_2026-12-07", JSON.stringify({ face: PIXEL, profil: PIXEL, dos: PIXEL }));
  localStorage.setItem("acces_plateforme", "essai");
  localStorage.setItem("autre_site", "essai");
}, PIXEL);
const page = await ctx.newPage();
page.on("pageerror", (e) => erreurs.push(e.message));
await page.clock.install({ time: SOIR });

const visibilite = (etat) =>
  page.evaluate((etat) => {
    Object.defineProperty(document, "visibilityState", { value: etat, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, etat);
const dormir = async () => {
  await visibilite("hidden");
  await page.clock.setSystemTime(MATIN);
  await visibilite("visible");
  await page.waitForTimeout(500);
};
const ouvrir = async () => {
  await page.clock.setSystemTime(SOIR);
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
};
const dateAffichee = async () => (await page.locator("body").innerText()).match(/\d{2} décembre 2026/)?.[0];

try {
  await ouvrir();
  const avant = await dateAffichee();
  await dormir();
  const apres = await dateAffichee();
  verifier("1. RÉVEIL", avant === "13 décembre 2026" && apres === "14 décembre 2026", `${avant} puis ${apres}`);

  await ouvrir();
  await page.getByRole("button", { name: "Jour précédent" }).click();
  await dormir();
  const gardee = await dateAffichee();
  verifier("2. ANCIENNE DATE", gardee === "12 décembre 2026", gardee);

  // Suivi par Google Sheets : l'ecran Seances sert a pointer (Seances.jsx).
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem("coach_profile"));
    localStorage.setItem("coach_profile", JSON.stringify({ ...p, trainingMode: "sheets" }));
  });
  await ouvrir();
  await ouvrirEcran(page, "Séances");
  await page.waitForTimeout(500);
  await page.locator("input[type=time]").fill("19:05");
  await dormir();
  await page.getByRole("button", { name: "Séance faite" }).click();
  await page.waitForTimeout(500);
  const [seance] = await page.evaluate(() => JSON.parse(localStorage.getItem("coach_sessions") || "[]"));
  const ensuite = await page.locator("input[type=date]").first().inputValue();
  verifier("2b. SÉANCE DU SOIR", seance?.date === "2026-12-13" && seance?.startTime === "19:05" && ensuite === "2026-12-14", `${seance?.date} ${seance?.startTime}, puis ${ensuite}`);

  await ouvrir();
  await ouvrirEcran(page, "Tendances", "photos");
  await page.waitForTimeout(600);
  const compter = () => page.locator("button[aria-label^='Photo : '][style*='data:image']").count();
  const photosSoir = await compter();
  await dormir();
  const photosMatin = await compter();
  verifier("3. PHOTOS", photosSoir >= 3 && photosMatin === 0, `${photosSoir} le dimanche, ${photosMatin} le lundi`);

  await ouvrir();
  await ouvrirReglages(page);
  await page.waitForTimeout(500);
  await ouvrirRepli(page, "donnees");
  const bouton = page.locator("[data-effacer-tout] button");
  const cles = () => page.evaluate(() => Object.keys(localStorage).sort());
  page.once("dialog", (d) => d.dismiss());
  await bouton.click();
  await page.waitForTimeout(300);
  verifier("4. REFUS", (await cles()).includes("coach_profile"));

  page.on("dialog", (d) => d.accept());
  await bouton.scrollIntoViewIfNeeded();
  if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE });
  await bouton.click();
  await page.waitForTimeout(1800);
  const restes = await cles();
  // « cn_consentement_ia » est repose par sansAides a chaque chargement.
  const suivi = restes.filter((c) => /^(coach|cn)_/.test(c) && c !== "cn_consentement_ia");
  const accueil = !(await page.getByRole("button", { name: "Jour précédent" }).count());
  verifier("5. EFFACEMENT", !suivi.length && restes.includes("acces_plateforme") && restes.includes("autre_site") && accueil, restes.join(", "));
} catch (e) {
  console.log("ECHEC", e.message);
} finally {
  console.log("ERREURS JS :", erreurs.length ? erreurs.join(" | ") : "aucune");
  await nav.close();
  serveur.close();
}
