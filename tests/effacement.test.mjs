/** « Effacer toutes mes données » et stockage durable. */
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { effacerServeur, effacerToutesDonnees } from "../app/src/lib/effacement.js";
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
  let appels;
  const env = ({ panne = false } = {}) => ({
    localStorage: globalThis.localStorage,
    navigator: {
      serviceWorker: {
        getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ endpoint: "e", unsubscribe: async () => true }) } })
      }
    },
    fetch: async (url) => {
      if (panne) throw new Error("hors ligne");
      appels.push(new URL(url, "https://x").pathname.replace(/^.*?(\/(push|communaute|defis)\/)/, "$1"));
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
  });
  beforeEach(() => {
    appels = [];
    globalThis.localStorage = stockage({
      cn_push_actif: "1",
      cn_communaute: JSON.stringify({ pseudo: "Test" }),
      cn_defis_amis: JSON.stringify([{ code: "ABC", pseudo: "Test" }]),
      acces_neiram: JSON.stringify({ jeton: "j" })
    });
  });

  test("rappels, communauté et défis sont supprimés", async () => {
    assert.deepEqual(await effacerServeur(env()), []);
    assert.deepEqual(appels.sort(), ["/communaute/supprimer", "/defis/quitter", "/push/desabonner"]);
  });
  test("hors ligne : chaque échec est nommé, et un nouvel essai recommence tout", async () => {
    const tous = ["tes rappels", "ton profil de la communauté", "tes défis entre amis"];
    assert.deepEqual(await effacerServeur(env({ panne: true })), tous);
    assert.deepEqual(await effacerServeur(env({ panne: true })), tous);
    assert.deepEqual(await effacerServeur(env()), []);
  });
  test("rien sur le serveur : aucun appel", async () => {
    globalThis.localStorage = stockage({ coach_profile: "{}" });
    assert.deepEqual(await effacerServeur(env()), []);
    assert.deepEqual(appels, []);
  });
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
