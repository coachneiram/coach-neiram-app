/**
 * Textes et lignes d'état de l'onglet Séances (refonte du 22 décembre 2026).
 *
 * L'écran répond à une question : « qu'est-ce que je fais aujourd'hui ? ».
 * Le reste est rangé derrière six tuiles, chacune avec une ligne qui donne
 * déjà l'information importante.
 */

import { addDays, fmtDateShort, num } from "./dates.js";
import { getMonday } from "./semaine.js";
import { bilanPlanSemaine } from "./plan-semaine.js";

/** Au-delà, « Voir toutes mes séances » : l'écran reste court. */
export const MAX_SEANCES_VISIBLES = 4;
export const MAX_DERNIERES = 3;

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Sous le nom d'une séance type : sa description, sinon son nombre d'exercices. */
export function detailSeanceType(routine) {
  const description = String((routine && routine.description) || "").trim();
  if (description) return description;
  const n = ((routine && routine.exercises) || []).length;
  return n ? pluriel(n, "exercice") : TEXTES_SEANCES.commeDerniere;
}

/** Une séance de l'historique en une ligne : « 5 exercices · 52 min ». */
export function resumeSeance(s) {
  const n = ((s && s.exercises) || []).length;
  return [n ? pluriel(n, "exercice") : "", num(s && s.durationMin) ? `${num(s.durationMin)} min` : ""].filter(Boolean).join(" · ");
}

/** La semaine en une phrase, d'après les lignes de etatPlanSemaine. */
export function phraseSemaine(lignes) {
  const { prevus, faits, manques, restants } = bilanPlanSemaine(lignes);
  const bonus = lignes.filter((l) => l.status === "bonus").length;
  if (!prevus) return bonus ? `${pluriel(bonus, "séance")} cette semaine` : "Aucun jour prévu : choisis tes jours";
  const morceaux = [`${faits} sur ${pluriel(prevus, "séance")}`];
  if (restants) morceaux.push(`${restants} à venir`);
  if (manques) morceaux.push(`${pluriel(manques, "manquée")}`);
  if (bonus) morceaux.push(`${bonus} en plus`);
  return morceaux.join(" · ");
}

/** Nombre de séances faites depuis lundi (autres sports compris). */
export function seancesCetteSemaine(seances, aujourdhui) {
  const lundi = getMonday(aujourdhui);
  const fin = addDays(lundi, 6);
  return (seances || []).filter((s) => s.date >= lundi && s.date <= fin).length;
}

/** Tuile « Mes progrès » : le nombre de séances du mois en cours. */
export function ligneProgres(seances, aujourdhui) {
  const mois = String(aujourdhui).slice(0, 7);
  const n = (seances || []).filter((s) => String(s.date || "").startsWith(mois)).length;
  return n ? `${pluriel(n, "séance")} ce mois-ci` : TEXTES_SEANCES.tuiles.progres.vide;
}

/** « 2 nouveaux trophées » tant qu'ils n'ont pas été fêtés, sinon null. */
export const ligneTrophees = (n) => (n > 0 ? `${n} ${n > 1 ? "nouveaux trophées" : "nouveau trophée"}` : null);

/** Tuile « M'organiser » : un créneau manqué attend une justification. */
export const ligneCreneaux = (n) => (n > 0 ? `${n} ${n > 1 ? "créneaux" : "créneau"} à justifier` : TEXTES_SEANCES.tuiles.organiser.detail);

/** Tuile « Bouger autrement » : la dernière activité notée. */
export function ligneActivites(seances) {
  const derniere = (seances || []).filter((s) => s.activite && s.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  return derniere ? `${derniere.activite.label || "Activité"}, ${fmtDateShort(derniere.date)}` : TEXTES_SEANCES.tuiles.bouger.vide;
}

export const TEXTES_SEANCES = {
  mesSeances: "Mes séances types",
  commencer: (nom) => `Commencer : ${nom}`,
  modifier: (nom) => `Modifier : ${nom}`,
  commeDerniere: "Reprend ta dernière séance",
  voirToutes: (n) => `Voir mes ${n} séances`,
  dernieres: "Mes dernières séances",
  aucune: "Aucune séance notée pour l'instant.",
  toutHistorique: (n) => `Voir tout l'historique (${n})`,
  explorer: "Aller plus loin",
  semaine: "Ma semaine",
  modifierLigne: "Modifier",
  supprimer: "Supprimer",
  rpe: (n) => `Difficulté de la séance : RPE ${String(n).replace(".", ",")}/10`,
  coach: { ajoutees: " à tes séances types.", toutes: "Les 7 séances du coach sont dans tes séances types." },
  tuiles: {
    progres: { titre: "Mes progrès", vide: "Charges, records, trophées" },
    records: { titre: "Mes records", detail: (n) => `${pluriel(n, "exercice")} ${n > 1 ? "suivis" : "suivi"}` },
    trophees: { titre: "Mes trophées", detail: "Semaines tenues, paliers" },
    force: { titre: "Force athlétique", detail: "Squat, développé, soulevé" },
    performances: { titre: "Mes performances", detail: "Niveau et compétitions" },
    annee: { titre: "Bilan de l'année", detail: "Ton année en chiffres" },
    passeport: { titre: "Mon passeport", detail: "Paliers et autonomie" },
    programmes: { titre: "Programmes et idées", detail: "Séances prêtes, import" },
    bouger: { titre: "Bouger autrement", vide: "Marche, vélo, autres sports" },
    organiser: { titre: "M'organiser", detail: "Créneaux, semaine difficile" },
    forme: { titre: "Récupérer", detail: "Ta forme du jour" },
    communaute: { titre: "Communauté", detail: "Classements et défis" },
    seances: { titre: "Mes séances dans l'app", detail: "Séances types et historique" }
  }
};
