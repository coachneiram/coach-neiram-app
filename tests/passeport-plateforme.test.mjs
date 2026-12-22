/**
 * Passeport 4 Gestes lu sur la plateforme (12 décembre 2026) : lecture du
 * résumé, déclaration d'une séance en autonomie, nettoyage de la réponse,
 * aucune copie locale. Aucun vrai appel réseau.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { creerLocalStorage } from "./outils-neiram.mjs";

globalThis.localStorage = creerLocalStorage();
const P = await import("../app/src/lib/passeport-plateforme.js");
const { URL_PLATEFORME } = await import("../app/src/lib/plateforme.js");
const lire = (chemin) => readFileSync(new URL("../" + chemin, import.meta.url), "utf8");

function reseau(reponses) {
  const appels = [];
  const fetchImpl = async (url, init) => {
    appels.push({ url, init });
    const r = reponses.shift();
    if (r instanceof Error) throw r;
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.json || {} };
  };
  return { appels, fetchImpl };
}

const RESUME = {
  palier: { n: 2, nom: "Fondations", total: 5 },
  prochain_retest: { du: "2027-03-13", libelle: "Re-test trimestriel" },
  tests: 2,
  autonome: { debut: "2026-12-01", semaine: 3, seances: 3, objectif: 12, autonomie_total: 4, autonomie_semaine: 1, autonomie_aujourdhui: false, permis: false, modules: { valides: 1, total: 3 } }
};

test("lecture : GET avec le code dans l'en-tête, jamais dans l'adresse", async () => {
  const { appels, fetchImpl } = reseau([{ status: 200, json: RESUME }]);
  const r = await P.lirePasseport({ code: "neiram-ab12cd", fetchImpl });
  assert.equal(r.ok, true);
  assert.equal(appels[0].url, URL_PLATEFORME + "/api/app/passeport");
  assert.equal(appels[0].init.method, "GET");
  assert.equal(appels[0].init.headers["X-Neiram-Code"], "NEIRAM-AB12CD");
  assert.equal(appels[0].init.body, undefined);
  assert.ok(!appels[0].url.includes("NEIRAM"));
  assert.equal(r.passeport.palier.n, 2);
  assert.equal(r.passeport.prochainRetest.du, "2027-03-13");
  assert.equal(r.passeport.autonome.modules.total, 3);
});

test("déclaration : POST de la date du jour, réponse « déjà notée » comprise", async () => {
  const { appels, fetchImpl } = reseau([{ status: 200, json: { ok: true, deja: true } }]);
  const r = await P.declarerAutonomie({ code: "NEIRAM-AB12CD", jour: "2026-12-12", fetchImpl });
  assert.deepEqual(r, { ok: true, deja: true });
  assert.equal(appels[0].url, URL_PLATEFORME + "/api/app/autonomie");
  assert.equal(appels[0].init.method, "POST");
  assert.deepEqual(JSON.parse(appels[0].init.body), { jour: "2026-12-12" });
});

test("erreurs : sans code, code refusé, limite, refus motivé, réseau", async () => {
  assert.equal((await P.lirePasseport({ code: "pas un code", fetchImpl: () => assert.fail("aucun appel sans code") })).erreur, "sans-code");
  assert.equal((await P.lirePasseport({ code: "NEIRAM-AB12CD", ...reseau([{ status: 401 }]) })).message, P.TEXTES_PASSEPORT.codeIncorrect);
  assert.equal((await P.lirePasseport({ code: "NEIRAM-AB12CD", ...reseau([{ status: 429 }]) })).erreur, "limite");
  const refus = await P.declarerAutonomie({ code: "NEIRAM-AB12CD", jour: "2026-12-12", ...reseau([{ status: 409, json: { error: "Pas de programme AUTONOME 90 en cours" } }]) });
  assert.equal(refus.message, "Pas de programme AUTONOME 90 en cours");
  assert.equal((await P.lirePasseport({ code: "NEIRAM-AB12CD", ...reseau([new Error("hors ligne")]) })).erreur, "reseau");
  assert.equal((await P.lirePasseport({ code: "NEIRAM-AB12CD", ...reseau([{ status: 500 }]) })).erreur, "reseau");
});

test("nettoyage : champs inattendus ignorés, valeurs douteuses neutralisées", () => {
  const p = P.nettoyerPasseport({ palier: { n: 99, nom: "<b>x</b>".repeat(30) }, prochain_retest: { du: "demain" }, autonome: { semaine: "abc", modules: null }, video: "https://x" });
  assert.equal(p.palier.n, 0);
  assert.ok(p.palier.nom.length <= 40);
  assert.equal(p.prochainRetest, null);
  assert.equal(p.autonome.semaine, 1);
  assert.deepEqual(p.autonome.modules, { valides: 0, total: 0 });
  assert.ok(!("video" in p));
  assert.equal(P.nettoyerPasseport(null).autonome, null);
  assert.equal(P.dateLisible("2027-03-13"), "13 mars 2027");
});

test("aucune copie locale : rien n'est écrit dans le stockage", async () => {
  globalThis.localStorage = creerLocalStorage();
  await P.lirePasseport({ code: "NEIRAM-AB12CD", ...reseau([{ status: 200, json: RESUME }]) });
  await P.declarerAutonomie({ code: "NEIRAM-AB12CD", jour: "2026-12-12", ...reseau([{ status: 200, json: { ok: true } }]) });
  assert.equal(globalThis.localStorage.length, 0);
  assert.ok(!/enregistrer\(|localStorage\.setItem/.test(lire("app/src/lib/passeport-plateforme.js")));
});

test("écran Entraînements : la carte est montée dans les deux modes, et n'affiche rien sans code", () => {
  const ecran = lire("app/src/ecrans/Entrainements.jsx");
  assert.match(ecran, /import \{ CartePasseport \} from "\.\.\/ui\/CartePasseport\.jsx";/);
  assert.equal((ecran.match(/lireCodePlateforme\(\) && <CartePasseport \/>/g) || []).length, 1, "une seule liste de tuiles, partagée par les deux modes");
  assert.equal((ecran.match(/tuiles=\{tuiles\}/g) || []).length, 2);
  const carte = lire("app/src/ui/CartePasseport.jsx");
  assert.match(carte, /if \(!code\) return null;/);
  assert.match(carte, /rel=\{REL_LIEN_EXTERNE\}/);
  assert.equal(P.REL_LIEN_EXTERNE, "noopener noreferrer");
  assert.ok(!/dangerouslySetInnerHTML/.test(carte));
  assert.equal(P.LIEN_PASSEPORT, URL_PLATEFORME + "/#passeport");
});

test("pop-up de fin d'engagement : options bornées (liens Stripe seulement), choix envoyés, monté sur le Journal seulement", async () => {
  const r = P.nettoyerRenouvellement({ afficher: true, titre: "Ton engagement se termine le 30/04. Tu veux continuer ?", message_arret: "Si tu arrêtes…", option_legere: "Option…",
    options: [{ formule: "acces-plateforme", nom: "Accès plateforme", prix: "29,99 €/mois", lien: "https://buy.stripe.com/9B6cN66t2aBy30keRL3gk0d" }, { formule: "hebdo3", nom: "Suivi hebdo 3 mois", prix: "280 €/mois", lien: "javascript:alert(1)" }] });
  assert.equal(r.options[0].lien, "https://buy.stripe.com/9B6cN66t2aBy30keRL3gk0d");
  assert.equal(r.options[1].lien, null, "aucun lien hors Stripe");
  assert.equal(P.nettoyerRenouvellement({ afficher: false }), null);
  const { appels, fetchImpl } = reseau([{ status: 200, json: { ok: true } }]);
  assert.deepEqual(await P.choisirFin({ code: "NEIRAM-AB12CD", choix: "arreter", confirme: true, fetchImpl }), { ok: true });
  assert.equal(appels[0].url, URL_PLATEFORME + "/api/app/fin-choix");
  assert.deepEqual(JSON.parse(appels[0].init.body), { choix: "arreter", confirme: true });
  const app = lire("app/src/App.jsx");
  assert.match(app, /<PopupEngagement actif=\{ongletActif === "journal"\} \/>/);
  assert.ok(!/dangerouslySetInnerHTML/.test(lire("app/src/ui/PopupEngagement.jsx")));
});
