/**
 * Fumee : retrouver un exercice en tapant le nom ecrit sur la machine
 * (demande de Marien du 22 decembre 2026).
 *
 *   1. « hammer low row » montre le tirage bas convergent et le modele ;
 *   2. sa fiche s'ouvre : corps en 3D, etapes, marques ou le trouver ;
 *   3. on l'ajoute a la seance sous son nom d'exercice.
 */

import { chromium } from "playwright";
import { appareil, sansAides } from "./appareil.mjs";
import { ouvrirBibliotheque as ajouterUnExercice } from "./parcours.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const serveur = createServer((req, res) => {
  const c = join(DIST, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(4748, r));

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const erreurs = [];

const ctx = await nav.newContext(appareil("Pixel 7"));
await ctx.addInitScript(sansAides);
const page = await ctx.newPage();
page.on("pageerror", (e) => erreurs.push(e.message));
await page.addInitScript(() => {
  if (localStorage.getItem("coach_profile")) return;
  localStorage.setItem("coach_profile", JSON.stringify({
    firstName: "Thomas", sex: "homme", age: 36, heightCm: 180, startWeightKg: 80,
    activityLevel: "modere", goal: "maintien", sessionsPerWeek: 3,
    trainingMode: "app", coachingMode: "presentiel", dietType: "aucun", allergies: []
  }));
  localStorage.setItem("coach_routines", JSON.stringify([{ id: "r1", name: "Haut du corps", description: "Pecs / Dos", color: "#2DD4BF" }]));
});

const dire = (titre, bon, detail) => { console.log(titre, bon ? "ok" : `*** ${detail} ***`); if (!bon) erreurs.push(titre); };

try {
  await page.goto("http://localhost:4748/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);
  // Barre du bas sur telephone : « Séances » (« Entraînements » est le menu du grand ecran).
  await page.getByRole("button", { name: "Séances", exact: true }).first().click();
  await page.waitForTimeout(400);
  await page.getByText("Haut du corps").first().click();
  await page.waitForTimeout(400);
  await ajouterUnExercice(page);

  const champ = page.locator("[data-exercice-tape]").getByRole("textbox", { name: "Nom de ton exercice" });
  await champ.fill("hammer low row");
  const ligne = page.locator(".biblio-ligne").filter({ hasText: "Tirage bas convergent" });
  const lignes = await page.locator(".biblio-ligne").count();
  const modele = (await ligne.locator("[data-modele]").allInnerTexts()).join();
  dire("1. RECHERCHE :", lignes === 1 && modele === "Hammer Strength Iso-Lateral Low Row", `${lignes} ligne(s), modèle « ${modele} »`);
  if (process.env.MACHINES_PNG) await page.screenshot({ path: process.env.MACHINES_PNG + "-1.png" });

  await ligne.locator("[data-voir-mouvement]").click();
  await page.getByRole("button", { name: "3/4" }).waitFor({ timeout: 15000 });
  await page.locator("[data-fiche-etapes] li").first().waitFor();
  const etapes = await page.locator("[data-fiche-etapes] li").count();
  const fiche = await page.locator(".fiche-exercice").innerText();
  dire("2. FICHE :", etapes === 3 && /Hammer Strength, Technogym, Matrix, Panatta, gym80/.test(fiche), `${etapes} étape(s)`);
  if (process.env.MACHINES_PNG) { await page.waitForTimeout(1500); await page.screenshot({ path: process.env.MACHINES_PNG + "-2.png" }); }

  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await ligne.locator(".biblio-choix").click();
  await page.waitForTimeout(500);
  const seance = await page.locator(".modal-panel").last().innerText();
  dire("3. SÉANCE :", /Tirage bas convergent \(low row\)/.test(seance), "exercice absent de la séance");
} catch (e) {
  erreurs.push(e.message);
}
console.log(erreurs.length ? `*** ${erreurs.join(" | ")} ***` : "TOUT EST BON");
await nav.close();
serveur.close();
process.exit(erreurs.length ? 1 : 0);
