/**
 * Contrat en cours avec le coach : compte a rebours jusqu'a sa fin.
 *
 * Demande du coach (3 octobre 2026). Le client choisit sa formule et la date
 * de debut de son contrat en cours ; l'application calcule la date de fin,
 * les semaines restantes et les seances notees depuis le debut du contrat.
 * Dans les 4 dernieres semaines, un message l'invite a en parler au coach
 * (renouvellement), sans pression commerciale.
 *
 * Formules : celles du site (coachneiram.fr, CGV du 22/12/2026) qui ouvrent
 * l'application, soit le suivi hebdomadaire et ses variantes. Meme liste que
 * FORMULES_APPLI du proxy. AUTONOME 90 et CAP 90 se comptent en jours, comme
 * sur la plateforme (AUTONOME 90 : 12 semaines de programme, 14 pour placer les 12 seances). `ancienne` : formule sans application ou qui n'est plus
 * vendue ; elle n'est plus proposee, mais un client qui l'avait choisie la
 * garde, avec son compte a rebours. Si la grille change, mettre a jour ici.
 */

import { addDays, todayISO } from "./dates.js";

export const FORMULES_CONTRAT = [
  /* TEXTE-NOUVEAU : formules du site au 22 decembre 2026, posterieures a index.html. */
  { id: "autonome90", label: "12 semaines pour être autonome", jours: 98 },
  { id: "hebdo-3", label: "Suivi hebdo · 3 mois", mois: 3, ancienne: true },
  { id: "hebdo-6", label: "Suivi hebdo · 6 mois", mois: 6 },
  { id: "hebdo-12", label: "Suivi hebdo · 12 mois", mois: 12 },
  { id: "cap90", label: "Carte CAP 90 · 3 mois", jours: 90 },
  { id: "cap365", label: "Carte CAP 365 · 1 an", jours: 365 },
  { id: "enligne-6", label: "Coaching en ligne · 6 mois", mois: 6, ancienne: true },
  { id: "mensuel", label: "Suivi mensuel", mois: null, ancienne: true },
  { id: "distance", label: "Suivi à distance (mensuel)", mois: null, ancienne: true }
  /* FIN-TEXTE-NOUVEAU */
];

/** Formules a proposer : celles du site, plus celle deja choisie par le client. */
export const formulesProposees = (actuelle) => FORMULES_CONTRAT.filter((f) => !f.ancienne || f.id === actuelle);

/** Fenetre du message de fin de contrat, en jours. */
export const PREAVIS_JOURS = 28;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function dateValide(v) {
  if (typeof v !== "string" || !ISO.test(v)) return false;
  const [a, m, j] = v.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j && v >= "2000-01-01";
}

/**
 * Date ISO + n mois. Un jour absent du mois d'arrivee est ramene a son
 * dernier jour (31 janvier + 1 mois → 28 ou 29 fevrier).
 */
export function ajouterMois(iso, n) {
  const [a, m, j] = iso.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  const annee = Math.floor(total / 12);
  const mois = (total % 12) + 1;
  const dernier = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  return `${annee}-${String(mois).padStart(2, "0")}-${String(Math.min(j, dernier)).padStart(2, "0")}`;
}

/** Jours entre deux dates ISO (b - a), negatif si b est avant a. */
function jours(a, b) {
  const utc = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(b) - utc(a)) / 864e5);
}

/** Le contrat stocke dans le profil, s'il est lisible ; null sinon. */
export function contratDuProfil(profil) {
  const c = profil && profil.contrat;
  if (!c || typeof c !== "object") return null;
  const formule = FORMULES_CONTRAT.find((f) => f.id === c.formule);
  if (!formule || !dateValide(c.debut)) return null;
  return { formule, debut: c.debut };
}

/**
 * Etat du contrat a une date donnee.
 *
 * - fin : dernier jour du contrat (debut + duree, moins un jour) ;
 * - joursRestants / semainesRestantes : jusqu'a la fin incluse ;
 * - bientot : dans les PREAVIS_JOURS derniers jours ;
 * - termine : la date de fin est passee ;
 * - seances : seances notees depuis le debut du contrat ;
 * - sansEngagement : formule mensuelle, pas de date de fin.
 * Rend null sans contrat lisible.
 */
