/**
 * Bibliothèque d'exercices : filtres simples (refonte du 22 décembre 2026).
 *
 * Les groupes du catalogue sont ceux du coach (« Machines à charge libre
 * (Hammer / plate-loaded) ») : précis, mais illisibles pour un débutant.
 * On les réunit ici par ce qu'il a sous la main. Quand la correspondance
 * des muscles connaît l'exercice (anatomie/correspondance.js), on peut
 * aussi filtrer par muscle principal.
 */

import { LIBELLES_MUSCLES } from "../anatomie/correspondance.js";
import { mouvementDe } from "./fiches-exercices.js";

export const FAMILLES_MATERIEL = [
  { id: "tous", libelle: "Tous", motif: null },
  { id: "perso", libelle: "Les miens", motif: /^Mes exercices/ },
  { id: "machines", libelle: "Machines", motif: /^(Machines|Smith)/ },
  { id: "libres", libelle: "Haltères et barre", motif: /^(Haltères|Force athlétique)/ },
  { id: "poulies", libelle: "Poulies", motif: /^Poulies/ },
  { id: "corps", libelle: "Sans matériel", motif: /^(Poids du corps|Sans matériel)/ },
  { id: "elastiques", libelle: "Élastiques", motif: /^Élastiques/ },
  { id: "cardio", libelle: "Cardio", motif: /^Cardio/ },
  { id: "mobilite", libelle: "Échauffement", motif: /^(Mobilité|Échauffement)/ }
];

/** Familles qui contiennent au moins un exercice, dans l'ordre d'affichage. */
export const famillesPresentes = (groupes) =>
  FAMILLES_MATERIEL.filter((f) => !f.motif || (groupes || []).some((g) => f.motif.test(g.group) && g.items.length));

/** Nom du muscle principal d'un exercice, ou "" s'il n'est pas connu. */
export function musclePrincipal(nom, mouvement = mouvementDe, libelles = LIBELLES_MUSCLES) {
  const m = mouvement(nom);
  const cle = m && (m.principaux || [])[0];
  return cle ? libelles[cle] || "" : "";
}

/** Muscles principaux présents dans les groupes, triés par nom. */
export function musclesPresents(groupes, muscle = musclePrincipal) {
  const noms = new Set();
  for (const g of groupes || []) for (const it of g.items) {
    const m = muscle(it.name);
    if (m) noms.add(m);
  }
  return [...noms].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Groupes réduits à une famille de matériel et à un muscle (les deux facultatifs). */
export function filtrerGroupes(groupes, { famille = "tous", muscle = "" } = {}, muscleDe = musclePrincipal) {
  const f = FAMILLES_MATERIEL.find((x) => x.id === famille);
  return (groupes || [])
    .filter((g) => !f || !f.motif || f.motif.test(g.group))
    .map((g) => (muscle ? { ...g, items: g.items.filter((it) => muscleDe(it.name) === muscle) } : g))
    .filter((g) => g.items.length);
}

export const TEXTES_BIBLIOTHEQUE = {
  titre: "Bibliothèque d'exercices",
  filtreMateriel: "Filtrer par matériel",
  filtreMuscle: "Filtrer par muscle",
  tousMuscles: "Tous les muscles",
  nomExercice: "Nom de ton exercice",
  rien: "Aucun exercice avec ces filtres.",
  toutAfficher: "Enlever les filtres"
};
