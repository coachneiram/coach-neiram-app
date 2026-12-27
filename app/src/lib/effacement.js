/**
 * « Effacer toutes mes données » (Reglages, 27 decembre 2026).
 *
 * Droit a l'effacement (RGPD, article 17) : le client supprime son suivi
 * sans devoir desinstaller l'application.
 *
 * Restent sur le telephone les cles « acces_* » (code du coach, carte
 * DECLIC, plateforme) : elles ouvrent l'acces paye et ne disent rien du
 * suivi. Les autres sites de la meme adresse partagent ce stockage : seules
 * les cles de l'application sont touchees.
 */

import { estCleClient } from "./stockage.js";
import { CLE_DERNIERE_SAUVEGARDE, CLE_RAPPEL_REPORTE } from "./rappel-sauvegarde.js";
import { CLE_TUTOS_VUS } from "./tutos.js";
import { CLE_PUSH_ACTIF, desactiverPush, pushActif } from "./push.js";
import { lireCommunaute, supprimerProfil } from "./communaute.js";
import { lireDefisAmis, quitterDefi } from "./defis-amis.js";

/** Cles de l'application hors des prefixes coach_ et cn_. */
export const CLES_HORS_PREFIXE = ["brouillon_seance_neiram", CLE_DERNIERE_SAUVEGARDE, CLE_RAPPEL_REPORTE, CLE_TUTOS_VUS];

const estAEffacer = (cle) => estCleClient(cle) || CLES_HORS_PREFIXE.includes(cle);

/** Efface le suivi du telephone et rend le nombre d'elements supprimes. */
export function effacerToutesDonnees(stockage = globalThis.localStorage) {
  const cles = [];
  for (let i = 0; i < stockage.length; i++) if (estAEffacer(stockage.key(i))) cles.push(stockage.key(i));
  for (const cle of cles) stockage.removeItem(cle);
  return cles.length;
}

/**
 * Ce que le serveur garde et que l'application sait supprimer : rappels
 * programmes, profil de la communaute, defis entre amis. A faire AVANT le
 * telephone, qui seul sait quoi supprimer. Rend la liste de ce qui a echoue.
 */
export async function effacerServeur(env = globalThis) {
  const taches = [];
  if (pushActif(env)) {
    taches.push(["tes rappels", async () => {
      if (await desactiverPush(env)) return;
      // Le serveur a garde les rappels : l'etat du telephone doit le dire,
      // sinon un nouvel essai les oublierait.
      env.localStorage.setItem(CLE_PUSH_ACTIF, "1");
      throw new Error("push");
    }]);
  }
  if (lireCommunaute().pseudo) taches.push(["ton profil de la communauté", () => supprimerProfil(env)]);
  const defis = lireDefisAmis();
  if (defis.length) taches.push(["tes défis entre amis", () => Promise.all(defis.map((d) => quitterDefi(d.code, env)))]);

  const resultats = await Promise.allSettled(taches.map(([, faire]) => faire()));
  return taches.filter((_, i) => resultats[i].status === "rejected").map(([nom]) => nom);
}

export const TEXTES_EFFACEMENT = {
  titre: "Effacer toutes mes données",
  aide:
    "Supprime de ce téléphone tout ton suivi : profil, repas, séances, mesures, photos et bilans, ainsi que tes rappels, ton profil de la communauté et tes défis. Ton code d'accès reste. Ce que tu as déjà envoyé à ton coach se supprime en le lui demandant.",
  confirmation: "Effacer tout ton suivi de ce téléphone ? Exporte d'abord tes données si tu veux les garder.",
  derniere: "Dernière confirmation : l'effacement est définitif.",
  enCours: "Effacement...",
  serveurEnEchec: (liste) =>
    `Pas supprimé du serveur : ${liste.join(", ")}. Vérifie ta connexion et réessaie. Effacer quand même ce téléphone maintenant ?`,
  annule: "Rien n'a été effacé de ce téléphone.",
  echec: "L'effacement n'a pas abouti. Réessaie."
};
