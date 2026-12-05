/**
 * Fumée : carte cadeau DÉCLIC (4 décembre 2026).
 *
 * Le navigateur parle au VRAI Worker (worker/coach-neiram-proxy.js), en
 * mémoire, sur une base SQLite de test (tests/faux-d1.mjs) : chaque appel
 * au proxy est intercepté et rejoué dans le Worker. Le « script Google »
 * est simulé. L'heure du SERVEUR est pilotée ici, celle du téléphone par
 * l'horloge de Playwright.
 *
 *   1. accueil → « J'ai une carte DÉCLIC » → code → prénom → onglets
 *      Séances / Nutrition seulement, bandeau « 30 jours restants » ;
 *      Nutrition : repères de base et portions du jour, sans calories ;
 *   2. Séances : séance 1/8 (A), échauffement, vidéos, consigne de charge ;
 *      pointage au clavier français (« 62,5 » kg, RPE « 6,5 ») → « Séance
 *      1/8 », événement « declic » reçu par le script avec RPE 6.5 et
 *      « Presse à cuisses 62.5 kg » ;
 *   3. date du téléphone +40 jours : l'accès reste ouvert (heure serveur) ;
 *   4. code activé sur un 2e téléphone : le 1er retombe sur l'écran de code ;
 *   5. fin d'accès (serveur +31 jours) : écran de fin SEUL, 1/8, charges,
 *      texte des 99 €, bouton « Écrire à Marien » vers WhatsApp ;
 *   6. aucune erreur dans la console.
 *
 *   cd app && npm run build && cd ..
 *   node scripts-migration/fumee-carte-declic.mjs [dossier-captures]
 */

import { chromium } from "playwright";
import { appareil, sansAides } from "./appareil.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { fauxD1 } from "../tests/faux-d1.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const { default: worker } = await import("../worker/coach-neiram-proxy.js");

const PORT = 4753;
const CAPTURES = process.argv[2] || null;
const DIST = join(ICI, "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveurHttp = createServer((req, res) => {
  const chemin = req.url.split("?")[0];
  const c = join(DIST, chemin === "/" ? "index.html" : chemin);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveurHttp.listen(PORT, r));

// ── Le Worker, en mémoire ────────────────────────────────────────────
const JOUR = 86400000;
const ADMIN = "secret-admin-de-fumee-0123456789abcdef";
let heureServeur = Date.now();
const dateReelle = Date.now.bind(Date);
Date.now = () => heureServeur;
const env = { ADMIN_SECRET: ADMIN, COACH_SYNC_URL: "https://script.google.com/macros/s/FAUX/exec", COACH_SYNC_SECRET: "secret-de-fumee", DB: fauxD1() };
const recusParLeScript = [];
const fetchReel = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith("https://script.google.com/")) {
    recusParLeScript.push(JSON.parse(JSON.parse(init.body).charge));
    return new Response('{"ok":true}', { status: 200 });
  }
  return new Response("{}", { status: 404 });
};
const admin = async (chemin, corps) =>
  (await worker.fetch(new Request("https://proxy.test/admin/declic/" + chemin, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + ADMIN }, body: JSON.stringify(corps) }), env)).json();

/** Toute requête vers le proxy du coach est rejouée dans le Worker. */
async function brancherWorker(ctx) {
  await ctx.route(/coach-neiram-proxy\.[a-z-]+\.workers\.dev/, async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const entetes = { ...(await req.allHeaders()) };
    delete entetes.host;
    // L'application en production est servie depuis GitHub Pages : seule
    // origine admise par le Worker (localhost est refusé, à raison).
    entetes.origin = "https://coachneiram.github.io";
    const reponse = await worker.fetch(
      new Request("https://proxy.test" + u.pathname + u.search, { method: req.method(), headers: entetes, body: ["GET", "HEAD", "OPTIONS"].includes(req.method()) ? undefined : req.postDataBuffer() }),
      env
    );
    const corps = Buffer.from(await reponse.arrayBuffer());
    const h = {};
    reponse.headers.forEach((v, k) => (h[k] = v));
    // …et la réponse est rendue à la page servie en local.
    if (h["access-control-allow-origin"]) h["access-control-allow-origin"] = `http://localhost:${PORT}`;
    await route.fulfill({ status: reponse.status, headers: h, body: corps });
  });
}

const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const erreurs = [];
async function nouveauTelephone() {
  const ctx = await nav.newContext({ ...appareil("Pixel 7"), deviceScaleFactor: 2 });
  await brancherWorker(ctx);
  await ctx.addInitScript(sansAides);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("cn_synchro_locale", "1");
    } catch (e) {
      // sans stockage : rien
    }
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  // 401/403/409 voulus (autre téléphone, fin d'accès) : le navigateur les
  // signale en console ; ce ne sont pas des erreurs de l'application.
  page.on("console", (m) => m.type() === "error" && !/status of 40[139]/.test(m.text()) && erreurs.push(m.text()));
  return { ctx, page };
}

