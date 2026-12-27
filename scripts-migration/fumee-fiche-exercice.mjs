/**
 * Fumée : fiche d'un exercice et bibliothèque (refonte du 22 décembre 2026).
 *
 *   1. SÉANCE EN COURS : « Voir le mouvement » ouvre la fiche par-dessus la
 *      séance, avec les étapes de Marien ; elle tient dans la largeur ;
 *   2. RETOUR : la saisie en cours est intacte ;
 *   3. RÉGLAGES ET ERREURS repliés, lisibles en un geste ; vidéo proposée ;
 *   4. BIBLIOTHÈQUE : la recherche et le filtre par matériel réduisent la
 *      liste ; « Voir » ouvre la fiche sans choisir l'exercice ;
 *   5. SANS FICHE : un exercice inventé n'a pas de bouton ;
 *   6. SÉANCE TYPE : la fiche s'ouvre aussi depuis la modification ;
 *   7. TEXTES INDISPONIBLES (réseau coupé avant le chargement) : la fiche
 *      s'ouvre, sans erreur.
 * Le corps 3D doit être réellement dessiné, avec du rouge ; le détail des
 * mouvements a sa propre fumée (fumee-anatomie.mjs).
 *
 *   cd app && npm run build && cd ..
 *   node scripts-migration/fumee-fiche-exercice.mjs
 */

import { chromium } from "playwright";
import { appareil, nomAppareil, sansAides } from "./appareil.mjs";
import { ouvrirBibliotheque, ouvrirExercice, ouvrirRepli } from "./parcours.mjs";
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "dist");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const serveur = createServer((req, res) => {
  const c = join(DIST, req.url === "/" ? "index.html" : req.url.split("?")[0]);
  if (!existsSync(c)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(c)] || "application/octet-stream" });
  res.end(readFileSync(c));
});
await new Promise((r) => serveur.listen(4767, r));
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const erreurs = [];
let defauts = 0;
const verifier = (nom, ok, detail = "") => {
  if (!ok) defauts++;
  console.log(`${nom.padEnd(24)}: ${ok ? "ok" : "*** DÉFAUT ***"}${detail ? " · " + detail : ""}`);
};

async function ouvrir() {
  const ctx = await nav.newContext({ ...appareil(), serviceWorkers: "block" });
  await ctx.addInitScript(sansAides);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.addInitScript(() => {
    if (localStorage.getItem("coach_profile")) return;
    localStorage.setItem(
      "coach_profile",
      JSON.stringify({
        firstName: "Sabine", name: "Sabine", sex: "femme", age: 40, heightCm: 165, startWeightKg: 62,
        activityLevel: "modere", goal: "forme", sessionsPerWeek: 3,
        trainingMode: "app", coachingMode: "presentiel", dietType: "aucun", allergies: []
      })
    );
    localStorage.setItem(
      "coach_routines",
      JSON.stringify([
        {
          id: "r1", name: "Bas du corps", color: "#F5A040",
          exercises: [
            { id: "p1", name: "Squat barre", mode: "muscu", sets: "3", reps: "8", weight: "40" },
            { id: "p2", name: "Danse du ventre lestée", mode: "muscu", sets: "2", reps: "10", weight: "" }
          ]
        }
      ])
    );
  });
  await page.goto("http://localhost:4767/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Séances", exact: true }).last().click();
  await page.waitForTimeout(500);
  return { ctx, page };
}

const fiche = (page) => page.locator("[data-fiche-exercice]");
const retour = async (page) => {
  await page.locator(".fiche-exercice [data-sous-page-retour]").last().click();
  await page.waitForTimeout(400);
};
const etapes = async (page) => {
  await page.locator("[data-fiche-etapes] li").first().waitFor({ timeout: 5000 }).catch(() => {});
  return page.locator("[data-fiche-etapes] li").count();
};

