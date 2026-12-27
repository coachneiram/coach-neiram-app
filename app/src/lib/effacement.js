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
import { accesActuel } from "./acces.js";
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

/** Un appel sans reponse ne doit pas bloquer l'effacement du telephone. */
export const DELAI_SERVEUR_MS = 10000;
const avecDelai = (promesse, ms) => {
  let minuteur;
  const delai = new Promise((_, refuser) => (minuteur = setTimeout(() => refuser(new Error("delai")), ms)));
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuteur));
};

/** Feu Vert et DÉCLIC n'ont ni communaute ni defis : rien a y supprimer. */
const SANS_OBJET = "reserve-coaching-individuel";
/** Acces remplace ou retire : reessayer n'y changera rien, le coach peut le faire. */
const SANS_ACCES = ["jeton-invalide", "acces-requis"];

/**
 * Ce que le serveur garde et que l'application sait supprimer : rappels
 * programmes, profil de la communaute, defis entre amis. A faire AVANT le
 * telephone, qui seul sait quoi supprimer. Rend ce qui a echoue :
 * { aReessayer, parLeCoach }.
 */
export async function effacerServeur(env = globalThis, { delaiMs = DELAI_SERVEUR_MS } = {}) {
  const taches = [];
  if (pushActif(env)) {
    taches.push({ nom: "tes rappels", faire: async () => {
      if (await desactiverPush(env, { exigerServeur: true })) return;
      // Le serveur a garde les rappels : l'etat du telephone doit le dire,
      // sinon un nouvel essai les oublierait.
      env.localStorage.setItem(CLE_PUSH_ACTIF, "1");
      throw new Error("push");
    } });
  }
  // Des qu'un acces existe : apres un changement de telephone, le profil est
  // sur le serveur sans trace ici. Supprimer un profil absent ne fait rien.
  const pseudoConnu = Boolean(lireCommunaute().pseudo);
  if (pseudoConnu || accesActuel(env)) taches.push({ nom: "ton profil de la communauté", trace: pseudoConnu, faire: () => supprimerProfil(env) });
  const defis = lireDefisAmis();
  if (defis.length) taches.push({ nom: "tes défis entre amis", faire: () => Promise.all(defis.map((d) => quitterDefi(d.code, env))) });

  const resultats = await Promise.allSettled(taches.map((t) => avecDelai(t.faire(), delaiMs)));
  const aReessayer = [];
  const parLeCoach = [];
  resultats.forEach((r, i) => {
    if (r.status === "fulfilled" || r.reason.message === SANS_OBJET) return;
    const { nom, trace } = taches[i];
    if (!SANS_ACCES.includes(r.reason.message)) aReessayer.push(nom);
    else if (trace !== false) parLeCoach.push(nom);
  });
  // Un delai depasse sur les rappels laisse le telephone les croire coupes.
  if (aReessayer.includes("tes rappels")) env.localStorage.setItem(CLE_PUSH_ACTIF, "1");
  return { aReessayer, parLeCoach };
}

export const TEXTES_EFFACEMENT = {
  titre: "Effacer toutes mes données",
  aide:
    "Supprime de ce téléphone tout ton suivi : profil, repas, séances, mesures, photos et bilans, ainsi que tes rappels, ton profil de la communauté et les défis suivis sur ce téléphone. Ton code d'accès reste. Le serveur de ton coach garde la date de ta dernière visite et de ta dernière saisie : demande-lui de les supprimer, comme ce que tu lui as déjà envoyé.",
  confirmation: "Effacer tout ton suivi de ce téléphone ? Exporte d'abord tes données si tu veux les garder.",
  derniere: "Dernière confirmation : l'effacement est définitif.",
  enCours: "Effacement...",
  serveurEnEchec: (aReessayer, parLeCoach = []) =>
    [
      aReessayer.length && `Pas supprimé du serveur : ${aReessayer.join(", ")}. Vérifie ta connexion et réessaie.`,
      parLeCoach.length && `Ton accès n'est plus actif : demande à ton coach de supprimer ${parLeCoach.join(" et ")}.`,
      "Effacer quand même ce téléphone maintenant ?"
    ]
      .filter(Boolean)
      .join(" "),
  annule: "Ton suivi est toujours sur ce téléphone. Ce que le serveur a pu supprimer l'est déjà.",
  echec: "L'effacement n'a pas abouti. Réessaie."
};
