/**
 * Passeport 4 Gestes et AUTONOME 90 lus sur la plateforme Coach Neiram
 * (12 décembre 2026, gamme « Passeport »).
 *
 * La plateforme est la seule source : Marien y saisit les fiches d'Analyse
 * 4 Gestes, les re-tests, les paliers et le programme AUTONOME 90. L'appli
 * ne stocke rien de tout cela : elle lit un résumé à l'ouverture de la carte
 * (GET /api/app/passeport) et renvoie vers la plateforme pour le détail.
 * Aucune copie locale, donc aucune resynchronisation.
 *
 * La seule écriture : « J'ai fait ma séance en autonomie » (POST
 * /api/app/autonomie), une déclaration datée, idempotente côté serveur
 * (une par jour).
 *
 * Identification : le même code plateforme que l'envoi du bilan
 * (lib/plateforme.js, en-tête X-Neiram-Code).
 */

import { URL_PLATEFORME, normaliserCode } from "./plateforme.js";

export const ROUTE_PASSEPORT = "/api/app/passeport";
export const ROUTE_AUTONOMIE = "/api/app/autonomie";
export const ROUTE_FIN_CHOIX = "/api/app/fin-choix";
export const LIEN_PASSEPORT = URL_PLATEFORME + "/#passeport";
export const DELAI_PASSEPORT_MS = 15000;
/** Lien vers la plateforme : nouvel onglet, sans accès à la page d'origine. */
export const REL_LIEN_EXTERNE = "noopener noreferrer";

export const TEXTES_PASSEPORT = {
  titre: "Mon passeport 4 Gestes",
  chargement: "Lecture de ton passeport…",
  sansTest: "Ton passeport démarre avec ton Analyse 4 Gestes : Marien filme ton squat, ta charnière de hanche, ton pousser et ton tirer, et note tes repères de départ.",
  palier: (n, total, nom) => (n ? `Palier ${n}/${total} · ${nom}` : `Palier 0/${total} · ${nom}`),
  retest: (libelle, date) => `${libelle} : ${date}`,
  a90: (semaine) => `AUTONOME 90 · semaine ${semaine}/12`,
  seances: (n, objectif) => `Séances avec Marien : ${n}/${objectif}`,
  autonomieSemaine: (n) => `Séances en autonomie cette semaine : ${n} (2 conseillées)`,
  modules: (v, t) => `Parcours Académie : ${v}/${t} module${t > 1 ? "s" : ""} validé${v > 1 ? "s" : ""}`,
  permis: "Permis salle réussi 🎓",
  bouton: "J'ai fait ma séance en autonomie aujourd'hui",
  envoi: "Envoi…",
  dejaNote: "Séance en autonomie du jour notée ✔",
  note: "Séance en autonomie notée ✔ Bravo !",
  voirPlateforme: "Voir mon passeport sur la plateforme",
  codeIncorrect: "Code plateforme incorrect : vérifie-le dans les réglages.",
  limite: "Trop de demandes pour le moment. Réessaie plus tard.",
  echec: "Passeport indisponible pour le moment (réseau ?). Réessaie plus tard.",
  sansProgramme: "Pas de programme AUTONOME 90 en cours.",
  // Pop-up de fin d'engagement (J-30 et J-7), même contenu que sur la plateforme (calculé par le serveur)
  finProlonger: "Je prolonge",
  finArreter: "J'arrête à la fin",
  finCoach: "J'en parle à mon coach",
  finConfirmer: "Je confirme : j'arrête à la fin",
  finRetour: "Retour",
  finPayer: "Payer en ligne",
  finDemanderLien: "Demander mon lien à Marien",
  finOptions: "Les formules pour continuer, à leur prix réel :",
  finCoachOk: "Marien est prévenu : il revient vers toi.",
  finArretOk: "C'est noté : ton accès s'arrêtera à la date prévue.",
  finDemandeOk: "Marien t'envoie ton lien de paiement."
};

const entier = (v, min, max) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const jourValide = (j) => (typeof j === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j) ? j : null);
const texteCourt = (s, max) => (typeof s === "string" ? s.slice(0, max) : "");

/**
 * Réponse de la plateforme ramenée à ce que la carte affiche, champ par
 * champ : un champ inattendu est ignoré, une valeur douteuse devient null.
 */
