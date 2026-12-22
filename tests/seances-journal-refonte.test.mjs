/**
 * Logique de la refonte Séances et Journal (22 décembre 2026) : séance en
 * cours un exercice à la fois, fiches d'exercices, filtres de la
 * bibliothèque, lignes d'état des tuiles, trophées à fêter, envoi des défis.
 *
 * Le dossier anatomie/ évolue à part : les tests des muscles lui
 * substituent une petite correspondance au lieu de dépendre de la sienne.
 */

import { beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { creerLocalStorage } from "./outils-neiram.mjs";

globalThis.localStorage = creerLocalStorage();
const enCours = await import("../app/src/lib/seance-en-cours.js");
const fiches = await import("../app/src/lib/fiches-exercices.js");
const biblio = await import("../app/src/lib/bibliotheque-exercices.js");
const seances = await import("../app/src/lib/textes-seances.js");
const journal = await import("../app/src/lib/textes-journal.js");
const vus = await import("../app/src/lib/trophees-vus.js");
const defis = await import("../app/src/lib/defis-amis.js");
const { FICHES_EXERCICES } = await import("../app/src/lib/fiches-exercices-donnees.js");
const { EXERCISE_LIBRARY } = await import("../app/src/lib/catalogues.js");
const { cleExercice } = await import("../app/src/lib/constructeur-seances.js");

beforeEach(() => {
  globalThis.localStorage = creerLocalStorage();
});

/** Exercice de musculation avec des séries cochées ou non. */
const muscu = (faits, plus = {}) => ({
  name: "Squat",
  mode: "muscu",
  series: faits.map((fait) => ({ reps: "8", weight: "60", fait })),
  ...plus
});
const cardio = { name: "Vélo", mode: "cardio", durationMin: 7.5 };
const superset = (faits, groupe = "A") => muscu(faits, { technique: "superset", supersetGroupe: groupe });

describe("séance en cours : quel exercice ouvrir", () => {
  test("au départ, le premier de la liste, même un cardio d'échauffement", () => {
    assert.equal(enCours.premierAFaire([cardio, muscu([false])]), 0);
    assert.equal(enCours.premierAFaire([]), 0);
    assert.equal(enCours.premierAFaire(null), 0);
  });
  test("reprise : celui où l'on en était, sinon le dernier quand tout est fait", () => {
    assert.equal(enCours.premierAFaire([muscu([true, true]), muscu([true, false]), muscu([false])]), 1);
    assert.equal(enCours.premierAFaire([muscu([true]), muscu([true])]), 1);
  });
  test("série à valider : la première non cochée, -1 sinon", () => {
    assert.equal(enCours.serieAValider(muscu([true, false, false])), 1);
    assert.equal(enCours.serieAValider(muscu([true, true])), -1);
    assert.equal(enCours.serieAValider(cardio), -1);
  });
  test("on reste tant qu'il reste une série, puis on avance, puis on revient à un exercice sauté", () => {
    assert.equal(enCours.exerciceSuivant([muscu([true, false]), muscu([false])], 0), 0);
    assert.equal(enCours.exerciceSuivant([muscu([true]), muscu([true]), muscu([false])], 0), 2);
    assert.equal(enCours.exerciceSuivant([muscu([false]), muscu([true])], 1), 0);
    assert.equal(enCours.exerciceSuivant([muscu([true])], 0), 0);
  });
  test("un cardio placé après s'ouvre, on n'y revient pas tout seul", () => {
    assert.equal(enCours.exerciceSuivant([muscu([true]), cardio], 0), 1);
    assert.equal(enCours.exerciceSuivant([cardio, muscu([true])], 1), 1);
  });
});

describe("séance en cours : supersets", () => {
  const paire = [superset([true, false]), superset([false, false]), muscu([false])];
  test("on tourne dans le groupe, sans repos à l'aller, avec repos au retour", () => {
    assert.equal(enCours.exerciceSuivant(paire, 0), 1);
    assert.equal(enCours.enchaineSansRepos(paire, 0, 1), true);
    const retour = [superset([true, false]), superset([true, false])];
    assert.equal(enCours.exerciceSuivant(retour, 1), 0);
    assert.equal(enCours.enchaineSansRepos(retour, 1, 0), false);
  });
  test("deux groupes différents ne se mélangent pas ; groupe fini : on avance", () => {
    assert.equal(enCours.exerciceSuivant([superset([true, false], "A"), superset([false], "B")], 0), 0);
    assert.equal(enCours.exerciceSuivant([superset([true]), superset([true]), muscu([false])], 1), 2);
    assert.equal(enCours.groupeEnchaine(muscu([false], { technique: "degressive" })), null);
  });
});

describe("séance en cours : ligne d'état", () => {
  test("à faire, en cours, faite, cardio en virgule décimale", () => {
    assert.match(enCours.etatExercice(muscu([false, false])), /^2 séries · 60×8 kg$/);
    assert.equal(enCours.etatExercice(muscu([true, false])), "1/2 séries");
    assert.equal(enCours.etatExercice(muscu([true, true])), "2 séries faites");
    assert.equal(enCours.etatExercice(muscu([true])), "1 série faite");
    assert.equal(enCours.etatExercice(cardio), "7,5 min");
    assert.equal(enCours.etatExercice({ name: "Vélo", mode: "cardio" }), "Durée à noter");
  });
});

describe("fiches d'exercices", () => {
  test("chaque fiche a un nom reconnu et des étapes", () => {
    for (const f of FICHES_EXERCICES) {
      assert.ok(fiches.nomDeFiche(f.nom), `fiche inaccessible : ${f.nom}`);
      assert.ok(f.execution.length, `fiche sans étape : ${f.nom}`);
    }
  });
  test("chaque nom reconnu mène à une fiche", async () => {
    const noms = [
      ...EXERCISE_LIBRARY.flatMap((g) => g.items.map((i) => i.name)),
      ...fiches.FICHES_HORS_BIBLIOTHEQUE,
      ...Object.keys(fiches.AUTRES_NOMS),
      ...Object.values(fiches.EXERCICE_DU_GESTE)
    ];
    const cles = new Set(FICHES_EXERCICES.map((f) => cleExercice(f.nom)));
    assert.deepEqual(noms.filter((n) => !cles.has(cleExercice(fiches.nomDeFiche(n)))), []);
  });
  test("accents et casse indifférents ; un nom ambigu ou inconnu n'a pas de fiche", async () => {
    assert.equal(fiches.nomDeFiche("DEVELOPPE COUCHE"), "Développé couché barre");
    assert.equal((await fiches.chargerFiche("squat")).nom, "Squat barre");
    assert.equal(fiches.nomDeFiche("Leg curl"), null);
    assert.equal(fiches.nomDeFiche(""), null);
    assert.equal(await fiches.chargerFiche("Danse du ventre"), null);
    assert.equal(fiches.aUneFiche("Danse du ventre"), false);
  });
  test("mouvement : le nom exact, sinon celui de la fiche", () => {
    const chercher = (n) => (n === "Squat barre" ? { id: "squat" } : null);
    assert.equal(fiches.mouvementDe("Squat", chercher).id, "squat");
    assert.equal(fiches.nomPourMouvement("Squat", chercher), "Squat barre");
    assert.equal(fiches.nomPourMouvement("Squat barre", chercher), "Squat barre");
    assert.equal(fiches.mouvementDe("  ", chercher), null);
  });
  test("compléments du Feu Vert : pompes inclinées seulement", () => {
    assert.equal(fiches.exerciceDuComplement("Complément : pompes inclinées mains sur banc"), "Pompes inclinées");
    assert.equal(fiches.exerciceDuComplement("Marche du fermier"), null);
  });
});

describe("bibliothèque : filtres", () => {
  const groupes = [
    { group: "Machines guidées", items: [{ name: "Presse" }, { name: "Leg extension" }] },
    { group: "Haltères", items: [{ name: "Curl" }] },
    { group: "Cardio", items: [] }
  ];
  const muscleDe = (n) => ({ Presse: "Quadriceps", "Leg extension": "Quadriceps", Curl: "Biceps" })[n] || "";
  test("familles présentes, matériel et muscle combinés, groupes vides retirés", () => {
    assert.deepEqual(biblio.famillesPresentes(groupes).map((f) => f.id), ["tous", "machines", "libres"]);
    assert.deepEqual(biblio.musclesPresents(groupes, muscleDe), ["Biceps", "Quadriceps"]);
    assert.deepEqual(biblio.filtrerGroupes(groupes, { famille: "machines" }, muscleDe).map((g) => g.group), ["Machines guidées"]);
    assert.deepEqual(biblio.filtrerGroupes(groupes, { muscle: "Biceps" }, muscleDe).map((g) => g.items[0].name), ["Curl"]);
    assert.deepEqual(biblio.filtrerGroupes(groupes, { famille: "libres", muscle: "Quadriceps" }, muscleDe), []);
  });
  test("chaque groupe du catalogue appartient à une famille", () => {
    const familles = biblio.FAMILLES_MATERIEL.filter((f) => f.motif);
    assert.deepEqual(EXERCISE_LIBRARY.filter((g) => !familles.some((f) => f.motif.test(g.group))).map((g) => g.group), []);
  });
  test("muscle principal : le premier, ou rien", () => {
    assert.equal(biblio.musclePrincipal("x", () => ({ principaux: ["pecs", "bras"] }), { pecs: "Pectoraux" }), "Pectoraux");
    assert.equal(biblio.musclePrincipal("x", () => null, {}), "");
  });
});

describe("Séances : lignes d'état", () => {
  test("semaine, séances, trophées, créneaux", () => {
    assert.equal(seances.phraseSemaine([]), "Aucun jour prévu : choisis tes jours");
    assert.equal(seances.detailSeanceType({ exercises: [{}, {}] }), "2 exercices");
    assert.equal(seances.detailSeanceType({ description: " Jambes ", exercises: [{}] }), "Jambes");
    assert.equal(seances.resumeSeance({ exercises: [{}], durationMin: "52" }), "1 exercice · 52 min");
    assert.equal(seances.resumeSeance({}), "");
    assert.equal(seances.ligneProgres([{ date: "2026-12-02" }, { date: "2026-11-30" }], "2026-12-22"), "1 séance ce mois-ci");
    assert.equal(seances.ligneProgres([], "2026-12-22"), "Charges, records, trophées");
    assert.equal(seances.ligneTrophees(0), null);
    assert.equal(seances.ligneTrophees(1), "1 nouveau trophée");
    assert.equal(seances.ligneTrophees(3), "3 nouveaux trophées");
    assert.equal(seances.ligneCreneaux(0), "Créneaux, semaine difficile");
    assert.equal(seances.ligneCreneaux(2), "2 créneaux à justifier");
  });
  test("dernière activité, la plus récente", () => {
    const liste = [{ date: "2026-12-01", activite: { label: "Vélo" } }, { date: "2026-12-05", activite: { label: "Marche" } }, { date: "2026-12-06" }];
    assert.match(seances.ligneActivites(liste), /^Marche, /);
    assert.equal(seances.ligneActivites([]), "Marche, vélo, autres sports");
  });
});

describe("Journal : lignes d'état", () => {
  test("repas, sommeil, corps, portions", () => {
    assert.equal(journal.ligneRepas([]), "Rien noté");
    assert.equal(journal.ligneRepas([{ calories: 195.4 }, { calories: "325" }, {}]), "3 aliments · 520 kcal");
    assert.equal(journal.ligneSommeil({ sleepHours: 7.5, energy: 4 }), "7,5 h · énergie 4/5");
    assert.equal(journal.ligneSommeil(null), "À noter");
    assert.equal(journal.ligneCorps({ weightKg: 80.3 }), "80,3 kg");
    assert.equal(journal.ligneCorps({ muscleKg: 38 }), "Noté");
    assert.equal(journal.ligneCorps(null), "À noter");
    assert.equal(journal.lignePortions({}), "À noter");
  });
  test("habitudes et leçon du jour", () => {
    assert.equal(journal.ligneHabitudes({ date: "2026-12-22" }), "Choisis ta première habitude");
    assert.equal(journal.ligneHabitudes({ date: "2026-12-22", avecLecon: true }), "Leçon à lire");
  });
  test("défi en cours, série, palier et score", () => {
    assert.equal(journal.ligneDefi(null, "2026-12-22"), "30 jours, ou entre amis");
    assert.equal(journal.ligneProgression(null, null), "Note ta journée pour le voir");
    assert.equal(journal.ligneProgression(71.6, { jours: 5 }), "5 jours de suite · score 72/100");
    assert.equal(journal.ligneProgression(null, { jours: 7, atteint: 7 }), "Palier des 7 jours atteint");
  });
});

describe("trophées à fêter (même clé qu'avant la refonte)", () => {
  const seance = { id: "s1", date: "2026-12-21", durationMin: 60, exercises: [] };
  const contexte = { seances: [seance], profile: {}, semainesDifficiles: {}, maxisForce: null, poidsKg: 80, date: "2026-12-22" };
  test("comptés tant qu'ils ne sont pas vus", () => {
    const { liste } = vus.etatTrophees(contexte);
    const n = vus.nombreAFeter(liste);
    assert.ok(n >= 1);
    const obtenus = liste.filter((t) => t.obtenu).map((t) => t.id);
    localStorage.setItem("cn_trophees_vus", JSON.stringify([...vus.lireTropheesVus(liste), ...obtenus]));
    assert.equal(vus.nombreAFeter(liste), 0);
  });
});

describe("défis entre amis : envoi à l'ouverture du Journal", () => {
  const defi = { code: "ABC234", type: "seances", debut: "2026-12-20", fin: "2026-12-26", participants: [] };
  const faites = [{ date: "2026-12-21", durationMin: 60, exercises: [] }];
  const serveur = (reponse) => {
    const envois = [];
    return {
      envois,
      env: {
        localStorage: globalThis.localStorage,
        fetch: async (_url, init) => {
          envois.push(JSON.parse(init.body).defis);
          return new Response(JSON.stringify({ ok: true, defis: reponse }), { status: 200 });
        }
      }
    };
  };
  test("sans défi suivi, aucun appel", async () => {
    const { envois, env } = serveur([]);
    assert.deepEqual(await defis.synchroniserDefis({ journal: [], seances: faites, env }), []);
    assert.equal(envois.length, 0);
  });
  test("premier passage : l'état d'abord, sans total, puis mon total", async () => {
    defis.retenirDefi("ABC234", "Sabine");
    const { envois, env } = serveur([defi]);
    await defis.synchroniserDefis({ journal: [], seances: faites, env });
    assert.deepEqual(envois, [[{ code: "ABC234" }], [{ code: "ABC234", valeur: 1 }]]);
  });
  test("défi déjà reçu : un seul appel, avec le total", async () => {
    defis.retenirDefi("ABC234", "Sabine");
    const { envois, env } = serveur([defi]);
    await defis.synchroniserDefis({ journal: [], seances: faites, connus: [defi], env });
    assert.deepEqual(envois, [[{ code: "ABC234", valeur: 1 }]]);
  });
  test("défi disparu du serveur : plus suivi", async () => {
    defis.retenirDefi("ABC234", "Sabine");
    await defis.synchroniserDefis({ journal: [], seances: faites, env: serveur([]).env });
    assert.deepEqual(defis.lireDefisAmis(), []);
  });
});
