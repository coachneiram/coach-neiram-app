/**
 * Lire un fichier de sauvegarde, et le restaurer.
 *
 * Ce module existe pour une seule raison : deux ecrans proposent desormais
 * de restaurer — les reglages, et l'ecran de bienvenue. Ecrire deux fois la
 * lecture du fichier, c'est se garantir que l'un des deux finira par
 * diverger de l'autre, et que le chemin le moins emprunte sera celui qui
 * casse en silence.
 *
 * La validation, elle, reste dans restaurerSauvegarde() : c'est elle qui
 * refuse un fichier etranger, et elle ne doit exister qu'a un seul endroit.
 */

import { estCleDePhoto, restaurerSauvegarde } from "./stockage.js";

/**
 * Lit le fichier choisi et restaure son contenu.
 *
 * Rend le nombre de cles ecrites. Leve une erreur portant un `code` que
 * l'appelant peut traduire :
 *
 *   lecture-impossible   le navigateur n'a pas su lire le fichier
 *   fichier-non-reconnu  ce n'est pas une sauvegarde Coach Neiram
 *   sauvegarde-vide      c'est le bon format, mais rien d'exploitable
 *   restauration-annulee     plus de place : tout a ete remis comme avant
 *   restauration-incomplete  plus de place, et le retour en arriere a echoue
 *
 * `erreur.photos` : nombre de semaines de photos du fichier, quand il ne
 * tient pas et qu'on peut encore proposer « Restaurer sans les photos ».
 */
export function restaurerDepuisFichier(fichier, LecteurFichier = FileReader, { sansPhotos = false } = {}) {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new LecteurFichier();

    lecteur.onerror = () => rejeter(erreur("lecture-impossible"));
    lecteur.onload = () => {
      let contenu;
      try {
        contenu = JSON.parse(String(lecteur.result));
      } catch (e) {
        // Un fichier illisible n'est pas une sauvegarde abimee : c'est le
        // mauvais fichier. Les deux se disent differemment au client.
        return rejeter(erreur("fichier-non-reconnu"));
      }
      try {
        resoudre(restaurerSauvegarde(contenu, { sansPhotos }));
      } catch (e) {
        const photos = e.message === "restauration-annulee" && e.quota && !sansPhotos ? Object.keys(contenu.data).filter(estCleDePhoto).length : 0;
        rejeter(erreur(e.message, photos));
      }
    };

    lecteur.readAsText(fichier);
  });
}

/** Second essai, sur le meme fichier, sans ses photos de progression. */
export const restaurerSansPhotos = (fichier, LecteurFichier) => restaurerDepuisFichier(fichier, LecteurFichier, { sansPhotos: true });

export const TEXTE_SANS_PHOTOS = "Restaurer sans les photos";

function erreur(code, photos = 0) {
  const e = new Error(code);
  e.code = code;
  e.photos = photos;
  return e;
}

/** Traduit un code d'erreur en phrase affichable. */
export function messageErreurRestauration(code, photos = 0) {
  if (code === "restauration-annulee" && photos > 0) {
    const semaines = `${photos} semaine${photos > 1 ? "s" : ""}`;
    return `Rien n'a été restauré pour l'instant : tout le fichier ne tient pas dans la mémoire de ce téléphone. Ce qui s'y trouvait n'a pas changé. « ${TEXTE_SANS_PHOTOS} » remet tout le reste (séances, repas, poids, réglages). Il manquera les photos de progression du fichier (${semaines}) : garde-le, elles y restent.`;
  }
  if (code === "sauvegarde-vide") {
    return "Ce fichier est bien une sauvegarde, mais il ne contient aucune donnée Coach Neiram.";
  }
  if (code === "lecture-impossible") {
    return "Le fichier n'a pas pu être lu. Réessaie, ou choisis-le depuis un autre dossier.";
  }
  if (code === "restauration-annulee") {
    return "Rien n'a été restauré : la mémoire de l'application est pleine ou bloquée sur ce téléphone. Ce qui s'y trouvait n'a pas changé. Garde ton fichier. S'il y a des photos de progression ici, exporte tes données puis supprime ces photos dans les Réglages, et recommence. Sinon, préviens ton coach.";
  }
  if (code === "restauration-incomplete") {
    return "La restauration a échoué et une partie des données de ce téléphone n'a pas pu être remise. Garde ton fichier de sauvegarde, n'efface rien et préviens ton coach.";
  }
  return "Fichier de sauvegarde invalide.";
}
