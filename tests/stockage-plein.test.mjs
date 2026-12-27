/**
 * Ecritures qui echouent, et sauvegarde complete.
 *
 * DEUX SIGNALEMENTS CLIENTS A L'ORIGINE DE CE FICHIER.
 *
 * « On ne peut meme plus enregistrer de repas. Ca ne fonctionne plus. »
 * Le stockage du navigateur est la SEULE copie des donnees : il n'existe
 * aucune sauvegarde serveur. Une ecriture qui echoue en silence est donc
 * la pire panne possible — le client continue de saisir pendant des jours,
 * tout semble normal, et rien n'est conserve.
 *
 * « J'avais mis du temps a tout faire avec tous mes codes-barres a
 * photographier et a exporter. » L'export ne prenait que les cles
 * « coach_ », alors que l'ecran annonce « le fichier contient tout ton
 * suivi ». Ses repas types et ses favoris, ranges sous « cn_ », n'y
 * etaient pas.
 */

import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as stockage from "../app/src/lib/stockage.js";
import { messageErreurRestauration, restaurerDepuisFichier, restaurerSansPhotos } from "../app/src/lib/sauvegarde-fichier.js";
import { CLE, VERSION, accordDonne, enregistrerAccord } from "../app/src/lib/consentement.js";

/** localStorage simule, avec un plafond de taille reglable. */
function installerStockage({ plafondOctets = Infinity } = {}) {
  const donnees = new Map();
  const taille = () => [...donnees].reduce((a, [k, v]) => a + k.length + v.length, 0);

  globalThis.localStorage = {
    getItem: (k) => (donnees.has(k) ? donnees.get(k) : null),
    setItem: (k, v) => {
      const futur = taille() - (donnees.get(k) || "").length + String(v).length;
      if (futur > plafondOctets) {
        const e = new Error("quota");
        e.name = "QuotaExceededError";
        throw e;
      }
      donnees.set(k, String(v));
    },
    removeItem: (k) => donnees.delete(k),
    key: (i) => [...donnees.keys()][i],
    get length() {
      return donnees.size;
    }
  };
  // Object.keys(localStorage) doit rendre les cles, comme dans un navigateur.
  globalThis.localStorage = new Proxy(globalThis.localStorage, {
    ownKeys: () => [...donnees.keys()],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true })
  });
  return donnees;
}

describe("une ecriture qui echoue est signalee", () => {
  beforeEach(() => installerStockage());

  test("un echec previent les abonnes", () => {
    const vus = [];
    const desabonner = stockage.surEchecEcriture((info) => vus.push(info));

    installerStockage({ plafondOctets: 10 });
    stockage.enregistrer("coach_profile", { nom: "une valeur bien trop longue pour le plafond" });

    assert.equal(vus.length, 1, "aucun abonne prevenu");
    assert.equal(vus[0].quota, true, "le depassement de quota doit etre reconnu");
    assert.equal(vus[0].cle, "coach_profile");
    desabonner();
  });

  test("une ecriture qui reussit ne previent personne", () => {
    const vus = [];
    const desabonner = stockage.surEchecEcriture((info) => vus.push(info));
    stockage.enregistrer("coach_profile", { nom: "Sabine" });
    assert.deepEqual(vus, []);
    desabonner();
  });

  test("un abonne fautif n'empeche pas les autres d'etre prevenus", () => {
    const vus = [];
    const d1 = stockage.surEchecEcriture(() => {
      throw new Error("abonne casse");
    });
    const d2 = stockage.surEchecEcriture(() => vus.push(1));

    installerStockage({ plafondOctets: 5 });
    stockage.enregistrer("coach_profile", { x: "trop long" });

    assert.equal(vus.length, 1, "le second abonne n'a pas ete prevenu");
    d1();
    d2();
  });

  test("le desabonnement fonctionne", () => {
    const vus = [];
    stockage.surEchecEcriture((i) => vus.push(i))();
    installerStockage({ plafondOctets: 5 });
    stockage.enregistrer("coach_profile", { x: "trop long" });
    assert.deepEqual(vus, []);
  });
});

