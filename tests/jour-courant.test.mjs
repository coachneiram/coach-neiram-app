/** Le jour affiche suit le jour reel (lib/jour-courant.js, lib/photos-semaine.js). */
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABSENCE_LONGUE_MS, suiviDuJour, surveillerRetour } from "../app/src/lib/jour-courant.js";
import { ajouterPose, clePhotosSemaine, lotDeLaSemaine } from "../app/src/lib/photos-semaine.js";

describe("jour affiché au retour dans l'application", () => {
  const soir = "2026-12-27";
  const matin = "2026-12-28";
  const nuit = { affiche: soir, aujourdhui: matin, absenceMs: ABSENCE_LONGUE_MS };

  test("resté sur aujourd'hui : passe au nouveau jour", () => {
    assert.equal(suiviDuJour(soir).auRetour(nuit), matin);
  });
  test("une ancienne date consultée ne bouge pas", () => {
    assert.equal(suiviDuJour(soir).auRetour({ ...nuit, affiche: "2026-12-20" }), "2026-12-20");
  });
  test("séance remplie le soir : garde son jour même après une nuit, puis suit une fois validée", () => {
    const suivi = suiviDuJour(soir);
    assert.equal(suivi.auRetour({ ...nuit, saisieEnCours: true }), soir);
    assert.equal(suivi.auRetour({ ...nuit, saisieEnCours: true, absenceMs: 0 }), soir);
    assert.equal(suivi.finDeSaisie(nuit), matin);
  });
  test("dîner fini après minuit : la fin de la saisie ne change pas le jour", () => {
    const suivi = suiviDuJour(soir);
    assert.equal(suivi.auRetour({ ...nuit, saisieEnCours: true, absenceMs: 60000 }), soir);
    assert.equal(suivi.finDeSaisie(nuit), soir);
    assert.equal(suivi.auRetour({ ...nuit, absenceMs: 60000 }), matin);
  });
  test("lendemain consulté la veille : le jour suit encore les nuits d'après", () => {
    const suivi = suiviDuJour(soir);
    suivi.choisi(soir);
    assert.equal(suivi.auRetour({ ...nuit, affiche: matin }), matin);
    assert.equal(suivi.auRetour({ affiche: matin, aujourdhui: "2026-12-29" }), "2026-12-29");
  });
  test("la veille choisie exprès le matin reste affichée", () => {
    const suivi = suiviDuJour(soir);
    suivi.auRetour(nuit);
    suivi.choisi(matin);
    assert.equal(suivi.auRetour(nuit), soir);
  });
});

test("les bilans se recalculent quand le jour change", () => {
  const app = readFileSync(new URL("../app/src/App.jsx", import.meta.url), "utf8");
  const calculs = app.match(/const (weekStats|semainePrecedente|monthStats) = useMemo\([\s\S]*?\n  \);/g);
  assert.ok(calculs.length >= 2);
  for (const c of calculs) assert.match(c, /, jourCourant\]\n  \);$/);
});

test("le retour est signalé avec la durée d'absence, et plus rien après l'arrêt", () => {
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const fenetre = new EventTarget();
  let heure = 1000;
  const retours = [];
  const arreter = surveillerRetour((r) => retours.push(r.absenceMs), { doc, fenetre, maintenant: () => heure });
  const passer = (etat) => {
    doc.visibilityState = etat;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  passer("hidden");
  heure += 5000;
  passer("visible");
  fenetre.dispatchEvent(new Event("pageshow"));
  const focus = (absence) => {
    fenetre.dispatchEvent(new Event("blur"));
    heure += absence;
    fenetre.dispatchEvent(new Event("focus"));
  };
  // Une boite de dialogue fermee n'est pas un retour ; une nuit, si.
  focus(60000);
  assert.deepEqual(retours, [5000, 0]);
  focus(ABSENCE_LONGUE_MS);
  assert.deepEqual(retours, [5000, 0, ABSENCE_LONGUE_MS]);
  arreter();
  passer("visible");
  focus(ABSENCE_LONGUE_MS);
  assert.equal(retours.length, 3);
});

describe("photos rattachées à leur semaine", () => {
  const passee = clePhotosSemaine("2026-12-21");
  const nouvelle = clePhotosSemaine("2026-12-28");
  let memoire;
  beforeEach(() => {
    memoire = { [passee]: JSON.stringify({ face: "A" }) };
    globalThis.localStorage = { getItem: (k) => memoire[k] ?? null };
  });

  test("la nouvelle semaine ne montre pas les photos de la précédente", () => {
    const lot = lotDeLaSemaine(null, passee);
    assert.deepEqual(lot.photos, { face: "A" });
    assert.deepEqual(lotDeLaSemaine(lot, nouvelle).photos, {});
  });
  test("la première photo du lundi n'emporte pas celles d'avant", () => {
    const lot = lotDeLaSemaine(null, passee);
    assert.deepEqual(ajouterPose(lot, nouvelle, "dos", "B"), { cle: nouvelle, photos: { dos: "B" } });
  });
  test("même semaine : les poses s'ajoutent, même non encore écrites", () => {
    const lot = ajouterPose(lotDeLaSemaine(null, passee), passee, "dos", "B");
    assert.deepEqual(ajouterPose(lot, passee, "profil", "C").photos, { face: "A", dos: "B", profil: "C" });
  });
});
