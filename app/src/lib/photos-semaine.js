/**
 * Photos de progression d'une semaine (« coach_photos_<lundi> »).
 *
 * Elles etaient lues une seule fois, au lancement. Application gardee ouverte
 * d'une semaine a l'autre : les photos de la semaine passee s'affichaient
 * encore, et la premiere photo du lundi les recopiait dans la nouvelle
 * semaine. Chaque lot est maintenant rattache a sa cle.
 */

import { charger } from "./stockage.js";

export const clePhotosSemaine = (semaine) => "coach_photos_" + semaine;

const lire = (cle) => ({ cle, photos: charger(cle, {}) || {} });

/** Le lot de cette semaine : celui en memoire s'il est le bon, sinon le telephone. */
export const lotDeLaSemaine = (lot, cle) => (lot && lot.cle === cle ? lot : lire(cle));

/** Ajoute une pose, sans jamais reprendre celles d'une autre semaine. */
export function ajouterPose(lot, cle, pose, image) {
  return { cle, photos: { ...lotDeLaSemaine(lot, cle).photos, [pose]: image } };
}
