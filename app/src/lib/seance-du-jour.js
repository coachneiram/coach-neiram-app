/**
 * « Ta séance du jour » et séance type programmée (22 octobre 2026).
 *
 * Demande du coach : rendre l'onglet Séances évident pour un débutant.
 * En ouvrant l'onglet, un débutant tombait sur un écran entier de
 * trophées, et le geste du jour (commencer sa séance) était deux écrans
 * plus bas. Il doit être la première chose visible, avec UNE séance
 * proposée, pas une liste à choisir.
 */

import { JOURS_SEMAINE, dayIdOf, getMonday } from "./semaine.js";
import { addDays, num } from "./dates.js";
import { REPOS_CHRONO, reposDe } from "./series.js";

/**
 * Séance à proposer aujourd'hui.
 *
 * Dans l'ordre :
 * 1. une séance déjà faite aujourd'hui → « faite » (on ne pousse pas à en
 *    refaire une) ;
 * 2. une séance type prévue aujourd'hui dans le programme → « prevue » ;
 * 3. un programme existe mais rien n'est prévu aujourd'hui → « repos »,
 *    avec la prochaine séance prévue ;
 * 4. des séances types sans programme → « rotation » : celle qui n'a pas
 *    été faite depuis le plus longtemps (jamais faite d'abord, dans l'ordre
 *    de la liste). Un débutant qui alterne A et B n'a rien à retenir ;
 * 5. aucune séance type → « vide ».
 */
export function seanceDuJour(routines, seances, plan, aujourdhui) {
  const liste = routines || [];
  const toutes = seances || [];
  const parId = (id) => liste.find((r) => r.id === id) || null;

  const prevue = parId((plan || {})[dayIdOf(aujourdhui)]);
  // Un autre sport (course, velo...) ne remplace pas la seance du coach.
  const faitesAujourdhui = toutes.filter((s) => s.date === aujourdhui && !s.activite);
  if (faitesAujourdhui.length) {
    const seance = (prevue && faitesAujourdhui.find((s) => s.routineId === prevue.id)) || faitesAujourdhui[0];
    return { etat: "faite", routine: parId(seance.routineId), seance };
  }
  if (prevue) return { etat: "prevue", routine: prevue, derniere: derniereDate(toutes, prevue.id) };

  const programme = Object.values(plan || {}).some((id) => parId(id));
  if (programme) {
    for (let k = 1; k <= 7; k++) {
      const date = addDays(aujourdhui, k);
      const r = parId(plan[dayIdOf(date)]);
      if (r) {
        const jour = JOURS_SEMAINE.find((j) => j.id === dayIdOf(date));
        return {
          etat: "repos",
          prochaine: { routine: r, jour: jour ? jour.label : "", date },
          aRattraper: seanceARattraper(liste, toutes, plan, aujourdhui)
        };
      }
    }
  }

  if (!liste.length) return { etat: "vide" };

  let choisie = null;
  let plusAncienne = null;
  for (const r of liste) {
    const d = derniereDate(toutes, r.id);
    if (!d) return { etat: "rotation", routine: r, derniere: null };
    if (plusAncienne === null || d < plusAncienne) {
      plusAncienne = d;
      choisie = r;
    }
  }
  return { etat: "rotation", routine: choisie, derniere: plusAncienne };
}

/**
 * Séance manquée à rattraper un jour de repos (20 décembre 2026).
 *
 * Inspiré de ChestPower (« déplacer la séance ») : les séances qui sautent
 * (maladie, fêtes, enfants) cassent la régularité, et donc le suivi. Un
 * jour de repos, la carte propose la plus ancienne séance prévue cette
 * semaine, déjà passée et jamais faite à sa date ni depuis. Elle se pointe
 * à sa date d'origine, comme le bouton « Démarrer » du programme de la
 * semaine : le bilan du coach la compte alors comme faite.
 *
 * Seulement dans la semaine en cours : une séance de la semaine passée ne
 * se rattrape pas, la semaine suivante a déjà son programme.
 */
export function seanceARattraper(routines, seances, plan, aujourdhui) {
  const lundi = getMonday(aujourdhui);
  for (let k = 0; k < 7; k++) {
    const date = addDays(lundi, k);
    if (date >= aujourdhui) break;
    const id = (plan || {})[dayIdOf(date)];
    const routine = (routines || []).find((r) => r.id === id);
    if (!routine) continue;
    const faite = (seances || []).some((s) => s.routineId === routine.id && s.date && s.date >= date && !s.activite);
    if (faite) continue;
    const jour = JOURS_SEMAINE.find((j) => j.id === dayIdOf(date));
    return { routine, date, jour: jour ? jour.label : "" };
  }
  return null;
}

