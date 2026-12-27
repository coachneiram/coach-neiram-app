/** « Effacer toutes mes données » et stockage durable. */
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEXTES_EFFACEMENT, effacerServeur, effacerToutesDonnees } from "../app/src/lib/effacement.js";
import { demanderStockageDurable } from "../app/src/lib/stockage-durable.js";

function stockage(entrees) {
  const m = new Map(Object.entries(entrees));
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    cles: () => [...m.keys()].sort()
  };
}

test("efface le suivi, garde les accès et les clés des autres sites de la même adresse", () => {
  const s = stockage({
    coach_profile: "{}",
    "coach_photos_2026-12-21": "{}",
    cn_consentement_ia: "{}",
    cn_coach_outbox: "[]",
    brouillon_seance_neiram: "{}",
    neiram_derniere_sauvegarde: "2026-12-01",
    neiram_tutos_vus: "[]",
    acces_neiram: "{}",
    acces_declic: "{}",
    acces_plateforme: "x",
    autre_site: "x"
  });
  assert.equal(effacerToutesDonnees(s), 7);
  assert.deepEqual(s.cles(), ["acces_declic", "acces_neiram", "acces_plateforme", "autre_site"]);
});

describe("ce que le serveur garde", () => {
  const RAPPELS = "tes rappels";
  const PROFIL = "ton profil de la communauté";
  const DEFIS = "tes défis entre amis";
  let appels;
  let resilies;
  /** `reponse(route)` : { status, error } d'un refus, "panne", "muet", ou rien si tout va bien. */
  const env = (reponse = () => null) => ({
    localStorage: globalThis.localStorage,
    navigator: {
      serviceWorker: {
        getRegistration: async () => ({
          pushManager: { getSubscription: async () => ({ endpoint: "e", unsubscribe: async () => (resilies++, true) }) }
        })
      }
    },
    fetch: async (url) => {
      const route = new URL(url, "https://x").pathname.replace(/^.*?(\/(push|communaute|defis)\/)/, "$1");
      const r = reponse(route);
      if (r === "panne") throw new Error("hors ligne");
      if (r === "muet") return new Promise(() => {});
      appels.push(route);
      return { ok: !r, status: r ? r.status : 200, json: async () => (r ? { ok: false, error: r.error } : { ok: true }) };
    }
  });
  const ACCES = JSON.stringify({ jeton: "jeton-de-plus-de-vingt-caracteres" });
  beforeEach(() => {
    appels = [];
    resilies = 0;
    globalThis.localStorage = stockage({
      cn_push_actif: "1",
      cn_communaute: JSON.stringify({ pseudo: "Test" }),
      cn_defis_amis: JSON.stringify([{ code: "ABC", pseudo: "Test" }]),
      acces_neiram: ACCES
    });
  });
  const rien = { aReessayer: [], parLeCoach: [] };

  test("rappels, communauté et défis sont supprimés", async () => {
    assert.deepEqual(await effacerServeur(env()), rien);
    assert.deepEqual(appels.sort(), ["/communaute/supprimer", "/defis/quitter", "/push/desabonner"]);
    assert.equal(resilies, 1);
  });
  test("hors ligne : chaque échec est nommé, et un nouvel essai recommence tout", async () => {
    const tous = { aReessayer: [RAPPELS, PROFIL, DEFIS], parLeCoach: [] };
    assert.deepEqual(await effacerServeur(env(() => "panne")), tous);
    assert.deepEqual(await effacerServeur(env(() => "panne")), tous);
    assert.deepEqual(await effacerServeur(env()), rien);
  });
  test("rappels refusés par le serveur : nommés, et l'abonnement reste pour réessayer", async () => {
    const refus = env((r) => (r === "/push/desabonner" ? { status: 500 } : null));
    assert.deepEqual((await effacerServeur(refus)).aReessayer, [RAPPELS]);
    assert.equal(resilies, 0);
    assert.equal(globalThis.localStorage.getItem("cn_push_actif"), "1");
  });
  test("serveur muet : l'effacement n'attend pas sans fin", async () => {
    assert.deepEqual((await effacerServeur(env(() => "muet"), { delaiMs: 20 })).aReessayer, [RAPPELS, PROFIL, DEFIS]);
    assert.equal(globalThis.localStorage.getItem("cn_push_actif"), "1");
  });
  test("nouveau téléphone : le profil de la communauté est supprimé sans trace locale", async () => {
    globalThis.localStorage = stockage({ acces_neiram: ACCES });
    assert.deepEqual(await effacerServeur(env()), rien);
    assert.deepEqual(appels, ["/communaute/supprimer"]);
  });
  test("Feu Vert et DÉCLIC : le refus de la communauté n'est pas un échec", async () => {
    globalThis.localStorage = stockage({ acces_neiram: ACCES });
    assert.deepEqual(await effacerServeur(env(() => ({ status: 403, error: "reserve-coaching-individuel" }))), rien);
  });
  for (const error of ["jeton-invalide", "suivi-termine", "formule-plateforme"]) {
    test(`${error} : le coach est nommé, jamais « réessaie »`, async () => {
      const refus = (r) => (r === "/push/desabonner" ? null : { status: 403, error });
      const r = await effacerServeur(env(refus));
      assert.deepEqual(r, { aReessayer: [], parLeCoach: [PROFIL, DEFIS] });
      assert.doesNotMatch(TEXTES_EFFACEMENT.serveurEnEchec(r.aReessayer, r.parLeCoach), /réessaie/);
    });
  }
  test("rien sur le serveur : aucun appel", async () => {
    globalThis.localStorage = stockage({ coach_profile: "{}" });
    assert.deepEqual(await effacerServeur(env()), rien);
    assert.deepEqual(appels, []);
  });
});

test("le bouton est dans les réglages complets et DÉCLIC, pas en Feu Vert, et le serveur passe avant le téléphone", () => {
  const lire = (f) => readFileSync(new URL("../app/src/" + f, import.meta.url), "utf8");
  for (const f of ["ecrans/Reglages.jsx", "ecrans/Declic.jsx"]) assert.match(lire(f), /<EffacerDonnees \/>/);
  assert.doesNotMatch(lire("ecrans/ReglagesFeuVert.jsx"), /EffacerDonnees/);
  const bouton = lire("ui/EffacerDonnees.jsx");
  assert.ok(bouton.indexOf("await effacerServeur()") > 0 && bouton.indexOf("await effacerServeur()") < bouton.indexOf("effacerToutesDonnees();"));
});

test("stockage durable : demandé une fois, jamais d'erreur s'il est absent ou refusé", async () => {
  let demandes = 0;
  const env = (deja, reponse) => ({ navigator: { storage: { persisted: async () => deja, persist: async () => (demandes++, reponse()) } } });
  assert.equal(await demanderStockageDurable(env(true, () => true)), true);
  assert.equal(demandes, 0);
  assert.equal(await demanderStockageDurable(env(false, () => true)), true);
  assert.equal(await demanderStockageDurable(env(false, () => { throw new Error("non"); })), false);
  assert.equal(await demanderStockageDurable({ navigator: {} }), false);
});
