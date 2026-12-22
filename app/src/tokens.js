/**
 * Jetons de design de Coach Neiram.
 *
 * Valeurs reprises telles quelles de la constante COLORS de index.html, pour
 * que l'ancienne et la nouvelle version restent visuellement identiques
 * pendant toute la migration.
 *
 * Source de verite tant que la bascule (phase 8) n'a pas eu lieu :
 * index.html, ligne ~122.
 */

export const COLORS = {
  bg: "#0B0B0C",
  bgAlt: "#141416",
  surface: "#18181B",
  border: "#28282D",
  borderLight: "#37373E",
  gold: "#F8D040",
  amber: "#E0A81C",
  blue: "#5B9FEF",
  orange: "#F0A155",
  text: "#F5F5F2",
  textMuted: "#9C9C94",
  // Eclairci (63635C -> 86867E) : 2,9:1 sur les cartes, sous le minimum
  // d'accessibilite (4,5:1). Maintenant ~4,8:1, comme dans l'app publique.
  textFaint: "#86867E",
  good: "#4ADE80",
  warn: "#F5B942",
  bad: "#F0645A"
};

/**
 * Espacements (version 1.3.2, retour « trop d'infos par écran »).
 * Avant : cartes a 18 px de marge interieure, 16 px entre les cartes.
 * Les ecrans s'y referent au lieu de valeurs ecrites a la main.
 */
export const ESPACE = {
  carte: 20, // marge interieure d'une carte
  entreCartes: 24, // entre deux cartes ou blocs d'un ecran
  titre: 14, // sous un titre de section
  ligne: 12 // entre deux lignes d'une liste
};

/**
 * Mouvement et toucher (version 1.3.2, 2e passe : « plus simple, plus
 * fluide »). Les durees restent courtes (150 a 220 ms) : une transition
 * plus longue se sent comme une attente. Le reglage systeme « reduire les
 * animations » les ramene a zero (styles.css et lib/mouvement.js).
 */
export const MOUVEMENT = {
  entree: 200, // ouverture d'une sous-page
  sortie: 160, // fermeture d'une sous-page
  toucher: 120 // retour visuel au toucher
};

/** Taille minimale d'une cible tactile (recommandation Apple : 44 points). */
export const CIBLE = 44;

export const POLICES = {
  titre: "Poppins, system-ui, sans-serif",
  texte: "Inter, system-ui, sans-serif",
  chiffres: "'IBM Plex Mono', ui-monospace, monospace"
};