describe("la sauvegarde contient tout ce que le client a saisi", () => {
  beforeEach(() => {
    installerStockage();
    localStorage.setItem("coach_log_entries", '[{"a":1}]');
    localStorage.setItem("coach_photos_2026-W01", '"data:image/jpeg;base64,AAAA"');
    localStorage.setItem("cn_meal_presets", '[{"nom":"Petit-dej"}]');
    localStorage.setItem("cn_food_favorites", '[{"code":"123"}]');
    localStorage.setItem("cn_custom_exercises", '[{"name":"Rowing"}]');
    localStorage.setItem("cn_weekly_plan", '{"mon":"r1"}');
    localStorage.setItem("autre_appli", '"a ne pas toucher"');
  });

  test("les repas types et les favoris code-barres y sont", () => {
    // C'est precisement ce qui manquait : la cliente avait scanne ses
    // codes-barres et exporte, en croyant son travail a l'abri.
    const data = stockage.construireSauvegarde().data;
    for (const cle of ["cn_meal_presets", "cn_food_favorites", "cn_custom_exercises", "cn_weekly_plan"]) {
      assert.ok(data[cle], "absent de la sauvegarde : " + cle);
    }
  });

  test("les donnees historiques y sont toujours", () => {
    const data = stockage.construireSauvegarde().data;
    assert.ok(data.coach_log_entries);
    assert.ok(data["coach_photos_2026-W01"]);
  });

  test("les cles d'autres applications ne sont pas emportees", () => {
    assert.equal(stockage.construireSauvegarde().data.autre_appli, undefined);
  });

  test("la restauration remet les deux prefixes", () => {
    const sauvegarde = stockage.construireSauvegarde();
    installerStockage();
    const ecrites = stockage.restaurerSauvegarde(sauvegarde);
    assert.ok(ecrites >= 6, "seulement " + ecrites + " cles restaurees");
    assert.equal(localStorage.getItem("cn_meal_presets"), '[{"nom":"Petit-dej"}]');
  });

  test("la restauration refuse toujours les cles etrangeres", () => {
    // Elargir aux deux prefixes ne doit pas rouvrir la faille : un fichier
    // trafique ne doit pas pouvoir ecrire n'importe quelle cle.
    const ecrites = stockage.restaurerSauvegarde({
      app: "coach-neiram",
      data: { cn_meal_presets: "[]", token_bancaire: '"vole"', __proto__x: '"x"' }
    });
    assert.equal(ecrites, 1);
    assert.equal(localStorage.getItem("token_bancaire"), null);
  });
});

describe("occupation du stockage", () => {
  beforeEach(() => {
    installerStockage();
    localStorage.setItem("coach_photos_2026-W01", "x".repeat(5000));
    localStorage.setItem("coach_photos_2026-W02", "x".repeat(3000));
    localStorage.setItem("coach_log_entries", "y".repeat(100));
  });

  test("les plus lourdes cles viennent en premier", () => {
    const { entrees, total } = stockage.occupationStockage();
    assert.equal(entrees[0].cle, "coach_photos_2026-W01");
    assert.ok(total > 16000, "total : " + total);
  });

  test("les photos sont reconnues comme telles", () => {
    assert.equal(stockage.estCleDePhoto("coach_photos_2026-W01"), true);
    assert.equal(stockage.estCleDePhoto("coach_log_entries"), false);
    assert.equal(stockage.estCleDePhoto("cn_meal_presets"), false);
  });

  test("supprimer les photos libere de la place sans toucher au suivi", () => {
    const liberes = stockage.supprimerPhotos();
    assert.ok(liberes > 15000, "octets liberes : " + liberes);
    assert.equal(localStorage.getItem("coach_photos_2026-W01"), null);
    // Le journal, lui, ne doit surtout pas partir.
    assert.ok(localStorage.getItem("coach_log_entries"));
  });
});

/*
 * Restauration quand la place manque (27 decembre 2026) : les cles qui ne
 * s'ecrivaient pas etaient seulement decomptees, et le client lisait
 * « Sauvegarde restaurée » alors que ses seances manquaient.
 */
describe("une restauration qui ne tient pas est annulée en entier", () => {
  const FICHIER = {
    app: "coach-neiram",
    data: { coach_profile: '{"name":"Fichier"}', "coach_photos_2026-12-21": "x".repeat(100), coach_sessions: "[1,2,3]" }
  };
  const etat = (d) => Object.fromEntries([...d].sort());

  test("les données d'avant sont remises telles quelles, et l'échec remonte", () => {
    const d = installerStockage({ plafondOctets: 150 });
    localStorage.setItem("coach_sessions", '["seance d\'avant"]');
    localStorage.setItem("coach_profile", '{"name":"Avant"}');
    localStorage.setItem("cn_weekly_plan", '{"mon":"r1"}');
    const avant = etat(d);
    const alertes = [];
    const stop = stockage.surEchecEcriture((i) => alertes.push(i));

    assert.throws(() => stockage.restaurerSauvegarde(FICHIER), { message: "restauration-annulee" });
    stop();
    assert.deepEqual(etat(d), avant, "ni mélange, ni perte, ni clé neuve laissée");
    assert.deepEqual(alertes, [], "tout est revenu : le bandeau « Rien ne s'enregistre » serait faux");
  });

  test("téléphone vierge trop petit : rien n'est laissé à moitié", () => {
    const d = installerStockage({ plafondOctets: 100 });
    assert.throws(() => stockage.restaurerSauvegarde(FICHIER), { message: "restauration-annulee" });
    assert.equal(d.size, 0);
  });

  test("si même le retour en arrière échoue, l'erreur est distincte", () => {
    installerStockage();
    localStorage.setItem("coach_sessions", "[1]");
    const refuse = () => {
      throw new Error("refus");
    };
    globalThis.localStorage = { getItem: () => "[1]", setItem: refuse, removeItem: refuse };
    assert.throws(() => stockage.restaurerSauvegarde(FICHIER), { message: "restauration-incomplete" });
  });

  test("avec la place, tout est écrit et compté", () => {
    const d = installerStockage();
    assert.equal(stockage.restaurerSauvegarde(FICHIER), 3);
    assert.equal(d.get("coach_sessions"), "[1,2,3]");
  });
});