/**
 * Durée estimée d'une séance type, en minutes (20 décembre 2026).
 *
 * Inspiré de ChestPower : un client qui a 45 minutes de créneau veut savoir
 * avant de partir si la séance tient dedans. Estimation volontairement
 * simple, arrondie à 5 minutes :
 * - 5 minutes d'échauffement ;
 * - 1 minute de passage d'un exercice à l'autre (machine, réglages) ;
 * - par série, 4 secondes par répétition (ou la durée en secondes pour un
 *   gainage), 3 séries de 10 quand rien n'est renseigné ;
 * - le repos de l'exercice après chaque série, sauf la toute dernière ;
 *   1 minute quand le repos se compte au chronomètre ;
 * - un cardio compte sa durée, 10 minutes sans durée.
 * Rend null quand la séance type n'a aucun exercice programmé.
 */
export function dureeEstimee(routine) {
  const exos = ((routine && routine.exercises) || []).filter((e) => e && String(e.name || "").trim());
  if (!exos.length) return null;
  let secondes = 5 * 60;
  exos.forEach((ex, i) => {
    secondes += 60;
    if ((ex.mode || "muscu") === "cardio") {
      secondes += (num(ex.durationMin) > 0 ? num(ex.durationMin) : 10) * 60;
      return;
    }
    const series = num(ex.sets) > 0 ? Math.floor(num(ex.sets)) : 3;
    const reps = num(ex.reps) > 0 ? num(ex.reps) : 10;
    const execution = ex.repUnit === "sec" ? reps : reps * 4;
    const repos = ex.repos === REPOS_CHRONO ? 60 : reposDe(ex);
    const derniere = i === exos.length - 1;
    secondes += series * execution + (derniere ? series - 1 : series) * repos;
  });
  return Math.max(5, Math.round(secondes / 300) * 5);
}

/** Date de la dernière séance faite sur cette séance type, ou null. */
export function derniereDate(seances, idRoutine) {
  let d = null;
  for (const s of seances || []) if (s.routineId === idRoutine && s.date && (!d || s.date > d)) d = s.date;
  return d;
}

/**
 * Exercices annoncés d'une séance type : ceux programmés, sinon ceux de la
 * dernière séance faite. Liste de noms, pour un aperçu.
 */
export function exercicesAnnonces(routine, seances) {
  if (!routine) return [];
  if (Array.isArray(routine.exercises) && routine.exercises.length) {
    return routine.exercises.map((e) => e.name).filter(Boolean);
  }
  const derniere = (seances || [])
    .filter((s) => s.routineId === routine.id)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return ((derniere && derniere.exercises) || []).map((e) => e.name).filter(Boolean);
}

/** Aperçu court : « Squat · Développé couché · Rowing · +2 ». */
export function apercuExercices(noms, max = 3) {
  if (!noms.length) return "";
  const reste = noms.length - max;
  return noms.slice(0, max).join(" · ") + (reste > 0 ? ` · +${reste}` : "");
}

/**
 * Textes de la carte et du mode simple.
 *
 * Rangés ici plutôt qu'écrits dans l'écran : ils sont nouveaux par
 * construction (l'ancienne application n'avait ni séance du jour ni
 * séance type programmable).
 */
export const TEXTES_DEBUTANT = {
  titre: "Ta séance du jour",
  prevue: "Prévue aujourd'hui",
  rotation: "À faire aujourd'hui",
  derniereFois: "Dernière fois",
  jamaisFaite: "Jamais faite : c'est parti",
  demarrer: "Commencer",
  faite: "Séance faite aujourd'hui ✓",
  faiteDetail: "Récupère bien. Tu peux la modifier dans « Mes dernières séances ».",
  autre: "Faire une autre séance",
  repos: "Repos aujourd'hui",
  prochaine: "Prochaine séance",
  quandMeme: "M'entraîner quand même",
  rattraper: "Séance à rattraper",
  rattraperDetail: (nom, jour) => `${nom}, prévue ${jour.toLowerCase()}, n'a pas été faite. Tu peux la faire aujourd'hui : elle comptera pour ${jour.toLowerCase()}.`,
  rattraperBouton: "Rattraper cette séance",
  duree: (min) => `≈ ${min} min`,
  vide: "Commence ici : prends le programme débutant du coach, ou crée ta propre séance en choisissant tes exercices.",
  creer: "Créer ma première séance",
  // Séance type programmée.
  exercicesRoutine: "Exercices de la séance",
  routineSansExercice: "Ajoute les exercices que tu feras à chaque fois. Les charges se notent pendant la séance.",
  ajouterExercice: "Ajouter un exercice",
  seriesReps: "séries ×",
  supprimerRoutine: "Supprimer cette séance type",
  confirmerSuppression: "Supprimer cette séance type ? Tes séances déjà faites restent dans l'historique.",
  monter: "Monter",
  consigne: "Consigne du coach (optionnel)",
  exempleConsigne: "Ex. : dos droit, descends lentement",
  retirer: "Retirer",
  // Mode simple dans la séance.
  options: "Options",
  masquerOptions: "Masquer les options",
  aideRpe: "RPE = difficulté de la série sur 10. 10 : impossible d'en faire une de plus. 8 : il t'en restait 2. 7 : il t'en restait 3.",
  details: "Détails de la séance",
  chercher: "Exercice ou nom de la machine",
  rienTrouve: "Aucun exercice de la liste ne correspond : appuie sur Ajouter pour le créer."
};

