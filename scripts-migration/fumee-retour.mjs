/**
 * Fumee : geste retour et Echap ne font jamais perdre une saisie.
 *
 *   1. seance ouverte sans rien toucher : le retour la ferme, sans question ;
 *   2. note saisie puis retour : question ; « Annuler » garde tout, et le
 *      retour suivant repose la question au lieu de quitter l'application ;
 *   3. seance rouverte apres un rechargement, meme protection ;
 *   4. Réglages modifies puis Echap : question ; non modifies : fermeture ;
 *   5. toutes les fenetres refermees, la page defile de nouveau.
 *
 *   cd app && npm run build && cd .. && node scripts-migration/fumee-retour.mjs
 */
import { chromium } from "playwright";
import { appareil, nomAppareil, ouvrirEcran, ouvrirReglages, sansAides } from "./appareil.mjs";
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
await new Promise((r) => serveur.listen(4702, r));
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
let ok = true;
const ligne = (n, r, d = "") => { if (!r) ok = false; console.log(`${r ? "OK  " : "RATE"} ${n}${d ? " : " + d : ""}`); };

try {
  const ctx = await nav.newContext({ ...appareil(), serviceWorkers: "block" }), page = await ctx.newPage(), erreurs = [], questions = [];
  let accepter = false;
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("dialog", (d) => { questions.push(d.message()); return accepter ? d.accept() : d.dismiss(); });
  await page.addInitScript(sansAides);
  await page.addInitScript(() => {
    if (localStorage.getItem("coach_profile")) return;
    localStorage.setItem("coach_profile", JSON.stringify({ firstName: "Test", sex: "homme", age: 30, heightCm: 175, startWeightKg: 70, activityLevel: "modere", goal: "forme", sessionsPerWeek: 3, trainingMode: "app", coachingMode: "presentiel", dietType: "aucun", allergies: [] }));
    localStorage.setItem("coach_routines", JSON.stringify([{ id: "r1", name: "Haut", color: "#F5A040", exercises: [{ id: "p1", name: "Développé couché", mode: "muscu", sets: "3", reps: "8", weight: "40" }] }]));
  });
  await page.goto("http://localhost:4702/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);
  for (let i = 0; i < 4; i++) { const b = page.getByRole("button", { name: /^(Plus tard|Fermer|Compris|Passer|C'est parti)/ }).first(); if (!(await b.isVisible().catch(() => false))) break; await b.click(); await page.waitForTimeout(250); }
  const panneau = page.locator(".modal-panel"), retour = async () => { await page.evaluate(() => history.back()); await page.waitForTimeout(350); };
  const brouillon = () => page.evaluate(() => localStorage.getItem("brouillon_seance_neiram"));
  const ouvrir = async () => { await page.getByRole("button", { name: /^Commencer/ }).first().click(); await panneau.waitFor(); await page.waitForTimeout(200); };

  await ouvrirEcran(page, "Séances");
  await ouvrir(); await retour();
  ligne("séance intacte : le retour ferme sans question", (await panneau.count()) === 0 && questions.length === 0, questions.join(" | "));

  await ouvrir();
  const charge = page.locator('.modal-panel input:visible').first();
  await charge.fill("52"); await page.waitForTimeout(200);
  await retour();
  ligne("saisie en cours : une question est posée", questions.length === 1 && /sera perdu/.test(questions[0]), questions.join(" | "));
  ligne("« Annuler » garde la séance", (await panneau.count()) === 1 && (await charge.inputValue()) === "52" && !!(await brouillon()));
  await retour();
  ligne("le retour suivant vise encore la séance", questions.length === 2 && (await panneau.count()) === 1 && page.url().includes("4702"));
  await page.reload(); await page.waitForTimeout(900); await ouvrirEcran(page, "Séances"); await panneau.waitFor({ timeout: 8000 }); await page.waitForTimeout(300); questions.length = 0;
  await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  ligne("séance rouverte : protégée aussi", questions.length === 1 && (await panneau.count()) === 1);
  accepter = true; await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  ligne("« OK » ferme et oublie le brouillon", (await panneau.count()) === 0 && !(await brouillon()));

  accepter = false; questions.length = 0;
  await ouvrirReglages(page, []); await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  ligne("Réglages non modifiés : fermeture sans question", questions.length === 0 && (await panneau.count()) === 0, questions.join(" | "));
  await ouvrirReglages(page, ["moi"]); await page.locator(".modal-panel input:visible").first().fill("Autre"); await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  ligne("Réglages modifiés : une question est posée", questions.length === 1 && (await panneau.count()) === 1);
  accepter = true; await page.keyboard.press("Escape"); await page.waitForTimeout(350);
  for (let i = 0; i < 4 && (await page.locator("[data-sous-page]").count()); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  ligne("la page défile de nouveau", (await page.evaluate(() => document.body.style.overflow)) !== "hidden");
  ligne("aucune erreur", !erreurs.length, erreurs.join(" | "));
} catch (e) { ligne("déroulé", false, e.message.split("\n").slice(0, 6).join(" | ")); }
await nav.close(); serveur.close();
console.log(ok ? `\nRetour et Échap : aucune saisie perdue (${nomAppareil()}).` : "\nRetour et Échap : des points à corriger.");
process.exit(ok ? 0 : 1);