export function nettoyerPasseport(d) {
  const x = d && typeof d === "object" ? d : {};
  const p = x.palier && typeof x.palier === "object" ? x.palier : {};
  const r = x.prochain_retest && typeof x.prochain_retest === "object" ? x.prochain_retest : null;
  const a = x.autonome && typeof x.autonome === "object" ? x.autonome : null;
  return {
    palier: { n: entier(p.n, 0, 5) ?? 0, total: entier(p.total, 1, 10) ?? 5, nom: texteCourt(p.nom, 40) || "Pas encore démarré" },
    prochainRetest: r && jourValide(r.du) ? { du: r.du, libelle: texteCourt(r.libelle, 40) || "Re-test" } : null,
    tests: entier(x.tests, 0, 999) ?? 0,
    renouvellement: nettoyerRenouvellement(x.renouvellement),
    autonome: a
      ? {
          semaine: entier(a.semaine, 1, 14) ?? 1,
          seances: entier(a.seances, 0, 999) ?? 0,
          objectif: entier(a.objectif, 1, 99) ?? 12,
          autonomieSemaine: entier(a.autonomie_semaine, 0, 99) ?? 0,
          autonomieTotal: entier(a.autonomie_total, 0, 9999) ?? 0,
          autonomieAujourdhui: a.autonomie_aujourdhui === true,
          permis: a.permis === true,
          modules: a.modules && typeof a.modules === "object" ? { valides: entier(a.modules.valides, 0, 99) ?? 0, total: entier(a.modules.total, 0, 99) ?? 0 } : { valides: 0, total: 0 }
        }
      : null
  };
}

const lienStripe = (u) => (typeof u === "string" && /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(u) ? u : null);
/** Pop-up de fin d'engagement : textes et options du serveur, bornés ; null si rien à afficher. */
export function nettoyerRenouvellement(r) {
  if (!r || typeof r !== "object" || r.afficher !== true) return null;
  return {
    titre: texteCourt(r.titre, 120),
    messageArret: texteCourt(r.message_arret, 600),
    optionLegere: texteCourt(r.option_legere, 200),
    options: (Array.isArray(r.options) ? r.options : []).slice(0, 6).map((o) => ({ formule: texteCourt(o && o.formule, 30), nom: texteCourt(o && o.nom, 60), prix: texteCourt(o && o.prix, 60), lien: lienStripe(o && o.lien) }))
  };
}

/** « 13 mars 2027 ». */
export function dateLisible(jour) {
  const j = jourValide(jour);
  if (!j) return "";
  return new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

async function appeler({ chemin, methode, code, corps, fetchImpl, delaiMs }) {
  const T = TEXTES_PASSEPORT;
  const lu = normaliserCode(code);
  if (!lu) return { ok: false, erreur: "sans-code", message: "" };
  const controleur = typeof AbortController === "function" ? new AbortController() : null;
  const minuteur = controleur ? setTimeout(() => controleur.abort(), delaiMs) : null;
  let reponse;
  try {
    reponse = await fetchImpl(URL_PLATEFORME + chemin, {
      method: methode,
      headers: { ...(corps ? { "Content-Type": "application/json" } : {}), "X-Neiram-Code": lu },
      body: corps ? JSON.stringify(corps) : undefined,
      signal: controleur ? controleur.signal : undefined
    });
  } catch (e) {
    return { ok: false, erreur: "reseau", message: T.echec };
  } finally {
    if (minuteur) clearTimeout(minuteur);
  }
  const d = await reponse.json().catch(() => ({}));
  if (reponse.ok) return { ok: true, donnees: d };
  if (reponse.status === 401) return { ok: false, erreur: "code", message: T.codeIncorrect };
  if (reponse.status === 429) return { ok: false, erreur: "limite", message: T.limite };
  if (reponse.status === 403) return { ok: false, erreur: "formule", message: typeof d.error === "string" && d.error ? d.error.slice(0, 300) : T.echec };
  if (reponse.status === 409 || reponse.status === 400) return { ok: false, erreur: "refus", message: typeof d.error === "string" && d.error ? d.error.slice(0, 200) : T.echec };
  return { ok: false, erreur: "reseau", message: T.echec };
}

/** Lit le résumé du passeport. Rend { ok, passeport } ou { ok: false, erreur, message }. */
export async function lirePasseport({ code, fetchImpl = globalThis.fetch, delaiMs = DELAI_PASSEPORT_MS }) {
  const r = await appeler({ chemin: ROUTE_PASSEPORT, methode: "GET", code, fetchImpl, delaiMs });
  return r.ok ? { ok: true, passeport: nettoyerPasseport(r.donnees) } : r;
}

/** Choix de fin d'engagement : prolonger | arreter (confirme) | coach | fermer. */
export async function choisirFin({ code, choix, formule = null, confirme = false, fetchImpl = globalThis.fetch, delaiMs = DELAI_PASSEPORT_MS }) {
  const r = await appeler({ chemin: ROUTE_FIN_CHOIX, methode: "POST", code, corps: { choix, ...(formule ? { formule } : {}), ...(confirme ? { confirme: true } : {}) }, fetchImpl, delaiMs });
  return r.ok ? { ok: true } : r;
}

/** Déclare la séance en autonomie du jour. Rend { ok, deja } ou { ok: false, erreur, message }. */
export async function declarerAutonomie({ code, jour, fetchImpl = globalThis.fetch, delaiMs = DELAI_PASSEPORT_MS }) {
  const r = await appeler({ chemin: ROUTE_AUTONOMIE, methode: "POST", code, corps: { jour }, fetchImpl, delaiMs });
  return r.ok ? { ok: true, deja: !!(r.donnees && r.donnees.deja) } : r;
}
