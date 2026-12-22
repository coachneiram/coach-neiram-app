/**
 * Chiffres cles des ecrans du groupe Suivi : ce qui s'affiche avant
 * d'ouvrir la moindre tuile. Rien n'est calcule ici qui ne le soit deja
 * ailleurs : on choisit, on met en forme.
 */
import { addDays, fmtDateShort } from "./dates.js";
import { fmtNombre } from "./explorateur.js";

/** « +0,4 » / « −0,4 » / « 0 » : signe typographique, virgule decimale. */
export function ecartSigne(v, decimales = 1) {
  if (v == null || !Number.isFinite(Number(v))) return null;
  const n = Math.round(Number(v) * 10 ** decimales) / 10 ** decimales;
  if (n === 0) return "0";
  return (n > 0 ? "+" : "−") + fmtNombre(Math.abs(n), decimales);
}

const pesees = (corps) =>
  (corps || [])
    .filter((c) => c && c.date && Number(c.weightKg) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

/**
 * Derniere pesee et ecart avec la pesee d'il y a environ une semaine : la
 * plus recente d'au moins 6 jours avant, au plus 14. Sinon pas d'ecart, un
 * chiffre sur deux mois presente comme « cette semaine » tromperait ; `avant` donne alors l'ecart
 * avec la pesee precedente, avec sa date.
 */
export function dernierPoids(corps) {
  const liste = pesees(corps);
  if (!liste.length) return null;
  const derniere = liste[liste.length - 1];
  const reference = [...liste].reverse().find((p) => p.date <= addDays(derniere.date, -6));
  const comparable = reference && reference.date >= addDays(derniere.date, -14);
  const precedente = liste[liste.length - 2];
  const diff = (p) => Math.round((derniere.weightKg - p.weightKg) * 10) / 10;
  return {
    kg: Number(derniere.weightKg),
    date: derniere.date,
    ecart: comparable ? diff(reference) : null,
    avant: !comparable && precedente ? { ecart: diff(precedente), date: precedente.date } : null
  };
}

/** Les trois chiffres de « Est-ce que j'avance ? ». */
export function chiffresTendances({ corps, semaine, prevues, textes: T }) {
  const poids = dernierPoids(corps);
  const nb = (semaine && semaine.workoutsCount) || 0;
  const n = Number(prevues) || 0;
  return [
    {
      id: "poids",
      valeur: poids ? fmtNombre(poids.kg, 1) : "—",
      unite: "kg",
      libelle: !poids ? T.sansPesee : poids.ecart != null ? T.poidsSemaine(ecartSigne(poids.ecart)) : T.peseLe(fmtDateShort(poids.date))
    },
    { id: "seances", valeur: String(nb), unite: n ? `sur ${n}` : "", libelle: T.seances(nb) },
    {
      id: "adherence",
      valeur: semaine && semaine.adherence != null ? fmtNombre(semaine.adherence) : "—",
      unite: "%",
      libelle: T.adherence
    }
  ];
}

const POIDS_MIN = 25;
const POIDS_MAX = 350;

/** Saisie rapide du poids : « 80,4 » → 80.4 ; null si ce n'est pas un poids plausible. */
export function lirePoids(saisie) {
  const n = Number(String(saisie ?? "").trim().replace(",", "."));
  if (!Number.isFinite(n) || n < POIDS_MIN || n > POIDS_MAX) return null;
  return Math.round(n * 10) / 10;
}