const net = (t) => t.replace(/[  ]/g, " ").replace(/\s+/g, " ");
let ok = true;
const ligne = (etiquette, reussi, detail) => {
  if (!reussi) ok = false;
  console.log(etiquette.padEnd(26), ":", reussi ? detail : `*** ${detail} ***`);
};
const capturer = async (page, nom) => {
  if (!CAPTURES) return;
  mkdirSync(CAPTURES, { recursive: true });
  await page.screenshot({ path: join(CAPTURES, nom + ".png") });
};

try {
  const carte = await admin("creer", { libelle: "Julie D." });
  ligne("0. CODE CRÉÉ", /^DECLIC-[A-HJ-NP-Z2-9]{6}$/.test(carte.code), "code au bon format, créé par l'Espace coach");

  // 1. Activation à l'accueil.
  const un = await nouveauTelephone();
  const page = un.page;
  await page.clock.install({ time: new Date(heureServeur) });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "J'ai une carte DÉCLIC" }).click();
  await page.locator("[data-code-declic]").fill(carte.code.toLowerCase().replace("-", " "));
  await page.locator("[data-prenom-declic]").fill("Julie");
  await page.locator("[data-activer-declic] button").click();
  await page.locator("[data-profil-declic]").waitFor({ timeout: 5000 });
  await capturer(page, "01-profil");
  await page.locator("[data-commencer-declic] button").click();
  await page.locator("[data-bandeau-declic]").waitFor({ timeout: 5000 });
  const onglets = await page.locator("nav button, [role=tab]").allInnerTexts();
  const texteOnglets = net(onglets.join(" | "));
  const bandeau = net(await page.locator("[data-bandeau-declic]").innerText());
  ligne(
    "1. ACCÈS 30 JOURS",
    bandeau === "Accès DÉCLIC : 30 jours restants" && /Séances/.test(texteOnglets) && /Nutrition/.test(texteOnglets) && !/Journal|Repas|Sommeil|Mesures|Tendances/.test(texteOnglets),
    `bandeau « ${bandeau} », onglets : ${texteOnglets}`
  );

  // 1 bis. Nutrition : repères et portions, rien d'autre.
  await page.getByRole("button", { name: /Nutrition/ }).first().click();
  await page.locator("[data-reperes-declic]").waitFor({ timeout: 5000 });
  const reperes = net(await page.locator("[data-reperes-declic]").innerText());
  await page.locator('[data-reperes-declic] button[aria-label="Ajouter une portion"]').first().click();
  await page.waitForTimeout(300);
  const portion = await page.locator("[data-reperes-declic] [data-portion]").first().innerText();
  await capturer(page, "01b-nutrition");
  ligne("   NUTRITION", /5 fruits et légumes par jour/.test(reperes) && /Portions du jour/i.test(reperes) && portion === "1" && !/kcal|calories/i.test(reperes), "repères de base + portions du jour, sans calories");

  // 2. Programme et pointage.
  await page.getByRole("button", { name: /Séances/ }).first().click();
  await page.locator("[data-programme-declic]").waitFor({ timeout: 5000 });
  const programme = net(await page.locator("[data-programme-declic]").innerText());
  const videos = await page.locator("[data-seance-declic] a[href^='https://youtube.com/']").count();
  ligne(
    "2. PROGRAMME",
    /Séance 0\/8/.test(programme) && /Séance 1\/8 · Séance A/.test(programme) && /Presse à cuisses/.test(programme) && /2 × 12 · RPE 6/.test(programme) && /mobilité hanches et épaules/.test(programme) && /RPE ≤ 6, augmente la charge/.test(programme) && videos === 6,
    `séance A affichée, ${videos} vidéos, consigne de charge`
  );
  // Saisie au clavier français, touche par touche : « 62,5 » kg et RPE « 6,5 »
  // (un champ type="number" jetait la virgule : 625 kg, RPE 65).
  await page.locator('[data-charge-declic="presse"]').pressSequentially("62,5", { delay: 30 });
  await page.locator('[data-charge-declic="tirage-vertical"]').pressSequentially("30", { delay: 30 });
  await page.locator("[data-duree-declic]").fill("50");
  await page.locator("[data-rpe-declic]").pressSequentially("6,5", { delay: 30 });
  const saisis = [await page.locator('[data-charge-declic="presse"]').inputValue(), await page.locator("[data-rpe-declic]").inputValue()];
  await page.locator("[data-pointer-declic] button").click();
  await page.locator("[data-declic-pointee]").waitFor({ timeout: 5000 });
  await page.waitForTimeout(800);
  const compteur = net(await page.locator("[data-compteur-declic]").innerText());
  const recu = recusParLeScript.find((e) => e.type === "declic");
  await capturer(page, "02-pointage");
  ligne(
    "   POINTAGE",
    compteur === "Séance 1/8" && saisis[0] === "62,5" && saisis[1] === "6,5" && !!recu && recu.rpe === 6.5 && recu.dureeMin === 50 && /Presse à cuisses 62\.5 kg/.test(recu.note || ""),
    `champs « ${saisis.join(" » / « ")} », compteur « ${compteur} », événement declic ${recu ? `reçu : RPE ${recu.rpe}, ${recu.dureeMin} min, « ${(recu.note || "").slice(0, 70)} »` : "ABSENT"}`
  );

  // 3. Téléphone +40 jours, serveur +2 jours.
  heureServeur += 2 * JOUR;
  await page.clock.setSystemTime(new Date(heureServeur + 40 * JOUR));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-bandeau-declic]").waitFor({ timeout: 5000 });
  await page.waitForTimeout(600);
  const bandeau3 = net(await page.locator("[data-bandeau-declic]").innerText());
  const fin3 = await page.locator("[data-ecran-fin-declic]").count();
  ligne("3. DATE +40 J", fin3 === 0 && bandeau3 === "Accès DÉCLIC : 28 jours restants", `toujours ouvert, « ${bandeau3} » (heure du serveur)`);
  await page.clock.setSystemTime(new Date(heureServeur));

  // 4. Deuxième téléphone.
  const deux = await nouveauTelephone();
  await deux.page.clock.install({ time: new Date(heureServeur) });
  await deux.page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });
  await deux.page.getByRole("button", { name: "J'ai une carte DÉCLIC" }).click();
  await deux.page.locator("[data-code-declic]").fill(carte.code);
  await deux.page.locator("[data-activer-declic] button").click();
  await deux.page.locator("[data-profil-declic]").waitFor({ timeout: 5000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-ecran-acces-declic="code"]').waitFor({ timeout: 5000 });
  const remplace = await page.locator("[data-declic-remplace]").count();
  await capturer(page, "03-autre-telephone");
  ligne("4. 2e TÉLÉPHONE", remplace === 1, "le 1er téléphone retombe sur l'écran de code, message « activée sur un autre téléphone »");
  // Il reprend la main (le 2e sera déconnecté à son tour).
  await page.locator("[data-code-declic]").fill(carte.code);
  await page.locator("[data-activer-declic] button").click();
  await page.locator("[data-bandeau-declic]").waitFor({ timeout: 5000 });

  // 5. Fin d'accès (heure serveur).
  heureServeur += 29 * JOUR;
  await page.clock.setSystemTime(new Date(heureServeur));
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-ecran-fin-declic]").waitFor({ timeout: 5000 });
  const fin = net(await page.locator("[data-ecran-fin-declic]").innerText());
  const lien = await page.locator("[data-whatsapp-declic]").getAttribute("href");
  const autres = await page.locator("[data-programme-declic], [data-bandeau-declic], nav").count();
  await capturer(page, "04-fin");
  ligne(
    "5. FIN D'ACCÈS",
    /Séances réalisées : 1\/8/.test(fin) &&
      /Presse à cuisses : 62,5 kg → 62,5 kg/.test(fin) &&
      /Ton accès DÉCLIC est terminé\. Les 99 € de ta carte sont déduits de ton 1er mois si tu démarres un suivi dans les 15 jours suivant ton bilan\./.test(fin) &&
      /Écrire à Marien/.test(fin) &&
      lien === "https://wa.me/33675359069?text=" + encodeURIComponent("Bonjour Marien, j'ai terminé mon programme DÉCLIC et je veux continuer") &&
      autres === 0,
    "écran de fin seul, résumé, texte des 99 €, WhatsApp pré-rempli"
  );

  // 6. Console.
  const vraies = erreurs.filter((e) => !/favicon|manifest/i.test(e));
  ligne("6. CONSOLE", vraies.length === 0, vraies.length ? vraies.join(" / ").slice(0, 300) : "aucune erreur");
} catch (e) {
  ok = false;
  console.log("*** ÉCHEC :", e.message);
} finally {
  await nav.close();
  serveurHttp.close();
  Date.now = dateReelle;
  globalThis.fetch = fetchReel;
}
console.log(ok ? "\nFUMÉE CARTE DÉCLIC : OK" : "\nFUMÉE CARTE DÉCLIC : DÉFAUT");
process.exit(ok ? 0 : 1);
