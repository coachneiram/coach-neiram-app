/**
 * Séance en cours, un exercice à la fois (refonte du 22 décembre 2026).
 *
 * En salle, téléphone dans une main : l'écran montre UN exercice en grand,
 * les autres tiennent sur une ligne. Ici, les décisions : quel exercice
 * ouvrir, quelle série valider, où aller ensuite. L'écran
 * (ConstructeurSeances.jsx) ne fait que les suivre.
 */

import { exerciceTermine } from "./guide-seance.js";
import { aDesSeries, ecrireSeries, seriesDe } from "./series.js";

const ENCHAINES = ["superset", "triset", "circuit"];

/** Groupe d'exercices enchaînés (« superset-A »), ou null. */
export const groupeEnchaine = (ex) => (ex && ENCHAINES.includes(ex.technique) ? `${ex.technique}-${ex.supersetGroupe || "A"}` : null);

/**
 * Un exercice en séries reste-t-il à faire ? Le cardio ne se coche pas et
 * sa durée est souvent déjà remplie par le programme : on ne peut pas dire
 * s'il est fait, donc on ne revient jamais dessus tout seul.
 */
export const resteAFaire = (ex) => aDesSeries(ex) && !exerciceTermine(ex);

const aucuneSerieCochee = (exercices) => !exercices.some((ex) => aDesSeries(ex) && seriesDe(ex).some((s) => s.fait));

/**
 * Exercice à ouvrir en entrant dans la séance : le premier de la liste au
 * départ (même un cardio d'échauffement), puis celui où l'on en était.
 */
export function premierAFaire(exercices) {
  const liste = exercices || [];
  if (aucuneSerieCochee(liste)) return 0;
  const i = liste.findIndex(resteAFaire);
  return i < 0 ? Math.max(0, liste.length - 1) : i;
}

/** Rang de la prochaine série à valider, ou -1 quand tout est coché (ou cardio). */
export const serieAValider = (ex) => (aDesSeries(ex) ? seriesDe(ex).findIndex((s) => !s.fait) : -1);

/**
 * Où aller après une série cochée sur l'exercice `i`.
 *
 * - Superset, triset, circuit : on tourne dans le groupe tant qu'un autre
 *   exercice du groupe a une série à faire (c'est le principe : enchaîner).
 * - Sinon on reste sur l'exercice tant qu'il lui reste une série, puis on
 *   passe au suivant qui reste à faire, et à défaut à un précédent sauté.
 * - Plus rien à faire : on reste où on est.
 */
export function exerciceSuivant(exercices, i) {
  const liste = exercices || [];
  const n = liste.length;
  const groupe = groupeEnchaine(liste[i]);
  if (groupe) {
    for (let k = 1; k < n; k++) {
      const j = (i + k) % n;
      if (groupeEnchaine(liste[j]) === groupe && resteAFaire(liste[j])) return j;
    }
  }
  if (aDesSeries(liste[i]) && resteAFaire(liste[i])) return i;
  for (let j = i + 1; j < n; j++) if (!aDesSeries(liste[j]) || resteAFaire(liste[j])) return j;
  for (let j = 0; j < i; j++) if (resteAFaire(liste[j])) return j;
  return i;
}

/** Superset : pas de repos entre les exercices d'un même tour, seulement au retour au premier. */
export function enchaineSansRepos(exercices, i, suivant) {
  const groupe = groupeEnchaine((exercices || [])[i]);
  return !!groupe && suivant > i && groupeEnchaine(exercices[suivant]) === groupe;
}

/** Pas des boutons − et + : 2,5 kg est le plus petit saut courant en salle. */
export const pasDe = (champ) => ({ charge: 2.5, reps: 1, secondes: 5 })[champ];

/** Ligne d'état d'un exercice replié : « 4 séries · 60×8 kg », « 2/4 séries », « 4 séries faites ». */
export function etatExercice(ex) {
  if (!ex) return "";
  if (!aDesSeries(ex)) return ex.durationMin ? `${String(ex.durationMin).replace(".", ",")} min` : TEXTES_SEANCE.cardio;
  const series = seriesDe(ex);
  const faites = series.filter((s) => s.fait).length;
  const total = TEXTES_SEANCE.series(series.length);
  if (faites === series.length) return `${total} ${series.length > 1 ? "faites" : "faite"}`;
  if (faites) return `${faites}/${total}`;
  const premiere = series[0];
  const reference = premiere && (premiere.reps || premiere.weight) ? ecrireSeries([premiere], ex.mode || "muscu", ex.repUnit) : "";
  return reference && reference !== "—" ? `${total} · ${reference}` : total;
}

export const TEXTES_SEANCE = {
  series: (n) => `${n} série${n > 1 ? "s" : ""}`,
  cardio: "Durée à noter",
  valider: (n) => `Valider la série ${n}`,
  suivant: "Exercice suivant",
  enregistrer: "Enregistrer la séance",
  sansNom: "Exercice à nommer",
  ouvrir: (nom) => `Ouvrir ${nom}`,
  renommer: "Nom de l'exercice",
  retirer: "Retirer de la séance",
  groupe: (g) => `groupe ${g}`,
  enchaine: (g) => `Enchaîné sans repos avec les exercices du groupe ${g}`,
  technique: (nom) => `Technique : ${nom}`,
  serieSur: (n, total) => `Série ${n} sur ${total}`,
  charge: "Charge (kg)",
  repetitions: "Répétitions",
  secondes: "Secondes",
  moins: (champ) => `Diminuer : ${champ}`,
  plus: (champ) => `Augmenter : ${champ}`,
  rpe: "Difficulté sur 10 (RPE)",
  noterRpe: "Noter la difficulté de chaque série (RPE)",
  ajouter: "Ajouter à la séance",
  ajouterDetail: "Un exercice, ou ta séance dictée",
  details: "Détails de la séance",
  detailsDetail: "Date, durée, difficulté, douleurs, notes"
};
