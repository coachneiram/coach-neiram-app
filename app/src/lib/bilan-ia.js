/**
 * Les consignes envoyees au modele pour rediger un bilan.
 *
 * Portage fidele de callBilanAPI et callBilanMensuelAPI (index.html 1090).
 *
 * Ces textes sont le coeur du produit : c'est ce qui fait qu'un bilan
 * ressemble a un coach et pas a un tableau de chiffres. Ils sont donc
 * repris MOT POUR MOT, y compris les consignes conditionnelles — semaine
 * declaree difficile, creneaux manques, douleurs signalees. Chacune existe
 * parce qu'un bilan sans elle disait quelque chose de faux ou de blessant.
 *
 * En particulier, ne jamais retirer :
 *   - la consigne sur les douleurs (aucun diagnostic, renvoi au medecin) ;
 *   - celle sur les creneaux manques (traiter la cause, sans culpabiliser) ;
 *   - celle sur la semaine difficile (valoriser d'avoir tenu, ne pas charger).
 *
 * SEUL AJOUT AU TEXTE D'ORIGINE (24/10/2026, repris de l'app Neiram) : la
 * regle des preuves (lib/preuves.js, REGLE_PREUVES), placee juste avant le
 * format de reponse. Les tests de parite comparent tout le reste a
 * index.html mot pour mot.
 */

import { fmtDateLong, parseISO } from "./dates.js";
import { fmtL } from "./score-jour.js";
import { libelleAllergene } from "./allergenes.js";
import { REGLE_PREUVES } from "./preuves.js";
// Les deux axes en une phrase : sans cela, un client vegetalien en
// hyperproteine serait decrit a l'IA comme « vegetalien » tout court, et
// elle proposerait des repas qui ratent la moitie de son objectif.
import { resumeRegime } from "./regimes.js";
import { GOALS } from "./nutrition.js";
import { genererTexte } from "./ia.js";
import { photosCorpsPermises } from "./consentement.js";
import { conseilsAlimentairesSurs, lireContraintes } from "./consigne-coach.js";
import { creneauxManques, texteCreneaux, texteProgramme } from "./resumes-bilan.js";

/** « septembre 2026 », pour l'en-tete du bilan mensuel. */
export const moisLong = (cleMois) =>
  parseISO(cleMois + "-01").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

/** Regime et allergies, ajoutes a la ligne PROFIL quand ils existent. */
export function ligneRegime(profile) {
  const parts = [];
  const regime = resumeRegime(profile);
  if (regime) parts.push("régime = " + regime);
  const alg = (profile && profile.allergies) || [];
  if (alg.length) {
    parts.push(
      "allergies/intolérances = " + alg.map(libelleAllergene).join(", ")
    );
  }
  return parts.length ? ", " + parts.join(", ") : "";
}

/**
 * Regle alimentaire des bilans.
 *
 * Allergies illisibles ou absentes du profil : les bilans ne proposent
 * aucun aliment precis (meme regle que le Coach IA, voir
 * consigne-coach.js). Sinon, la phrase d'origine, inchangee.
 */
export function regleAlimentaire(profile) {
  return conseilsAlimentairesSurs(lireContraintes(profile))
    ? "Toute suggestion alimentaire doit respecter le régime et les allergies/intolérances indiqués."
    : "Les allergies et intolérances du client ne sont pas connues de façon fiable : ne propose aucun aliment, repas ni recette précis ; invite-le plutôt à compléter ses allergies dans son profil.";
}