export function etatContrat({ profil, seances, date = todayISO() }) {
  const c = contratDuProfil(profil);
  if (!c) return null;
  const seancesContrat = (seances || []).filter((s) => s && s.date && s.date >= c.debut && s.date <= date).length;
  const base = { formule: c.formule, debut: c.debut, seances: seancesContrat };
  if (!c.formule.mois && !c.formule.jours) return { ...base, sansEngagement: true };

  const fin = addDays(c.formule.jours ? addDays(c.debut, c.formule.jours) : ajouterMois(c.debut, c.formule.mois), -1);
  const joursRestants = Math.max(0, jours(date, fin) + 1);
  const joursTotal = jours(c.debut, fin) + 1;
  return {
    ...base,
    sansEngagement: false,
    fin,
    joursTotal,
    joursEcoules: Math.min(joursTotal, Math.max(0, jours(c.debut, date) + 1)),
    joursRestants,
    semainesRestantes: Math.ceil(joursRestants / 7),
    termine: date > fin,
    bientot: date <= fin && joursRestants <= PREAVIS_JOURS
  };
}

/**
 * Trophees du contrat en cours (demande du coach du 3 octobre 2026) :
 * « Contrat lancé », « Mi-parcours » (la moitie de la duree passee),
 * « Contrat bouclé » (dernier jour atteint). Les identifiants portent la
 * date de debut : un renouvellement ouvre une nouvelle serie a celebrer.
 * Rien pour une formule sans engagement (pas de fin).
 */
export function tropheesContrat(etat) {
  if (!etat || etat.sansEngagement) return [];
  const sem = (j) => Math.floor(j / 7);
  const moitie = Math.ceil(etat.joursTotal / 2);
  const id = (k) => `contrat-${etat.debut}-${k}`;
  const detail = etat.formule.label;
  return [
    { id: id("lance"), famille: "contrat", titre: "Contrat lancé", detail, obtenu: etat.joursEcoules >= 1, progression: "à venir" },
    {
      id: id("mi-parcours"),
      famille: "contrat",
      titre: "Mi-parcours",
      detail,
      obtenu: etat.joursEcoules >= moitie,
      progression: `${sem(etat.joursEcoules)}/${sem(moitie)} sem.`
    },
    {
      id: id("boucle"),
      famille: "contrat",
      titre: "Contrat bouclé",
      detail,
      obtenu: etat.joursEcoules >= etat.joursTotal,
      progression: `${sem(etat.joursEcoules)}/${sem(etat.joursTotal)} sem.`
    }
  ];
}

/**
 * Ligne du contrat pour le coach (bilan hebdo et rapport IA), ou null sans
 * contrat. Les fins proches et passees sont signalees en tete de ligne pour
 * sauter aux yeux.
 */
export function ligneContratCoach(etat) {
  if (!etat) return null;
  const seances = `${etat.seances} séance${etat.seances > 1 ? "s" : ""} notée${etat.seances > 1 ? "s" : ""} depuis le début du contrat`;
  const periode = `${etat.formule.label}, depuis le ${dateCourte(etat.debut)}`;
  if (etat.sansEngagement) return `${periode} (sans engagement) · ${seances}`;
  if (etat.termine) return `CONTRAT TERMINÉ le ${dateCourte(etat.fin)} : à renouveler · ${periode} · ${seances}`;
  if (etat.bientot) {
    return `FIN DE CONTRAT ${echeanceContrat(etat)} (le ${dateCourte(etat.fin)}) : à renouveler · ${periode} · ${seances}`;
  }
  return `${periode}, jusqu'au ${dateCourte(etat.fin)} (fin ${echeanceContrat(etat)}) · ${seances}`;
}

/**
 * Echeance du contrat en cours : en semaines (arrondies a la plus proche),
 * puis en jours la derniere semaine (demande du coach du 3 octobre 2026) :
 * « dans 4 semaines », « dans 1 semaine », « dans 6 jours », « demain »,
 * « aujourd'hui » (dernier jour du contrat). Un message, un resume et une
 * ligne de bilan qui disent la meme chose.
 */
export function echeanceContrat(etat) {
  const j = etat.joursRestants - 1;
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return "demain";
  if (j < 7) return `dans ${j} jours`;
  const s = Math.round(j / 7);
  return `dans ${s} semaine${s > 1 ? "s" : ""}`;
}

/** Date ISO → « 28/02/2027 ». */
export const dateCourte = (iso) => iso.split("-").reverse().join("/");

/**
 * Message de fin de contrat, ou null s'il n'y a rien a dire. Texte propose
 * au coach le 3 octobre 2026 (option « Oui, a 4 semaines »).
 */
export function messageFinContrat(etat) {
  if (!etat || etat.sansEngagement) return null;
  if (etat.termine) {
    return `Ton contrat est arrivé à son terme le ${dateCourte(etat.fin)} : parles-en à Marien pour la suite.`;
  }
  if (!etat.bientot) return null;
  return `Ton contrat se termine ${echeanceContrat(etat)} : parles-en à Marien à ta prochaine séance.`;
}
