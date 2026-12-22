/**
 * Textes et lignes d'état du Journal (refonte du 22 décembre 2026).
 *
 * Le Journal montre la journée : ce qui est à faire, les repas, l'eau et
 * les pas. Le reste attend derrière des tuiles dont la ligne d'état donne
 * déjà l'information (« 80,3 kg », « 7,5 h · énergie 4/5 »).
 */

import { avancementDefi, defiParId } from "./defis.js";
import { estCochee, habitudesActives, normaliserHabitudes } from "./habitudes.js";
import { leconDuJour, normaliserLecons } from "./lecons.js";
import { fruitsEtLegumes, OBJECTIF_FRUITS_LEGUMES } from "./portions-jour.js";

const virgule = (n) => String(n).replace(".", ",");
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Un repas en une ligne : « 3 aliments · 520 kcal ». */
export function ligneRepas(entrees) {
  const n = (entrees || []).length;
  if (!n) return TEXTES_JOURNAL.rienNote;
  const kcal = entrees.reduce((t, e) => t + (Number(e.calories) || 0), 0);
  return `${pluriel(n, "aliment")} · ${Math.round(kcal)} kcal`;
}

export function ligneSommeil(form) {
  const f = form || {};
  const morceaux = [f.sleepHours != null ? `${virgule(f.sleepHours)} h` : "", f.energy ? `énergie ${f.energy}/5` : ""].filter(Boolean);
  return morceaux.length ? morceaux.join(" · ") : TEXTES_JOURNAL.aNoter;
}

export function ligneCorps(corps) {
  const c = corps || {};
  if (c.weightKg != null) return `${virgule(c.weightKg)} kg`;
  return c.bodyFatPct != null || c.muscleKg != null ? TEXTES_JOURNAL.note : TEXTES_JOURNAL.aNoter;
}

export function lignePortions(form) {
  const n = fruitsEtLegumes(form || {});
  return n ? `Fruits et légumes : ${virgule(n)}/${OBJECTIF_FRUITS_LEGUMES}` : TEXTES_JOURNAL.aNoter;
}

/** « 2/4 aujourd'hui », et la leçon tant qu'elle n'est pas lue. */
export function ligneHabitudes({ habitudes, lecons, date, avecLecon }) {
  const etat = normaliserHabitudes(habitudes);
  const actives = habitudesActives(etat, date);
  const faites = actives.filter((h) => estCochee(etat, date, h.id)).length;
  const lecon = avecLecon ? leconDuJour(normaliserLecons(lecons)) : null;
  return (
    [actives.length ? `${faites}/${actives.length} cochées` : "", lecon && lecon.lecon && !lecon.faite && !lecon.termine ? TEXTES_JOURNAL.leconALire : ""]
      .filter(Boolean)
      .join(" · ") || TEXTES_JOURNAL.choisirHabitudes
  );
}

/** « Jour 12 sur 30 · Zéro soda », ou l'invitation à en commencer un. */
export function ligneDefi(defis, aujourdhui) {
  const enCours = defis && defis.enCours;
  const defi = enCours && defiParId(enCours.id);
  if (!defi) return TEXTES_JOURNAL.aucunDefi;
  const a = avancementDefi(enCours, aujourdhui, () => false);
  return `Jour ${a.jourNumero} sur 30`;
}

/** Score et jours de suite : seul endroit du Journal où la série s'affiche. */
export function ligneProgression(score, serie) {
  const palier = serie && serie.atteint;
  const morceaux = [palier ? `palier des ${palier} jours atteint` : serie && serie.jours > 1 ? `${serie.jours} jours de suite` : "", score != null ? `score ${Math.round(score)}/100` : ""].filter(Boolean);
  const texte = morceaux.join(" · ");
  return texte ? texte[0].toUpperCase() + texte.slice(1) : TEXTES_JOURNAL.pasDeScore;
}

export const TEXTES_JOURNAL = {
  repas: "Mes repas",
  rienNote: "Rien noté",
  aNoter: "À noter",
  note: "Noté",
  ouvrirRepas: (nom) => `Voir le détail : ${nom}`,
  pasDuJour: "Pas du jour",
  retirerEau: "Retirer 250 ml",
  completer: "Compléter ma journée",
  leconALire: "Leçon à lire",
  choisirHabitudes: "Choisis ta première habitude",
  aucunDefi: "30 jours, ou entre amis",
  pasDeScore: "Note ta journée pour le voir",
  tuiles: { sommeil: "Sommeil et forme", corps: "Poids et corps", portions: "Portions du jour", habitudes: "Mes habitudes", defis: "Mes défis", score: "Ma progression" }
};
