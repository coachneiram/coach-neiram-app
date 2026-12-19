/**
 * Séance pratique (20 décembre 2026), inspirée de ChestPower : rattraper
 * une séance manquée, durée estimée d'une séance type, remplacer un
 * exercice en gardant ses séries.
 */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  PROGRAMME_DEBUTANT_SALLE,
  dureeEstimee,
  seanceARattraper,
  seanceDuJour,
  TEXTES_DEBUTANT
} from "../app/src/lib/seance-du-jour.js";
import { remplacerExercice } from "../app/src/lib/constructeur-seances.js";

// 2026-12-16 est un mercredi ; le lundi de cette semaine est le 14.
const A = { id: "a", name: "Full body A", exercises: PROGRAMME_DEBUTANT_SALLE[0].exercises };
const B = { id: "b", name: "Full body B", exercises: PROGRAMME_DEBUTANT_SALLE[1].exercises };
const plan = { mon: "a", thu: "b" };

describe("rattraper une séance manquée", () => {
  test("un jour de repos, la séance manquée de la semaine est proposée à sa date d'origine", () => {
    const j = seanceDuJour([A, B], [], plan, "2026-12-16");
    assert.equal(j.etat, "repos");
    assert.deepEqual(
      { id: j.aRattraper.routine.id, date: j.aRattraper.date, jour: j.aRattraper.jour },
      { id: "a", date: "2026-12-14", jour: "Lundi" }
    );
  });

  test("rien à rattraper quand la séance a été faite, à sa date ou après", () => {
    assert.equal(seanceARattraper([A, B], [{ routineId: "a", date: "2026-12-14" }], plan, "2026-12-16"), null);
    assert.equal(seanceARattraper([A, B], [{ routineId: "a", date: "2026-12-15" }], plan, "2026-12-16"), null);
  });

  test("une autre activité ne vaut pas la séance du coach", () => {
    const r = seanceARattraper([A, B], [{ routineId: "a", date: "2026-12-15", activite: "course" }], plan, "2026-12-16");
    assert.equal(r.routine.id, "a");
  });

  test("la semaine passée ne se rattrape pas, ni le jour même", () => {
    // Lundi 21 : le lundi est le jour même, la semaine du 14 est close.
    assert.equal(seanceARattraper([A, B], [], plan, "2026-12-21"), null);
  });

  test("sans programme, pas de rattrapage (rotation inchangée)", () => {
    assert.equal(seanceDuJour([A, B], [], {}, "2026-12-16").etat, "rotation");
  });

  test("le texte nomme la séance et le jour", () => {
    assert.match(TEXTES_DEBUTANT.rattraperDetail("Full body A", "Lundi"), /Full body A, prévue lundi/);
  });
});

describe("durée estimée", () => {
  test("programme débutant : entre 30 et 50 minutes, arrondi à 5", () => {
    for (const p of PROGRAMME_DEBUTANT_SALLE) {
      const d = dureeEstimee(p);
      assert.ok(d >= 30 && d <= 50, `${p.name} : ${d} min`);
      assert.equal(d % 5, 0);
    }
  });

  test("calcul détaillé d'un exercice : 3 × 10 avec 90 s de repos", () => {
    // 5 min d'échauffement + 1 min de passage + 3 × 40 s + 2 × 90 s = 600 s → 10 min.
    assert.equal(dureeEstimee({ exercises: [{ name: "Squat", sets: 3, reps: 10, repos: 90 }] }), 10);
  });

  test("gainage en secondes, cardio en minutes, repos au chrono compté 1 min", () => {
    assert.equal(dureeEstimee({ exercises: [{ name: "Vélo", mode: "cardio", durationMin: 20 }] }), 25);
    const chrono = dureeEstimee({ exercises: [{ name: "Gainage", sets: 3, reps: 30, repUnit: "sec", repos: "chrono" }, { name: "Vélo", mode: "cardio" }] });
    // 300 + 60 + 90 + 180 + 60 + 600 = 1290 s → 20 min.
    assert.equal(chrono, 20);
  });

  test("aucune durée sans exercice programmé", () => {
    assert.equal(dureeEstimee({ exercises: [] }), null);
    assert.equal(dureeEstimee({ exercises: [{ name: "  " }] }), null);
    assert.equal(dureeEstimee(null), null);
  });
});

describe("remplacer un exercice", () => {
  const ancien = {
    id: "x1",
    name: "Développé couché",
    mode: "muscu",
    sets: 3,
    reps: 8,
    weight: 60,
    repos: 120,
    consigne: "Coudes à 45°",
    suggested: { from: 60, delta: 2.5 },
    series: [
      { weight: "60", reps: "8", rpe: "", fait: true },
      { weight: "60", reps: "8", rpe: "", fait: false }
    ]
  };

  test("garde la place, les séries, les répétitions et le repos ; vide les charges", () => {
    const r = remplacerExercice(ancien, { name: "Développé machine", mode: "muscu" });
    assert.equal(r.id, "x1");
    assert.equal(r.name, "Développé machine");
    assert.equal(r.sets, 3);
    assert.equal(r.reps, 8);
    assert.equal(r.repos, 120);
    assert.equal(r.weight, "");
    assert.deepEqual(r.series.map((s) => [s.weight, s.reps, s.fait]), [["", "8", true], ["", "8", false]]);
    assert.equal(r.suggested, undefined);
    assert.equal(r.consigne, undefined);
  });

  test("n'altère pas l'exercice d'origine", () => {
    remplacerExercice(ancien, { name: "Pompes", mode: "pdc" });
    assert.equal(ancien.series[0].weight, "60");
    assert.equal(ancien.name, "Développé couché");
  });

  test("vers ou depuis le cardio : remplacement simple, même place", () => {
    const r = remplacerExercice(ancien, { name: "Rameur", mode: "cardio", fields: ["durationMin"] });
    assert.equal(r.id, "x1");
    assert.equal(r.mode, "cardio");
    assert.equal(r.series, undefined);
  });

  test("l'unité et le type de série suivent le nouvel exercice", () => {
    const gainage = { id: "g", name: "Gainage", sets: 3, reps: 30, repUnit: "sec", setType: "top", series: [{ weight: "", reps: "30", fait: false }] };
    const squat = remplacerExercice(gainage, { name: "Squat", mode: "muscu" });
    assert.equal(squat.repUnit, undefined);
    assert.equal(squat.setType, undefined);
    assert.equal(squat.reps, "");
    assert.equal(squat.series[0].reps, "");
    assert.equal(squat.sets, 3);
    const retour = remplacerExercice({ id: "s", name: "Squat", sets: 3, reps: 8 }, { name: "Gainage", mode: "muscu", defaults: { repUnit: "sec", reps: 30 } });
    assert.equal(retour.repUnit, "sec");
    assert.equal(retour.reps, 30);
  });
});
