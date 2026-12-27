/**
 * Photos du corps et bilan IA (27 decembre 2026).
 *
 * Le bilan de la semaine envoyait a Google les photos du corps (face,
 * profil, dos) alors que l'ecran d'accord ne parlait que d'un « résumé
 * chiffré » et que deux tutos affirmaient qu'elles ne quittent pas le
 * telephone. Elles ne partent plus que si leur case a ete cochee.
 *
 * Ces tests lisent la requete qui partirait vraiment : fetch est remplace,
 * aucun service n'est appele.
 */

import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLE,
  TEXTES_ACCORD,
  accordDonne,
  definirPhotosCorps,
  enregistrerAccord,
  photosCorpsPermises,
  repondreAccord,
  surDemandeAccord,
  verifierAccord
} from "../app/src/lib/consentement.js";
import { definirConsentementIa } from "../app/src/lib/ia.js";
import { genererBilanHebdo } from "../app/src/lib/bilan-ia.js";
import { TUTOS_VIE } from "../app/src/lib/tutos-contenu-vie.js";

const source = (c) => readFileSync(new URL("../app/src/" + c, import.meta.url), "utf8");
const PHOTO = "data:image/jpeg;base64,PHOTO";
const DEUX_SEMAINES = { thisPhotos: { face: PHOTO }, lastPhotos: { face: PHOTO, dos: PHOTO } };

const fetchOrigine = globalThis.fetch;
let corps = [];
beforeEach(() => {
  const m = new Map();
  globalThis.localStorage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  };
  corps = [];
  globalThis.fetch = async (_url, options) => {
    corps.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "RÉSUMÉ:\nok" }] } }] }));
  };
  definirConsentementIa(verifierAccord);
});
afterEach(() => {
  globalThis.fetch = fetchOrigine;
  definirConsentementIa(null);
});

const generer = (photos) =>
  genererBilanHebdo({
    weekStats: { start: "2026-12-21", end: "2026-12-27", workoutsCount: 3, loggedDaysCount: 5 },
    lastWeekStats: null,
    profile: { goal: "perte", allergies: [], allergiesDeclarees: true },
    lastActionsText: null,
    ...photos
  });
const parties = () => corps[0].messages.flatMap((m) => m.parts);
const nbImages = () => parties().filter((p) => p.inlineData).length;
const parleDePhotos = () => /photos de progression/.test(parties().map((p) => p.text || "").join(""));

describe("photos du corps dans la requête du bilan", () => {
  test("accord sans la case : le bilan part, aucune photo ni consigne de comparaison", async () => {
    enregistrerAccord(true);
    await generer(DEUX_SEMAINES);
    assert.equal(corps.length, 1);
    assert.equal(nbImages(), 0);
    assert.equal(parleDePhotos(), false);
  });

  test("case cochée : les photos des deux semaines partent, avec la consigne", async () => {
    enregistrerAccord(true, undefined, undefined, true);
    await generer(DEUX_SEMAINES);
    assert.equal(nbImages(), 3);
    assert.equal(parleDePhotos(), true);
  });

  test("case cochée, photos d'une seule semaine : rien à comparer, rien ne part", async () => {
    enregistrerAccord(true, undefined, undefined, true);
    await generer({ thisPhotos: { face: PHOTO }, lastPhotos: null });
    await generer({ thisPhotos: {}, lastPhotos: { face: PHOTO } });
    assert.ok(!JSON.stringify(corps).includes("inlineData"));
  });

  test("ancien accord (version 2) : redemandé, et la réponse vaut pour ce bilan même", async () => {
    localStorage.setItem(CLE, JSON.stringify({ accepte: true, version: 2, le: "2026-11-20" }));
    for (const [coche, images] of [[false, 0], [true, 3]]) {
      corps = [];
      let demandes = 0;
      const stop = surDemandeAccord(() => {
        demandes++;
        assert.equal(corps.length, 0, "rien ne part avant la réponse");
        queueMicrotask(() => repondreAccord(true, coche));
      });
      await generer(DEUX_SEMAINES);
      stop();
      assert.equal(demandes, 1);
      assert.equal(nbImages(), images);
      enregistrerAccord(false);
    }
  });
});

describe("le choix se change dans les Réglages", () => {
  test("cocher puis décocher garde l'accord et sa date", () => {
    enregistrerAccord(true, localStorage, new Date("2026-12-27T10:00:00Z"));
    assert.equal(photosCorpsPermises(), false);
    assert.deepEqual(definirPhotosCorps(true), { le: "2026-12-27T10:00:00.000Z", photosCorps: true });
    assert.deepEqual(definirPhotosCorps(false), { le: "2026-12-27T10:00:00.000Z", photosCorps: false });
  });

  test("sans accord, la case n'en crée pas un", () => {
    assert.equal(definirPhotosCorps(true), null);
    assert.equal(accordDonne(), null);
  });

  test("la case est dans l'écran d'accord et dans les Réglages", () => {
    assert.match(source("ui/EcranConsentementIa.jsx"), /<CasePhotosCorps coche=\{photosCorps\}/);
    assert.match(source("ecrans/Reglages.jsx"), /<CasePhotosCorps coche=\{accord\.photosCorps\}/);
  });
});

describe("les textes disent la vérité", () => {
  test("l'écran nomme les photos du corps, les douleurs, les notes et les mensurations", () => {
    assert.match(TEXTES_ACCORD.envoye.join(" "), /mensurations.*douleurs.*notes/);
    assert.match(TEXTES_ACCORD.photosCorpsAide, /photos de ton corps.*Google/);
  });

  test("aucun tuto n'affirme plus que les photos ne quittent jamais le téléphone", () => {
    assert.ok(TUTOS_VIE.length > 0);
    assert.doesNotMatch(JSON.stringify(TUTOS_VIE), /ne quittent jamais/);
    assert.match(source("lib/tutos-contenu.js"), /Tes photos restent sur ton téléphone\. Deux exceptions/);
  });
});
