/**
 * Lignes d'etat des sections repliees des Reglages : chaque section dit deja
 * l'essentiel (« 33 ans, 178 cm »), pour ne l'ouvrir que si on veut changer.
 *
 * Fonctions pures : elles lisent un profil et ne l'ecrivent jamais.
 */

import { GOALS } from "./nutrition.js";
import { REPARTITIONS, RESTRICTIONS, repartitionDuProfil, restrictionDuProfil } from "./regimes.js";
import { parseISO } from "./dates.js";
import { TEXTES_REGLAGES as T } from "./textes-ecrans.js";

const fr = (n) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const joindre = (morceaux) => morceaux.filter(Boolean).join(" · ") || T.aCompleter;
// « Standard (recommandé) » : la parenthese est une aide au choix, pas un etat.
const court = (liste, id) => ((liste.find((x) => x.id === id) || {}).label || "").replace(/\s*\(.*\)$/, "");

export function etatMoi(p) {
  return joindre([p.name, p.age && `${p.age} ans`, p.heightCm && `${p.heightCm} cm`]);
}

export function etatObjectif(p) {
  return joindre([court(GOALS, p.goal || "maintien"), p.targetWeightKg && `${fr(p.targetWeightKg)} kg visés`]);
}

export function etatSeances(p) {
  const creneaux = (p.slots || []).length;
  return joindre([
    p.weeklyWorkoutTarget && `${p.weeklyWorkoutTarget} par semaine`,
    p.coachingMode === "enligne" ? "En ligne" : "En présentiel",
    p.coachingMode === "enligne" && creneaux > 0 && pluriel(creneaux, "créneau").replace("créneaus", "créneaux")
  ]);
}

export function etatQuotidien(p) {
  return joindre([
    p.targetSleepHours && `${fr(p.targetSleepHours)} h de sommeil`,
    p.targetSteps && `${fr(p.targetSteps)} pas`,
    p.targetWaterL && `${fr(p.targetWaterL)} L d'eau`
  ]);
}

export function etatAlimentation(p) {
  const restriction = restrictionDuProfil(p);
  const repartition = repartitionDuProfil(p);
  const allergies = (p.allergies || []).length;
  return joindre([
    restriction === "aucun" ? "Mange de tout" : court(RESTRICTIONS, restriction),
    repartition !== "standard" && court(REPARTITIONS, repartition),
    allergies ? pluriel(allergies, "allergie") : "aucune allergie"
  ]);
}

/** Rappels actifs, tels que le profil les enregistre (memes champs qu'avant). */
export function etatRappels(p) {
  const actifs = [
    p.hydrationRemindersEnabled && "eau",
    p.nutritionRemindersEnabled && "repas",
    p.reportReminderEnabled !== false && "bilan",
    p.coachingMode === "enligne" && p.creneauReminderEnabled !== false && "créneaux"
  ].filter(Boolean);
  return actifs.length ? `Actifs : ${actifs.join(", ")}` : "Aucun rappel actif";
}

export const etatCodes = ({ coach, plateforme }) =>
  `Coach : ${coach ? "activé" : "à saisir"} · Plateforme : ${plateforme ? "activée" : "à saisir"}`;

export const etatIa = (accord) => (accord ? "Accord donné" : "Accord demandé au premier envoi");

/** « Dernière sauvegarde : 12 déc. », ou l'absence, dite franchement. */
export function etatSauvegarde(derniere) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(derniere || "")) return "Aucune sauvegarde pour l'instant";
  return `Dernière : ${parseISO(derniere).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}`;
}
