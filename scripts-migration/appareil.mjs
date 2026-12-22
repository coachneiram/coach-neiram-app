/**
 * L'appareil emule par les scripts de fumee.
 *
 * ─────────────────────────────────────────────────────────────────────
 * POURQUOI CE FICHIER
 * ─────────────────────────────────────────────────────────────────────
 *
 * Le seul bug signale par une vraie cliente pendant cette migration etait
 * SPECIFIQUE A ANDROID : le selecteur de fichiers n'exposait pas l'appareil
 * photo depuis une application installee sur l'ecran d'accueil. Sur iPhone,
 * tout allait bien — et c'est precisement pour ca que personne ne l'a vu
 * avant qu'une cliente ne le signale.
 *
 * Sept scripts sur seize emulaient un iPhone 13, un seul un Pixel 7. La
 * moitie Android de la clientele reposait donc sur un seul script.
 *
 * L'appareil se choisit desormais par la variable APPAREIL, sans rien
 * changer par defaut : chaque script garde le sien. La chaine
 * d'integration lance les deux passes en parallele, donc sans allonger
 * l'attente.
 */

// « playwright-core » plutot que « playwright » : ce module ne lit que la
// TABLE des appareils, de simples donnees. Le paquet complet telecharge des
// navigateurs a l'installation, ce dont la chaine de tests unitaires n'a
// aucun besoin — et playwright-core est de toute facon installe avec
// playwright, donc les scripts de fumee ne changent pas.
import { devices } from "playwright-core";

/**
 * Rend le descripteur d'appareil a emuler.
 *
 * `defaut` est celui du script quand APPAREIL n'est pas fournie — ce qui
 * garde le comportement d'origine pour qui lance un script a la main.
 */
export function appareil(defaut = "iPhone 13") {
  const nom = process.env.APPAREIL || defaut;
  const descripteur = devices[nom];
  // Un nom inconnu rendrait `undefined`, et Playwright ouvrirait un
  // navigateur de bureau sans rien signaler : la passe mobile ne testerait
  // plus rien, en restant verte.
  if (!descripteur) {
    throw new Error(
      `Appareil inconnu : « ${nom} ». Exemples valides : "iPhone 13", "Pixel 7", "Galaxy S9+".`
    );
  }
  return descripteur;
}

/** Nom de l'appareil reellement emule, pour l'afficher dans les sorties. */
export const nomAppareil = (defaut = "iPhone 13") => process.env.APPAREIL || defaut;

/**
 * Aides deja vues (24 octobre 2026) : tutos des onglets et accord pour
 * l'IA. A passer a `contexte.addInitScript` dans les scripts qui testent
 * autre chose : sans elles, le tuto de Séances ou la fenetre d'accord
 * s'ouvrent par-dessus l'ecran teste. fumee-reprises-neiram.mjs, lui, teste
 * ces aides et ne l'utilise pas.
 */
export function sansAides() {
  try {
    if (localStorage.getItem("neiram_tutos_vus") === null) {
      localStorage.setItem(
        "neiram_tutos_vus",
        JSON.stringify(["journal", "repas", "nutrition", "sommeil", "mensurations", "entrainements", "tendances"])
      );
    }
    if (localStorage.getItem("cn_consentement_ia") === null) {
      localStorage.setItem("cn_consentement_ia", JSON.stringify({ accepte: true, version: 2, le: "2026-10-24T00:00:00.000Z" }));
    }
  } catch (e) {
    // Page sans stockage : rien a preparer.
  }
}

/**
 * Ouvre un ecran depuis la barre du bas (refonte du 22 decembre 2026 : quatre
 * groupes). `nom` est le libelle court de l'ecran : Séances, Repas,
 * Nutrition, Sommeil, Mesures, Journal, Tendances. `tuile` ouvre ensuite une
 * de ses sous-pages.
 */
export async function ouvrirEcran(page, nom, tuile) {
  // Une sous-page couvre la barre du bas : on en revient d'abord.
  while (await page.locator("[data-sous-page]").count()) await fermerPage(page);
  await allerEcran(page, nom);
  if (tuile) await ouvrirTuile(page, tuile);
}

async function allerEcran(page, nom) {
  const groupe = { Nutrition: "Repas", Tendances: "Suivi", Mesures: "Suivi", Sommeil: "Suivi" }[nom];
  const barre = page.locator(".bottom-nav");
  // Grand ecran : tous les ecrans sont dans le menu lateral.
  if (!(await barre.isVisible().catch(() => false)) && (await page.locator(".sidebar").isVisible().catch(() => false))) {
    const long = { "Séances": "Entraînements", Mesures: "Mensurations" }[nom] || nom;
    return page.locator(".sidebar").getByRole("button", { name: long, exact: true }).click();
  }
  const direct = barre.getByRole("button", { name: nom, exact: true });
  // Carte DÉCLIC : « Nutrition » est directement dans la barre.
  if (!groupe || (await direct.count())) return direct.click();
  await barre.getByRole("button", { name: groupe, exact: true }).click();
  await page.locator("[data-rubriques]").getByRole("button", { name: nom, exact: true }).click();
}

/**
 * Ouvre les Réglages : depuis la page Menu de l'en-tete, ou par l'engrenage
 * direct des profils qui le gardent (Feu Vert, DÉCLIC) et du grand ecran.
 * Les sections sont repliees : `sections` en deplie certaines, « toutes »
 * (par defaut) les deplie toutes, [] n'en deplie aucune.
 */
export async function ouvrirReglages(page, sections = "toutes") {
  const menu = page.locator("[data-bouton-menu]");
  if (await menu.isVisible().catch(() => false)) {
    await menu.click();
    await page.locator('[data-menu="reglages"]').click();
  } else {
    await page.locator('button[aria-label="Réglages"]:visible, .sidebar button:visible:has-text("Mon profil")').first().click();
  }
  await page.waitForTimeout(400);
  const ids = sections === "toutes" ? await page.locator(".modal-panel [data-repli]").evaluateAll((l) => l.map((x) => x.dataset.repli)) : sections;
  // Seulement ceux de la fenetre : l'ecran d'en dessous a aussi ses replis.
  for (const id of ids) await ouvrirRepli(page.locator(".modal-panel").last(), id);
}

/** Deplie une section repliee (sans effet si elle l'est deja). */
export async function ouvrirRepli(page, id) {
  const tete = page.locator(`[data-repli="${id}"] [aria-expanded]`).first();
  if ((await tete.getAttribute("aria-expanded")) === "false") await tete.click();
}

/** Ouvre la sous-page d'une tuile, ou en revient. */
export const ouvrirTuile = async (page, id) => {
  while (await page.locator("[data-sous-page]").count()) await fermerPage(page);
  await page.locator(`[data-tuile="${id}"]`).click();
  await page.waitForTimeout(350);
};
export const fermerPage = async (page) => {
  await page.locator("[data-sous-page-retour]").last().click();
  await page.waitForTimeout(350);
};

/** Tendances : carte « Mon bilan de la semaine », directement sur l'ecran. */
export const ouvrirEnvoiCoach = async (page) => {
  while (await page.locator("[data-sous-page]").count()) await fermerPage(page);
  await page.locator("[data-carte-bilan]").scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
};
