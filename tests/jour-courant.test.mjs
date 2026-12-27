/** Le jour affiche suit le jour reel (lib/jour-courant.js, lib/photos-semaine.js). */
import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { ABSENCE_LONGUE_MS, jourAuRetour, surveillerRetour } from "../app/src/lib/jour-courant.js";
import { ajouterPose, clePhotosSemaine, lotDeLaSemaine } from "../app/src/lib/photos-semaine.js";

describe("jour affiché au retour dans l'application", () => {
  const nuit = { jourAvant: "2026-12-27", jourMaintenant: "2026-12-28" };

  test("resté sur aujourd'hui : passe au nouveau jour", () => {
    assert.equal(jourAuRetour({ ...nuit, affiche: "2026-12-27" }), "2026-12-28");
  });
  test("une ancienne date consultée ne bouge pas", () => {
    assert.equal(jourAuRetour({ ...nuit, affiche: "2026-12-20" }), "2026-12-20");
  });
  test("même jour : rien ne change", () => {
    assert.equal(jourAuRetour({ affiche: "2026-12-27", jourAvant: "2026-12-27", jourMaintenant: "2026-12-27" }), "2026-12-27");
  });
  test("saisie en cours : gardée après une absence courte, plus après une nuit", () => {
    const saisie = { ...nuit, affiche: "2026-12-27", saisieEnCours: true };
    assert.equal(jourAuRetour({ ...saisie, absenceMs: 60000 }), "2026-12-27");
    assert.equal(jourAuRetour({ ...saisie, absenceMs: ABSENCE_LONGUE_MS }), "2026-12-28");
  });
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
  assert.deepEqual(retours, [5000, 0]);
  arreter();
  passer("visible");
  assert.equal(retours.length, 2);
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
