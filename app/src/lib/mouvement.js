/**
 * Reduction du mouvement.
 *
 * Le reglage systeme « reduire les animations » (iOS : Accessibilite >
 * Mouvement ; Android : Supprimer les animations) est respecte partout :
 *  - en CSS, par la regle @media (prefers-reduced-motion: reduce) de
 *    styles.css, qui ramene toutes les animations a 0,01 ms ;
 *  - en JavaScript, ici : une sous-page qui se ferme n'attend pas la fin
 *    d'une animation qui n'a pas lieu.
 *
 * Sans navigateur (tests), le mouvement est considere comme reduit : la
 * fermeture est alors immediate.
 */

export function mouvementReduit(fenetre = typeof window !== "undefined" ? window : null) {
  if (!fenetre || typeof fenetre.matchMedia !== "function") return true;
  try {
    return fenetre.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {
    return true;
  }
}

/** Duree a attendre avant de retirer un element qui sort (0 si mouvement reduit). */
export function dureeSortie(duree, fenetre) {
  return mouvementReduit(fenetre) ? 0 : duree;
}
