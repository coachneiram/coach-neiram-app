/**
 * Porte d'entree : un code avant de creer un suivi (22 decembre 2026).
 *
 * Jusqu'ici, toute personne qui avait le lien de l'application pouvait
 * creer un profil et se servir du journal, des seances et des repas sans
 * rien avoir achete. Un NOUVEAU suivi (ou une sauvegarde restauree sur un
 * telephone neuf) demande maintenant un code. Un profil deja present sur le
 * telephone n'est jamais bloque : App.jsx n'affiche cet ecran que sans
 * profil.
 *
 * Deux codes ouvrent la porte :
 *   - le code de l'application (8 caracteres, usage unique), echange contre
 *     un jeton par lib/acces.js ;
 *   - le code plateforme (NEIRAM-XXXXXX), verifie par la plateforme avec les
 *     memes droits que l'envoi du bilan. Il sert aux formules qui n'ont pas
 *     de code d'application (En ligne, Mensuel, ELAN) et a qui change de
 *     telephone : il est reutilisable.
 *
 * Limite connue : l'application vit dans le navigateur. Cette porte arrete
 * le partage du lien, pas quelqu'un qui modifie le code sur son appareil.
 * L'IA et la synchro, elles, sont controlees par le serveur.
 */

import { MSG_ACTIVATION, accesActuel, activerCode } from "./acces.js";
import { URL_PLATEFORME, enregistrerCodePlateforme, lireCodePlateforme, normaliserCode } from "./plateforme.js";

/** Lecture seule, reservee aux formules qui envoient leur bilan depuis l'application. */
export const ROUTE_VERIFICATION = "/api/app/bilan/reponse";
const DELAI_MS = 20000;

export const MSG_ENTREE = {
  ...MSG_ACTIVATION,
  "code-invalide": "Ce code n'est pas reconnu, ou il a déjà servi. Essaie ton code plateforme (NEIRAM-…), ou demande un nouveau code à Marien.",
  "code-plateforme": "Code plateforme inconnu ou désactivé. Vérifie-le, ou écris à Marien.",
  formule: "Ta formule ne comprend pas l'appli. Écris à Marien si tu penses que c'est une erreur.",
  "trop-de-tentatives": "Trop d'essais. Réessaie dans une heure."
};

/** Ce telephone a-t-il deja un code valide ? */
export const accesConnu = (env = globalThis) => Boolean(accesActuel(env) || lireCodePlateforme(env));

async function verifierPlateforme(code, env) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_MS);
  let r;
  try {
    r = await env.fetch(URL_PLATEFORME + ROUTE_VERIFICATION, { headers: { "X-Neiram-Code": code }, signal: controleur.signal });
  } catch (e) {
    return { ok: false, erreur: "reseau" };
  } finally {
    clearTimeout(minuteur);
  }
  const d = await r.json().catch(() => ({}));
  if (r.ok && d && d.ok) return enregistrerCodePlateforme(code, env).ok ? { ok: true, type: "plateforme" } : { ok: false, erreur: "indisponible" };
  if (r.status === 401) return { ok: false, erreur: "code-plateforme" };
  if (r.status === 403) return { ok: false, erreur: "formule", ...(typeof d.error === "string" && d.error ? { message: d.error.slice(0, 300) } : {}) };
  if (r.status === 429) return { ok: false, erreur: "trop-de-tentatives" };
  return { ok: false, erreur: "indisponible" };
}

/**
 * Verifie le code saisi et le garde sur ce telephone.
 * Rend { ok: true, type, feuVert? } ou { ok: false, erreur, message? }.
 */
export async function ouvrirAcces(saisie, env = globalThis) {
  const plateforme = normaliserCode(saisie);
  if (plateforme) return verifierPlateforme(plateforme, env);
  const r = await activerCode(saisie, env);
  return r.ok ? { ok: true, type: "suivi", ...(r.feuVert ? { feuVert: r.feuVert } : {}) } : r;
}