/** Les chiffres d'une semaine, mis en phrases pour le modele. */
function chiffresSemaine(s, profile) {
  if (!s) return "non disponible";
  return [
    // Programme et creneaux : lus par resumes-bilan.js (audit P0-2). Les
    // noms lus ici autrefois (planned, done, honored) n'existaient pas
    // dans les resumes produits par bilan.js : ces deux lignes etaient
    // toujours vides.
    "Séances : " +
      s.workoutsCount +
      (texteProgramme(s.planSummary) ? " (programme : " + texteProgramme(s.planSummary) + ")" : "") +
      (s.deloadCount ? ", dont " + s.deloadCount + " en déload" : ""),
    s.planSummary === null || s.planSummary === undefined
      ? "Programme de la semaine : aucun programme planifié (aucune séance ne compte comme manquée)"
      : null,
    texteCreneaux(s.slotSummary) ? "Créneaux du profil : " + texteCreneaux(s.slotSummary) : null,
    s.hardWeek
      ? "Semaine déclarée difficile par le client (motif : " +
        (s.hardWeekReason || "non précisé") +
        "), programme basculé en format maintien 15-20 min" +
        (s.maintenanceCount
          ? ", " + s.maintenanceCount + " séance(s) maintien réalisée(s)"
          : ", aucune séance maintien réalisée")
      : null,
    s.painLines && s.painLines.length ? "Douleurs signalées : " + s.painLines.join(" ; ") : null,
    `Sommeil moyen : ${s.avgSleepH ?? "—"} h${s.avgSleepQuality != null ? `, qualité ${s.avgSleepQuality}/5` : ""}`,
    s.avgEnergy != null ? `Énergie ${s.avgEnergy}/5, stress ${s.avgStress ?? "—"}/10` : null,
    s.avgWaterMl != null
      ? `Hydratation moyenne : ${fmtL(s.avgWaterMl)}/jour (objectif ${profile.targetWaterL || 2} L)`
      : null,
    s.avgSteps != null
      ? `Pas quotidiens moyens : ${Math.round(s.avgSteps).toLocaleString("fr-FR")} (objectif ${(
          profile.targetSteps || 8e3
        ).toLocaleString("fr-FR")})`
      : null,
    // Contrat en cours : absent tant que le client ne l'a pas renseigne.
    s.contrat ? `Contrat : ${s.contrat.ligne}` : null,
    // Serie de semaines tenues (trophees) : absente des bilans anterieurs.
    s.weeklyStreak != null
      ? `Série : ${s.weeklyStreak} semaine(s) d'affilée avec l'objectif de séances tenu (record ${s.weeklyStreakBest ?? s.weeklyStreak})`
      : null,
    // Absentes tant que le client ne compte pas ses portions : le prompt
    // reste alors identique a celui de l'application d'origine.
    s.avgFruitsVeg != null
      ? `Fruits et légumes : ${s.avgFruitsVeg} portions/jour en moyenne (repère : 5)`
      : null,
    s.avgProteinPortions != null
      ? `Portions de protéines : ${s.avgProteinPortions}/jour en moyenne (repère : 3, une par repas)`
      : null,
    `Calories moyennes : ${s.avgCalories ?? "—"} kcal (jours suivis ${s.loggedDaysCount}/7)`,
    `Macros : P${s.avgProtein ?? "—"} G${s.avgCarbs ?? "—"} L${s.avgFat ?? "—"}`,
    `Poids : ${s.latestWeight ?? "—"} kg${
      s.weightDelta != null ? ` (${s.weightDelta > 0 ? "+" : ""}${s.weightDelta} sur la semaine)` : ""
    }`,
    s.latestFatPct != null
      ? `Masse grasse : ${s.latestFatPct}%${
          s.fatPctDelta != null ? ` (${s.fatPctDelta > 0 ? "+" : ""}${s.fatPctDelta})` : ""
        }`
      : null,
    s.latestMuscle != null
      ? `Muscle : ${s.latestMuscle}kg${
          s.muscleDelta != null ? ` (${s.muscleDelta > 0 ? "+" : ""}${s.muscleDelta})` : ""
        }`
      : null
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Un jeu de photos contient-il vraiment une photo ?
 *
 * ─────────────────────────────────────────────────────────────────────
 * POURQUOI CETTE QUESTION NE SE REPOND PAS PAR « thisPhotos && lastPhotos »
 * ─────────────────────────────────────────────────────────────────────
 *
 * `photos` vaut par defaut `{}` — un objet, donc VRAI — meme quand le
 * client n'a photographie rien du tout cette semaine. Le controle
 * `thisPhotos && lastPhotos` disait donc au modele que des photos des
 * DEUX semaines etaient jointes des que l'objet existait, sans jamais
 * verifier qu'il contenait une seule photo.
 *
 * Consequence reelle, sur un bilan de client : la semaine sans photo
 * recevait quand meme la consigne « compare l'aspect visuel entre les
 * deux semaines », et le modele s'executait — en decrivant un
 * « raffermissement » sur une photo qui n'existait pas. Ni le client ni
 * le coach ne pouvaient le voir avant l'envoi : le bilan rendu ne
 * montre les photos que si `photos` (l'objet COURANT, pas celui du
 * prompt) en contient une — voir construireBilanHTML.
 */
const auMoinsUnePhoto = (photos) => Boolean(photos && (photos.face || photos.profil || photos.dos));

export function promptBilanHebdo({ weekStats, lastWeekStats, profile, lastActionsText, thisPhotos, lastPhotos }) {
  const goalLabel = GOALS.find((g) => g.id === profile.goal)?.label || "non défini";
  return `Tu es un coach sportif et nutrition qui rédige un bilan hebdomadaire structuré, factuel et direct pour un(e) client(e), à partir de ses données réelles.

PROFIL : objectif = ${goalLabel}${profile.targetWeightKg ? `, poids objectif = ${profile.targetWeightKg}kg` : ""}${ligneRegime(profile)}
SEMAINE ANALYSÉE : du ${fmtDateLong(weekStats.start)} au ${fmtDateLong(weekStats.end)}

DONNÉES CETTE SEMAINE :
${chiffresSemaine(weekStats, profile)}

DONNÉES SEMAINE PRÉCÉDENTE (pour comparaison) :
${chiffresSemaine(lastWeekStats, profile)}

${
  weekStats.hardWeek
    ? "Le client a déclaré cette semaine comme difficile et basculé en format maintien : n'augmente ni le volume ni les charges, valorise explicitement le fait d'avoir tenu le créneau plutôt que d'avoir tout arrêté, et propose une reprise progressive la semaine suivante.\n"
    : ""
}${
    creneauxManques(weekStats.slotSummary)
      ? "Des créneaux ont été manqués : traite la cause (organisation, fatigue, négociation du créneau) dans A_CORRIGER, sans culpabiliser le client.\n"
      : ""
  }${
    weekStats.painLines && weekStats.painLines.length
      ? "Des douleurs ont été signalées cette semaine : mentionne-les explicitement dans VIGILANCE, propose une adaptation de charge ou de mouvement, et rappelle de consulter un professionnel de santé si la douleur persiste ou s'aggrave. Ne pose aucun diagnostic.\n"
      : ""
  }
NOTES DU CLIENT CETTE SEMAINE (séances d'entraînement, sommeil, stress — à prendre en compte dans l'analyse et les conseils) :
Séances : ${weekStats.sessionNotes && weekStats.sessionNotes.length ? weekStats.sessionNotes.join(" | ") : "aucune note"}
Sommeil/stress : ${weekStats.dayNotes && weekStats.dayNotes.length ? weekStats.dayNotes.join(" | ") : "aucune note"}

ACTIONS RECOMMANDÉES LA SEMAINE DERNIÈRE (évalue si elles ont été suivies, à partir des données ci-dessus) :
${lastActionsText || "aucune"}
${
  auMoinsUnePhoto(thisPhotos) && auMoinsUnePhoto(lastPhotos)
    ? "\nDes photos de progression de cette semaine et de la semaine précédente sont jointes (face, profil, dos selon disponibilité) — compare brièvement l'aspect visuel dans la section ÉVOLUTION, avec prudence (conditions de prise non garanties identiques)."
    : ""
}

${regleAlimentaire(profile)}

${REGLE_PREUVES}

Réponds UNIQUEMENT dans ce format exact, texte simple sans markdown (remplace les <...>, omets une section si elle n'a rien de pertinent sauf RÉSUMÉ, ÉVOLUTION et ACTIONS qui sont obligatoires) :

RÉSUMÉ:
<2 à 3 phrases résumant la semaine>

ÉVOLUTION:
<paragraphe comparant les chiffres clés à la semaine précédente si disponible>

POINTS_FORTS:
- <point positif>

VIGILANCE:
- <point à surveiller>

A_CORRIGER:
- <point à corriger>

ACTIONS:
1. <action concrète pour la semaine prochaine>
2. <action concrète>`;
}

/** Les photos jointes au bilan, etiquetees pour que le modele s'y retrouve. */
export function imagesDuBilan(thisPhotos, lastPhotos) {
  const images = [];
  const ajouter = (photoObj, prefixe) => {
    if (!photoObj) return;
    ["face", "profil", "dos"].forEach((k) => {
      if (photoObj[k]) images.push({ label: `${prefixe} — ${k} :`, dataUrl: photoObj[k] });
    });
  };
  ajouter(thisPhotos, "Photo de cette semaine");
  ajouter(lastPhotos, "Photo de la semaine précédente");
  return images;
}

/**
 * Bilan de la semaine.
 *
 * Les photos du corps ne partent que si le client a coche leur case
 * (lib/consentement.js), et seulement quand il y en a pour les DEUX
 * semaines : sans comparaison possible, le modele n'en fait rien et elles
 * quitteraient le telephone pour rien. Le choix est lu apres la reponse a
 * l'ecran d'accord, qui peut s'ouvrir a cet instant.
 */
export function genererBilanHebdo(args) {
  return genererTexte({
    preparer: () => {
      const jointes = photosCorpsPermises() && auMoinsUnePhoto(args.thisPhotos) && auMoinsUnePhoto(args.lastPhotos);
      const { thisPhotos, lastPhotos } = jointes ? args : {};
      return {
        prompt: promptBilanHebdo({ ...args, thisPhotos, lastPhotos }),
        images: imagesDuBilan(thisPhotos, lastPhotos)
      };
    },
    maxTokens: 1800
  });
}

/** Les chiffres d'un mois. */
function chiffresMois(s, profile) {
  if (!s || !s.hasAnyData) return "non disponible";
  return [
    `Séances : ${s.workoutsCount} (${s.workoutsPerWeek ?? "—"}/semaine)`,
    `Sommeil moyen : ${s.avgSleepH ?? "—"} h${s.avgSleepQuality != null ? `, qualité ${s.avgSleepQuality}/5` : ""}`,
    s.avgEnergy != null ? `Énergie ${s.avgEnergy}/5, stress ${s.avgStress ?? "—"}/10` : null,
    s.avgWaterMl != null
      ? `Hydratation moyenne : ${fmtL(s.avgWaterMl)}/jour (objectif ${profile.targetWaterL || 2} L)`
      : null,
    s.avgSteps != null
      ? `Pas quotidiens moyens : ${Math.round(s.avgSteps).toLocaleString("fr-FR")} (objectif ${(
          profile.targetSteps || 8e3
        ).toLocaleString("fr-FR")})`
      : null,
    `Calories moyennes : ${s.avgCalories ?? "—"} kcal (jours suivis ${s.loggedDaysCount})`,
    `Macros moyennes : P${s.avgProtein ?? "—"} G${s.avgCarbs ?? "—"} L${s.avgFat ?? "—"}`,
    `Poids : ${s.latestWeight ?? "—"} kg${
      s.weightDelta != null ? ` (${s.weightDelta > 0 ? "+" : ""}${s.weightDelta} sur le mois)` : ""
    }`,
    s.latestFatPct != null
      ? `Masse grasse : ${s.latestFatPct}%${
          s.fatPctDelta != null ? ` (${s.fatPctDelta > 0 ? "+" : ""}${s.fatPctDelta})` : ""
        }`
      : null,
    s.latestMuscle != null
      ? `Muscle : ${s.latestMuscle}kg${
          s.muscleDelta != null ? ` (${s.muscleDelta > 0 ? "+" : ""}${s.muscleDelta})` : ""
        }`
      : null
  ]
    .filter(Boolean)
    .join("\n");
}

export function promptBilanMensuel({ monthStats, prevMonthStats, profile, lastActionsText }) {
  const goalLabel = GOALS.find((g) => g.id === profile.goal)?.label || "non défini";
  const mensurations = monthStats.measureDeltas.length
    ? monthStats.measureDeltas
        .map(
          (m) =>
            `${m.label} : ${m.base != null ? m.base + " → " : ""}${m.latest} cm${
              m.delta != null ? ` (${m.delta > 0 ? "+" : ""}${m.delta})` : ""
            }`
        )
        .join("\n")
    : "aucune prise de mensurations ce mois-ci";

  return `Tu es un coach sportif et nutrition qui rédige un BILAN MENSUEL structuré, factuel et direct pour un(e) client(e), à partir de ses données réelles. Prends de la hauteur : tendances de fond du mois, pas le détail jour par jour.

PROFIL : objectif = ${goalLabel}${profile.targetWeightKg ? `, poids objectif = ${profile.targetWeightKg}kg` : ""}${ligneRegime(profile)}
MOIS ANALYSÉ : ${moisLong(monthStats.monthKey)} (du ${fmtDateLong(monthStats.start)} au ${fmtDateLong(monthStats.end)})

DONNÉES DU MOIS :
${chiffresMois(monthStats, profile)}

MENSURATIONS (début de période → dernière prise) :
${mensurations}

MOIS PRÉCÉDENT (pour comparaison) :
${chiffresMois(prevMonthStats, profile)}

ACTIONS RECOMMANDÉES AU DERNIER BILAN MENSUEL (évalue si elles ont été suivies) :
${lastActionsText || "aucune"}

${regleAlimentaire(profile)}

${REGLE_PREUVES}

Réponds UNIQUEMENT dans ce format exact, texte simple sans markdown (remplace les <...>, omets une section si rien de pertinent sauf RÉSUMÉ, ÉVOLUTION et ACTIONS qui sont obligatoires) :

RÉSUMÉ:
<2 à 3 phrases résumant le mois>

ÉVOLUTION:
<paragraphe comparant les chiffres clés au mois précédent, mensurations comprises>

POINTS_FORTS:
- <point positif>

VIGILANCE:
- <point à surveiller>

A_CORRIGER:
- <point à corriger>

ACTIONS:
1. <action concrète pour le mois prochain>
2. <action concrète>`;
}

export function genererBilanMensuel(args) {
  return genererTexte({ prompt: promptBilanMensuel(args), maxTokens: 1800 });
}

/** Les actions du bilan precedent, numerotees pour le modele. */
export function actionsPrecedentes(bilan) {
  const actions = bilan?.sections?.actions;
  return actions?.length ? actions.map((a, i) => `${i + 1}. ${a}`).join("\n") : null;
}