/* Revue QA du 27 decembre 2026. */
describe("restauration : place réelle, photos et accord IA", () => {
  test("ce qui rétrécit s'écrit d'abord : un fichier qui tient n'est pas refusé", () => {
    const d = installerStockage({ plafondOctets: 160 });
    localStorage.setItem("coach_sessions", "s".repeat(10));
    localStorage.setItem("coach_log_entries", "r".repeat(90));
    const data = { coach_sessions: "S".repeat(90), coach_log_entries: "R".repeat(10) };
    assert.equal(stockage.restaurerSauvegarde({ app: "coach-neiram", data }), 2);
    assert.deepEqual(Object.fromEntries(d), data);
  });

  const lecteur = (contenu) =>
    class {
      readAsText() {
        this.result = JSON.stringify(contenu);
        this.onload();
      }
    };
  const AVEC_PHOTOS = {
    app: "coach-neiram",
    data: { "coach_photos_2026-12-14": "x".repeat(80), "coach_photos_2026-12-21": "y".repeat(80), coach_sessions: "[1,2,3]" }
  };

  test("fichier trop gros à cause des photos : proposé sans elles, en disant ce qui manque", async () => {
    const d = installerStockage({ plafondOctets: 100 });
    const erreur = await restaurerDepuisFichier({}, lecteur(AVEC_PHOTOS)).catch((e) => e);
    assert.equal(erreur.photos, 2);
    assert.equal(d.size, 0);
    assert.match(messageErreurRestauration(erreur.code, erreur.photos), /manquera les photos de progression du fichier \(2 semaines\)/);
    assert.equal(await restaurerSansPhotos({}, lecteur(AVEC_PHOTOS)), 1);
    assert.deepEqual(Object.fromEntries(d), { coach_sessions: "[1,2,3]" });
  });

  test("sans photos dans le fichier, ou au second échec, rien n'est proposé pour rien", async () => {
    installerStockage({ plafondOctets: 5 });
    const sans = await restaurerDepuisFichier({}, lecteur({ app: "coach-neiram", data: { coach_sessions: "[1,2,3]" } })).catch((e) => e);
    const second = await restaurerSansPhotos({}, lecteur(AVEC_PHOTOS)).catch((e) => e);
    assert.deepEqual([sans.code, sans.photos, second.code, second.photos], ["restauration-annulee", 0, "restauration-annulee", 0]);
  });

  test("l'accord IA n'est jamais restauré : le téléphone garde le sien", () => {
    const accord = JSON.stringify({ accepte: true, version: VERSION, le: "2026-12-01T00:00:00.000Z", photosCorps: true });
    const fichier = { app: "coach-neiram", data: { [CLE]: accord, coach_sessions: "[]" } };
    installerStockage();
    stockage.restaurerSauvegarde(fichier);
    assert.equal(accordDonne(), null, "accord retiré, ou d'une autre personne : pas rétabli");
    enregistrerAccord(true, localStorage, new Date("2026-12-27T10:00:00Z"));
    stockage.restaurerSauvegarde(fichier);
    assert.deepEqual(accordDonne(), { le: "2026-12-27T10:00:00.000Z", photosCorps: false });
  });

  test("les deux écrans proposent le second essai", () => {
    const accueil = readFileSync(new URL("../app/src/ecrans/Bienvenue.jsx", import.meta.url), "utf8");
    assert.equal(accueil.split("{boutonSansPhotos}").length - 1, accueil.match(/^ *\{erreur\}$/gm).length, "partout où l'erreur de l'accueil s'affiche");
    for (const ecran of ["Reglages", "Bienvenue"]) {
      assert.match(readFileSync(new URL(`../app/src/ecrans/${ecran}.jsx`, import.meta.url), "utf8"), /tropGros && \(\s*<Btn[^>]*onClick=\{\(\) => lancerRestauration\(tropGros, restaurerSansPhotos\)/);
    }
  });
});