try {
  const { ctx, page } = await ouvrir();
  await page.getByRole("button", { name: "Commencer : Bas du corps" }).first().click().catch(() => {});
  await page.locator("[data-exercice='0']").waitFor({ timeout: 5000 });
  const charge = page.locator("[data-serie-courante]").getByLabel("Charge (kg)", { exact: true });
  await charge.fill("42,5");

  await page.locator("[data-exercice='0'] [data-voir-mouvement]").click();
  const n = await etapes(page);
  // Un message passager (le rappel de bilan, le dimanche) s'affiche par-dessus
  // tout l'ecran : attendre qu'il parte avant de mesurer ce qui est devant.
  await page.locator(".toast").waitFor({ state: "hidden", timeout: 15000 }).catch(() => {});
  const devant = await fiche(page).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(r.left + r.width / 2, Math.max(r.top, 80) + 20));
  });
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  verifier("1. SÉANCE EN COURS", n >= 2 && devant && deborde <= 0, `${n} étapes, fiche devant la séance ${devant}`);

  await ouvrirRepli(page, "fiche-reglages");
  await ouvrirRepli(page, "fiche-erreurs");
  const lignes = await page.locator(".fiche-exercice .fiche-liste li").count();
  const video = await page.locator("[data-fiche-video]").getAttribute("href").catch(() => "");
  verifier("3. CONSEILS REPLIÉS", lignes >= 2 && /^https:\/\//.test(video), `${lignes} conseils, vidéo proposée`);
  // Le corps se voit à l'écran : on compte les pixels rouges de la capture.
  const toile = page.locator("[data-corps-exercice] canvas");
  await toile.first().waitFor({ timeout: 15000 }).catch(() => {});
  let rouges = 0;
  for (let i = 0; i < 12 && rouges < 300; i++) {
    await page.waitForTimeout(500);
    if (!(await toile.count())) continue;
    await toile.first().scrollIntoViewIfNeeded();
    const png = (await toile.first().screenshot()).toString("base64");
    rouges = await page.evaluate(async (b) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let r = 0;
      for (let k = 0; k < d.length; k += 4) if (d[k] > 140 && d[k + 1] < 70 && d[k + 2] < 70) r++;
      return r;
    }, png);
  }
  verifier("4 bis. CORPS 3D", rouges >= 300, `${rouges} points rouges à l'écran`);

  await retour(page);
  verifier("2. RETOUR", (await fiche(page).count()) === 0 && (await charge.inputValue()) === "42,5", "42,5 kg toujours saisis");

  await ouvrirExercice(page, 1);
  verifier("5. SANS FICHE", (await page.locator("[data-exercice='1'] [data-voir-mouvement]").count()) === 0, "pas de bouton sur un exercice inventé");

  await ouvrirBibliotheque(page);
  const lignesBiblio = page.locator(".biblio-ligne");
  const total = await lignesBiblio.count();
  await page.locator('[data-famille="poulies"]').click();
  await page.waitForTimeout(200);
  const poulies = await lignesBiblio.count();
  await page.locator('[data-famille="tous"]').click();
  await page.getByRole("textbox", { name: "Nom de ton exercice" }).fill("rowing");
  await page.waitForTimeout(200);
  const rowing = await lignesBiblio.count();
  await lignesBiblio.first().locator("[data-voir-mouvement]").click();
  const nb = await etapes(page);
  await retour(page);
  const toujours = await lignesBiblio.count();
  verifier(
    "4. BIBLIOTHÈQUE",
    total > 50 && poulies > 0 && poulies < total && rowing > 0 && rowing < total && nb >= 2 && toujours === rowing,
    `${total} exercices, ${poulies} aux poulies, ${rowing} pour « rowing », fiche ouverte puis liste retrouvée`
  );
  await ctx.close();

  {
    const { ctx: c2, page: p2 } = await ouvrir();
    await p2.getByRole("button", { name: "Modifier : Bas du corps" }).click();
    await p2.waitForTimeout(400);
    await p2.locator('[data-voir-mouvement="Squat barre"]').last().click();
    verifier("6. SÉANCE TYPE", (await etapes(p2)) >= 2, "fiche ouverte depuis la modification");
    await c2.close();
  }
  {
    const { ctx: c3, page: p3 } = await ouvrir();
    await p3.getByRole("button", { name: "Commencer : Bas du corps" }).first().click().catch(() => {});
    await p3.locator("[data-exercice='0']").waitFor({ timeout: 5000 });
    await p3.route("**/fiches-exercices-donnees*", (r) => r.abort());
    await p3.locator("[data-exercice='0'] [data-voir-mouvement]").click();
    await p3.waitForTimeout(800);
    const texte = await fiche(p3).innerText();
    verifier("7. TEXTES INDISPONIBLES", /Squat barre/.test(texte) && (await p3.locator("[data-fiche-etapes]").count()) === 0, "nom et vidéo restent, pas d'écran blanc");
    await c3.close();
  }
} catch (e) {
  defauts++;
  console.log("ECHEC :", e.message.split("\n").slice(0, 4).join(" | "));
}
console.log("APPAREIL :", nomAppareil());
console.log("ERREURS JS :", erreurs.length ? erreurs.join(" | ") : "aucune");
await nav.close();
serveur.close();
process.exit(defauts || erreurs.length ? 1 : 0);