/**
 * Programme débutant en salle, validé par le coach le 22 octobre 2026.
 *
 * Deux séances full body en alternance : A puis B à deux séances par
 * semaine, A-B-A puis B-A-B à trois. La rotation de « Ta séance du jour »
 * fait l'alternance sans que le client ait à la retenir.
 *
 * Repos : 1 min 30 sur les exercices polyarticulaires, 1 min sur le reste.
 * RPE 7 maximum les 4 premières semaines (règle du coach).
 *
 * Les noms sont ceux de la bibliothèque, à l'identique : c'est ce qui relie
 * la charge d'une séance à la suivante. tests/seance-du-jour.test.mjs le
 * vérifie.
 */
export const PROGRAMME_DEBUTANT_SALLE = [
  {
    id: "salle-debutant-a",
    name: "Full body A",
    color: "#2DD4BF",
    description: "Débutant salle · RPE 7 max les 4 premières semaines",
    exercises: [
      { name: "Presse à cuisses", sets: 3, reps: 10, repos: 90 },
      { name: "Développé poitrine machine", sets: 3, reps: 10, repos: 90 },
      { name: "Tirage vertical poitrine", sets: 3, reps: 10, repos: 90 },
      { name: "Leg curl assis", sets: 2, reps: 12, repos: 60 },
      { name: "Élévations latérales machine", sets: 2, reps: 12, repos: 60 },
      { name: "Gainage planche", sets: 3, reps: 30, repUnit: "sec", repos: 60 }
    ]
  },
  {
    id: "salle-debutant-b",
    name: "Full body B",
    color: "#F0A050",
    description: "Débutant salle · RPE 7 max les 4 premières semaines",
    exercises: [
      { name: "Squat goblet", sets: 3, reps: 10, repos: 90 },
      { name: "Tirage horizontal assis", sets: 3, reps: 10, repos: 90 },
      { name: "Développé épaules machine", sets: 3, reps: 10, repos: 90 },
      { name: "Hip thrust machine", sets: 3, reps: 10, repos: 90 },
      { name: "Crunch machine", sets: 2, reps: 15, repos: 60 },
      { name: "Gainage latéral", sets: 2, reps: 20, repUnit: "sec", repos: 60 }
    ]
  }
];

/**
 * Séances types du programme débutant pas encore ajoutées, prêtes à
 * enregistrer. Reconnues par leur `templateId` : appuyer deux fois ne crée
 * pas de doublon. Le type d'exercice vient de la bibliothèque.
 */
export function seancesProgrammeDebutant(routines, bibliotheque, uid) {
  const deja = new Set((routines || []).map((r) => r.templateId).filter(Boolean));
  const modeDe = (nom) => {
    for (const g of bibliotheque || []) {
      const it = g.items.find((x) => x.name === nom);
      if (it) return it.mode || "muscu";
    }
    return "muscu";
  };
  return PROGRAMME_DEBUTANT_SALLE.filter((p) => !deja.has(p.id)).map((p) => ({
    name: p.name,
    description: p.description,
    color: p.color,
    templateId: p.id,
    programme: true,
    exercises: p.exercises.map((e) => ({
      id: uid(),
      name: e.name,
      mode: modeDe(e.name),
      sets: e.sets,
      reps: e.reps,
      ...(e.repUnit ? { repUnit: e.repUnit } : {}),
      repos: e.repos
    }))
  }));
}

/** Textes de l'offre du programme débutant. */
export const TEXTES_PROGRAMME = {
  prendre: "Prendre le programme débutant du coach",
  detail: "2 séances en salle (Full body A et B) à faire en alternance, prêtes avec séries, répétitions et repos.",
  creerMienne: "Créer ma propre séance",
  ajoute: "Programme ajouté : ta séance du jour est prête.",
  bouton: "Programme débutant du coach"
};
