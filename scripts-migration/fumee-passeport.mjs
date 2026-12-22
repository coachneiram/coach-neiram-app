/**
 * Fumée « Mon passeport 4 Gestes » (12 décembre 2026) : la carte de l'écran
 * Séances lit le résumé sur la plateforme (simulée), affiche palier, re-test
 * et AUTONOME 90, déclare la séance en autonomie, et n'apparaît pas sans
 * code plateforme.
 */

import { chromium } from "playwright";
import { appareil, sansAides } from "./appareil.mjs";
import { ouvrirTuile } from "./parcours.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveur = createServer((req, res) => {
  const chemin = req.url.split("?")[0];
  const c = join(DIST, chemin === "/" ? "index.html" : chemin);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(4761, r));

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const erreurs = [];
const PROFIL = {
  firstName: "Sabine", name: "Sabine", sex: "femme", age: 42, heightCm: 165, startWeightKg: 72,
  activityLevel: "actif", goal: "maintien", sessionsPerWeek: 3, trainingMode: "app", coachingMode: "presentiel",
  dietType: "aucun", allergies: [], reportReminderEnabled: false
};
let autonomie = false;
let avecPopup = false;
const requetes = [];

async function ouvrir(avecCode, popupJournal = false) {
  const ctx = await nav.newContext({ ...appareil() });
  await ctx.addInitScript(({ profil, code }) => {
    localStorage.clear();
    localStorage.setItem("coach_profile", JSON.stringify(profil));
    if (code) localStorage.setItem("acces_plateforme", code);
  }, { profil: PROFIL, code: avecCode ? "NEIRAM-AB12CD" : null });
  await ctx.addInitScript(sansAides);
  await ctx.route("https://coach-neiram-os.pelissier-marien.workers.dev/**", async (route) => {
    const r = route.request();
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-neiram-code", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
    if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    requetes.push({ url: r.url(), methode: r.method(), code: r.headers()["x-neiram-code"], corps: r.postData() });
    if (r.url().endsWith("/api/app/fin-choix")) return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ ok: true }) });
    if (r.url().endsWith("/api/app/autonomie")) { autonomie = true; return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({ ok: true, deja: false }) }); }
    return route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: JSON.stringify({
      renouvellement: avecPopup ? { afficher: true, etape: 30, titre: "Ton engagement se termine le 30/04. Tu veux continuer ?", message_arret: "Si tu arrêtes, le 01/05 tu perds l'accès à : ton programme. Ton historique reste exportable.", option_legere: "", options: [{ formule: "acces-plateforme", nom: "Accès plateforme", prix: "29,99 €/mois", lien: "https://buy.stripe.com/9B6cN66t2aBy30keRL3gk0d" }] } : null,
      palier: { n: 2, nom: "Fondations", total: 5 }, prochain_retest: { du: "2027-03-13", libelle: "Re-test trimestriel" }, tests: 2,
      autonome: { semaine: 5, seances: 5, objectif: 12, autonomie_total: 6, autonomie_semaine: autonomie ? 2 : 1, autonomie_aujourdhui: autonomie, permis: false, modules: { valides: 1, total: 3 } }
    }) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto("http://localhost:4761/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);
  if (popupJournal) {
    await page.waitForTimeout(900);
    return { ctx, page };
  }
  await page.getByRole("button", { name: "Séances", exact: true }).first().click();
  await page.waitForTimeout(900);
  return { ctx, page };
}

try {
  const sans = await ouvrir(false);
  await ouvrirTuile(sans.page, "progres");
  const absente = !(await sans.page.$("[data-passeport-plateforme]")) && !(await sans.page.$('[data-tuile="passeport"]'));
  console.log("1. SANS CODE            :", absente && !requetes.length ? "aucune carte, aucun appel" : "*** carte ou appel sans code ***");
  await sans.ctx.close();

  const { page } = await ouvrir(true);
  const carte = page.locator("[data-passeport-plateforme]");
  await ouvrirTuile(page, "progres", "passeport");
  await carte.waitFor({ timeout: 5000 });
  const texte = (await carte.innerText()).replace(/\s+/g, " ");
  const okLecture = /Palier 2\/5 · Fondations/.test(texte) && /Re-test trimestriel : 13 mars 2027/.test(texte) && /AUTONOME 90 · semaine 5\/12/.test(texte) && /Séances avec Marien : 5\/12/.test(texte) && /1\/3 modules/.test(texte);
  console.log("2. LECTURE              :", okLecture && requetes[0].methode === "GET" && requetes[0].code === "NEIRAM-AB12CD" ? "palier, re-test, AUTONOME 90 et modules affichés ; code dans l'en-tête" : `*** ${texte} ***`);
  await page.getByRole("button", { name: "J'ai fait ma séance en autonomie aujourd'hui" }).click();
  await page.waitForTimeout(900);
  const apres = (await carte.innerText()).replace(/\s+/g, " ");
  const post = requetes.find((r) => r.methode === "POST");
  console.log("3. AUTONOMIE            :", post && /"jour":"\d{4}-\d{2}-\d{2}"/.test(post.corps) && /Séance en autonomie du jour notée/.test(apres) && /cette semaine : 2/.test(apres) ? "déclarée, bouton passé à « notée », compteur relu" : `*** ${apres} ***`);
  const lien = await carte.locator("a").getAttribute("href");
  console.log("4. LIEN PLATEFORME      :", lien === "https://coach-neiram-os.pelissier-marien.workers.dev/#passeport" ? "vers Mon passeport" : `*** ${lien} ***`);
  // 5. Pop-up de fin d'engagement : sur le Journal, jamais sur l'écran Séances
  const surSeances = !!(await page.$("[data-popup-engagement]"));
  avecPopup = true;
  const j = await ouvrir(true, true);
  await j.page.locator("[data-popup-engagement]").waitFor({ timeout: 5000 });
  await j.page.getByRole("button", { name: "J'arrête à la fin" }).click();
  const arret = (await j.page.locator("[data-popup-engagement]").innerText()).replace(/\s+/g, " ");
  await j.page.getByRole("button", { name: "Retour" }).click();
  await j.page.getByRole("button", { name: "J'en parle à mon coach" }).click();
  await j.page.waitForTimeout(600);
  const choix = requetes.find((r) => r.url.endsWith("/api/app/fin-choix"));
  console.log("5. POP-UP FIN           :", !surSeances && /tu perds l'accès à/.test(arret) && choix && /"choix":"coach"/.test(choix.corps) ? "Journal seulement, message d'arrêt, choix « coach » envoyé" : `*** séances ${surSeances} ${arret} ***`);
} catch (e) {
  console.log("ECHEC :", e.message.split("\n")[0]);
}

console.log("ERREURS JS :", erreurs.length ? JSON.stringify(erreurs) : "aucune");
await nav.close();
serveur.close();
