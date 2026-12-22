/**
 * Audit de simplicite : pour chaque ecran de l'app, a 390 x 844 (iPhone),
 * compte les blocs visibles au premier ecran, mesure la hauteur totale a
 * faire defiler, releve les cibles tactiles de moins de 44 px et fait une
 * capture du premier ecran.
 *
 *   cd app && npx vite build && cd ..
 *   CHROMIUM_PATH=/chemin/vers/chrome node scripts-migration/audit-simplicite.mjs <dossier> [libelle]
 *
 * Sortie : <dossier>/<ecran>.png et <dossier>/mesures.json.
 *
 * Un « bloc » est une carte (coin arrondi d'au moins 12 px, bordure pleine,
 * plus de 250 px de large) qui n'est pas dans une autre carte, ou une
 * tuile de sous-page. Il compte s'il depasse au moins 24 px dans la zone
 * visible (sous l'en-tete, au-dessus de la barre d'onglets).
 *
 * Donnees : celles des captures des stores (donnees-demo.mjs), Premium
 * actif, tutos deja vus. Aucun service exterieur n'est appele.
 */

import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { remplirDemo } from "./outils/donnees-demo.mjs";
import { ouvrirEcran } from "./appareil.mjs";
const TUTOS = ["journal","repas","nutrition","sommeil","mensurations","entrainements","tendances"].map((id) => ({ id }));

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(RACINE, "app", "dist");
const SORTIE = process.argv[2] || "/tmp/audit-simplicite";
const PORT = 4630;
mkdirSync(SORTIE, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const serveur = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  const chemin = join(DIST, url === "/" ? "index.html" : url);
  if (!existsSync(chemin)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TYPES[extname(chemin)] || "application/octet-stream" });
  res.end(readFileSync(chemin));
});
await new Promise((r) => serveur.listen(PORT, r));
const BASE = `http://localhost:${PORT}`;

// Quatre groupes dans la barre du bas depuis le 22/12/2026 : ouvrirEcran
// passe par la rubrique quand l'ecran n'y est pas directement.
const onglet = (nom) => (page) => ouvrirEcran(page, nom);
const sousOnglet = (nom) => async (page) => {
  await onglet("Repas")(page);
  await page.waitForTimeout(250);
  await page.locator(".sous-onglets").getByRole("button", { name: nom, exact: true }).click();
};

// { id, aller(page), conteneur : selecteur de la zone qui defile, premium : false = version gratuite, neuf : sans donnees }
const ECRANS = [
  { id: "journal", aller: onglet("Journal") },
  { id: "seances", aller: onglet("Séances") },
  { id: "repas", aller: onglet("Repas") },
  { id: "nutrition", aller: onglet("Nutrition") },
  { id: "sommeil", aller: onglet("Sommeil") },
  { id: "mesures", aller: onglet("Mesures") },
  { id: "tendances", aller: onglet("Tendances") },
  { id: "reglages", aller: async (p) => { if (await p.locator("[data-bouton-menu]").count()) { await p.locator("[data-bouton-menu]").click(); await p.locator("[data-bouton-reglages]").click(); } else await p.locator(".mobile-header").getByRole("button", { name: "Réglages", exact: true }).click(); }, conteneur: ".modal-panel, .sous-page" },
  { id: "accueil", neuf: true, aller: async () => {} }
];

const MESURER = (conteneurSel) => {
  const HAUT_VUE = 844;
  const nav = document.querySelector(".bottom-nav");
  const enteteEl = document.querySelector(".mobile-header");
  let conteneur = null;
  if (conteneurSel) {
    const tous = [...document.querySelectorAll(conteneurSel)].filter((e) => e.getBoundingClientRect().height > 0);
    conteneur = tous[tous.length - 1] || null;
  }
  const racine = conteneur || document.querySelector("main") || document.body;
  const haut = conteneur ? Math.max(0, racine.getBoundingClientRect().top) : enteteEl ? enteteEl.getBoundingClientRect().bottom : 0;
  const bas = conteneur ? Math.min(HAUT_VUE, racine.getBoundingClientRect().bottom) : nav && getComputedStyle(nav).display !== "none" ? nav.getBoundingClientRect().top : HAUT_VUE;
  const estCarte = (el) => {
    const cs = getComputedStyle(el);
    if (el.matches("[data-tuile]")) return true;
    return parseFloat(cs.borderTopLeftRadius) >= 12 && cs.borderTopStyle === "solid" && parseFloat(cs.borderTopWidth) > 0 && el.getBoundingClientRect().width > 250;
  };
  const cartes = [];
  const marcher = (el, dansCarte) => {
    for (const enfant of el.children) {
      const r = enfant.getBoundingClientRect();
      if (r.height === 0 && r.width === 0 && getComputedStyle(enfant).display === "none") continue;
      const c = !dansCarte && estCarte(enfant);
      if (c) cartes.push(enfant);
      if (!c || enfant.matches("[data-tuiles]")) marcher(enfant, dansCarte || c);
    }
  };
  marcher(racine, false);
  const visibles = cartes.filter((c) => {
    const r = c.getBoundingClientRect();
    return Math.min(r.bottom, bas) - Math.max(r.top, haut) >= 24;
  });
  // Tuiles : une grille compte pour un bloc (une ligne de tuiles = un bloc).
  const lignesTuiles = new Set(visibles.filter((c) => c.matches("[data-tuile]")).map((c) => Math.round(c.getBoundingClientRect().top)));
  const blocs = visibles.filter((c) => !c.matches("[data-tuile]")).length + lignesTuiles.size;
  const hauteur = conteneur ? racine.scrollHeight : document.scrollingElement.scrollHeight;
  const petites = [...racine.querySelectorAll("button, a, [role=button], input[type=checkbox], select")].filter((b) => {
    const r = b.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (b.closest(".titre-lecteur")) return false;
    return r.height < 44 && r.width < 44 ? true : r.height < 32;
  }).length;
  const mots = (racine.innerText || "").split(/\s+/).filter(Boolean).length;
  return { blocs, hauteur, petites, mots };
};

const navigateur = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const aujourdhui = new Date().toISOString().slice(0, 10);
const resultats = {};
const seulement = process.argv[3] ? process.argv[3].split(",") : null;
for (const e of ECRANS) {
  if (seulement && !seulement.includes(e.id)) continue;
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await contexte.newPage();
  const erreurs = [];
  page.on("pageerror", (x) => erreurs.push(x.message));
  await page.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
  if (!e.neuf) await page.addInitScript(remplirDemo, aujourdhui);
  await page.addInitScript(
    ({ ids, jour, premium }) => {
      localStorage.setItem("neiram_tutos_vus", JSON.stringify(ids));
      localStorage.setItem("neiram_derniere_sauvegarde", jour);
    },
    { ids: TUTOS.map((t) => t.id), jour: aujourdhui, premium: e.premium !== false }
  );
  try {
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await e.aller(page);
    await page.waitForTimeout(700);
    await page.addStyleTag({ content: "* { animation: none !important; transition: none !important; } .toast { display: none !important; }" });
    const m = await page.evaluate(MESURER, e.conteneur || null);
    await page.screenshot({ path: join(SORTIE, e.id + ".png") });
    // AUDIT_COMPLET=1 : aussi la page entiere (pour voir ce qui est sous le pli).
    if (process.env.AUDIT_COMPLET && !e.conteneur) await page.screenshot({ path: join(SORTIE, e.id + "-complet.png"), fullPage: true });
    resultats[e.id] = { ...m, erreurs };
    console.log(`${e.id.padEnd(18)} blocs ${String(m.blocs).padStart(2)}  hauteur ${String(m.hauteur).padStart(5)}  cibles<44 ${String(m.petites).padStart(3)}  mots ${m.mots}${erreurs.length ? "  ERREURS " + erreurs.join(" | ") : ""}`);
  } catch (x) {
    resultats[e.id] = { erreur: String(x.message || x).split("\n")[0] };
    console.log(`${e.id.padEnd(18)} ECHEC ${resultats[e.id].erreur}`);
    await page.screenshot({ path: join(SORTIE, e.id + ".png") }).catch(() => {});
  }
  await contexte.close();
}
writeFileSync(join(SORTIE, "mesures.json"), JSON.stringify(resultats, null, 2));
await navigateur.close();
serveur.close();
