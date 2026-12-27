/**
 * Constructeur de seances.
 *
 * Portage de EntrainementsTabLegacy (index.html 3904-4001) : les seances
 * types, la saisie d'une seance, la bibliotheque d'exercices et
 * l'historique.
 *
 * C'est l'ecran le plus dense de l'application, et le seul ou le client
 * saisit pendant qu'il s'entraine, entre deux series. D'ou les champs
 * compacts et la charge du jour deja pre-remplie : il ne doit rien avoir a
 * calculer avec une barre chargee a cote de lui.
 *
 * Toute la logique — progression, preparation, bibliotheque — vit dans
 * lib/constructeur-seances.js et y est testee.
 */

import { useEffect, useRef, useState } from "react";
import { COLORS, ESPACE, POLICES } from "../tokens.js";
import { todayISO } from "../lib/dates.js";
import { uid } from "../lib/semaine.js";
import { EXERCISE_LIBRARY, PAIN_ZONES, ROUTINE_COLORS } from "../lib/catalogues.js";
import {
  ajouterDepuisBibliotheque,
  cleExercice,
  DEGRESSIVE_PAR_DEFAUT,
  derniereFois,
  exercicePourProgramme,
  exerciceTape,
  exerciceVide,
  fusionnerExercicesPerso,
  GROUPES_SUPERSET,
  parametresParDefaut,
  preparerSeance,
  remplacerExercice
} from "../lib/constructeur-seances.js";
import { charger, enregistrer } from "../lib/stockage.js";
import { envoyerEvenement, pointageDepuisSeance } from "../lib/synchro-coach.js";
import { CHAMP_RPE } from "../lib/force.js";
import { aDesSeries, avecSeries, estChrono, finaliserSeries, MAX_SERIES, reposDe, reprendreDerniereFois, retirerReprise, seriesDe, serieSuivante, TEXTES_SERIES } from "../lib/series.js";
import { afficherGuide, dureeAuto, progressionSeance, TEXTES_GUIDE } from "../lib/guide-seance.js";
import { enchaineSansRepos, exerciceSuivant, premierAFaire, serieAValider, TEXTES_SEANCE } from "../lib/seance-en-cours.js";
import { seanceDuJour, seancesProgrammeDebutant, TEXTES_DEBUTANT, TEXTES_PROGRAMME } from "../lib/seance-du-jour.js";
import { detailSeanceType, MAX_DERNIERES, MAX_SEANCES_VISIBLES, TEXTES_SEANCES } from "../lib/textes-seances.js";
import { EVENEMENT_INTENTION, prendreIntention } from "../lib/reception-raccourcis.js";
import { completerSeance } from "../lib/dictee-saisie.js";
import { MinuteurRepos, preparerSon } from "../ui/MinuteurRepos.jsx";
import { ChoixRepos } from "../ui/ChoixRepos.jsx";
import { ZoneDictee } from "../ui/Dictee.jsx";
import { BibliothequeExercices } from "../ui/BibliothequeExercices.jsx";
import { BoutonMouvement, FicheExercice } from "../ui/FicheExercice.jsx";
import { Repli, SousPage, TuilesSousPages } from "../ui/SousPage.jsx";
import { Btn, Field, IconBtn, Modal, NumberInput, SectionTitle, TextArea, TextInput } from "../ui/primitives.jsx";
import { Pencil, Plus, Search, X } from "../ui/icones.jsx";
import { ExerciceEnCours } from "./ExerciceEnCours.jsx";
import { Historique } from "./Historique.jsx";
import { PlanSemaine } from "./PlanSemaine.jsx";
import { SeanceDuJour } from "./SeanceDuJour.jsx";

const CLE_EXERCICES_PERSO = "cn_custom_exercises";

/**
 * Seance en cours de saisie, gardee a chaque frappe.
 *
 * Avec la saisie serie par serie, la fenetre de seance reste ouverte toute
 * la duree de l'entrainement. Un telephone qui recharge l'application apres
 * une longue veille (iOS le fait) aurait tout efface. Hors prefixes
 * « coach_ » et « cn_ » expres : un brouillon n'a rien a faire dans la
 * sauvegarde du client.
 */
const CLE_BROUILLON_SEANCE = "brouillon_seance_neiram";

/** Champ compact : la saisie se fait au telephone, entre deux series. */
const champCompact = {
  width: "100%",
  background: COLORS.bgAlt,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  padding: "8px 8px",
  color: COLORS.text,
  fontFamily: "inherit",
  fontSize: 13,
  outline: "none"
};

/** Note sous les champs de technique : elle explique ce qui va etre fait. */
const styleNoteTechnique = {
  fontSize: 12,
  color: COLORS.textFaint,
  fontFamily: POLICES.chiffres,
  margin: "5px 0 0",
  lineHeight: 1.4
};

const styleEtiquette = {
  fontSize: 12,
  color: COLORS.textFaint,
  marginBottom: 3,
  textTransform: "uppercase",
  letterSpacing: 0.4
};

/** Guidage pendant la seance (24 octobre 2026), voir lib/guide-seance.js. */
const styleGuide = {
  background: `${COLORS.gold}10`,
  border: `1px solid ${COLORS.gold}44`,
  borderRadius: 10,
  padding: "10px 12px",
  margin: "0 0 10px"
};
const styleEtapes = { margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5, color: COLORS.text, lineHeight: 1.5 };
const styleBoutonPointille = {
  flex: 1,
  background: "none",
  border: `1px dashed ${COLORS.border}`,
  borderRadius: 9,
  padding: 9,
  color: COLORS.gold,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5
};

/** Exercices personnels : ceux que le client a saisis lui-meme. */
function useExercicesPerso() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const stockes = charger(CLE_EXERCICES_PERSO, []);
    setItems(Array.isArray(stockes) ? stockes : []);
  }, []);

  const retenir = (exercices) =>
    setItems((precedents) => {
      const suivants = fusionnerExercicesPerso(precedents, exercices);
      if (suivants !== precedents) enregistrer(CLE_EXERCICES_PERSO, suivants);
      return suivants;
    });

  const oublier = (nom) =>
    setItems((precedents) => {
      const suivants = precedents.filter((x) => cleExercice(x.name) !== cleExercice(nom));
      enregistrer(CLE_EXERCICES_PERSO, suivants);
      return suivants;
    });

  return { items, retenir, oublier };
}

export function ConstructeurSeances({
  routinesApi,
  sessionsApi,
  profile,
  plOn,
  planSemaine,
  onAssignerJour,
  maxisForce,
  avecSeanceDuJour = true,
  onModifierActivite,
  onRefaireActivite,
  avant,
  tuiles
}) {
  const exercicesPerso = useExercicesPerso();
  const [modaleRoutine, setModaleRoutine] = useState(false);
  const [routineEditee, setRoutineEditee] = useState(null);
  const [modaleSeance, setModaleSeance] = useState(false);
  const [seanceEditee, setSeanceEditee] = useState(null);
  const [bibliothequeOuverte, setBibliothequeOuverte] = useState(false);
  const [exerciceLibre, setExerciceLibre] = useState("");
  const [minuteur, setMinuteur] = useState(null);
  // Ou va l'exercice choisi dans la bibliotheque : la seance en cours, ou
  // le programme de la seance type en cours d'edition.
  const [cibleBibliotheque, setCibleBibliotheque] = useState("seance");
  // Seance en cours : un seul exercice ouvert a la fois.
  const [exerciceOuvert, setExerciceOuvert] = useState(0);
  const [avecRpe, setAvecRpe] = useState(false);
  const [ficheOuverte, setFicheOuverte] = useState(null);
  const [toutesSeances, setToutesSeances] = useState(false);
  const [historiqueOuvert, setHistoriqueOuvert] = useState(false);
  const refSeancesTypes = useRef(null);
  // Etat a l'ouverture : sert a savoir si le client a saisi quelque chose.
  // Une seance rouverte apres un rechargement est comptee comme modifiee.
  const departSeance = useRef(null);
  const departRoutine = useRef(null);

  // Une seance laissee ouverte (application rechargee) se rouvre telle quelle.
  useEffect(() => {
    const brouillon = charger(CLE_BROUILLON_SEANCE, null);
    if (brouillon && Array.isArray(brouillon.exercises)) {
      setSeanceEditee(brouillon);
      setExerciceOuvert(premierAFaire(brouillon.exercises));
      setModaleSeance(true);
    }
  }, []);

  useEffect(() => {
    if (modaleSeance && seanceEditee) enregistrer(CLE_BROUILLON_SEANCE, seanceEditee);
  }, [modaleSeance, seanceEditee]);

  const oublierBrouillon = () => {
    try {
      localStorage.removeItem(CLE_BROUILLON_SEANCE);
    } catch (e) {
      // Stockage indisponible : rien a oublier.
    }
  };

  /**
   * Fermer sans enregistrer. Un geste a cote de la fenetre la fermait sans
   * prevenir. On demande d'abord des que le client a coche une serie ou
   * note quoi que ce soit : le geste retour ferme aussi cette fenetre.
   */
  const fermerSeance = () => {
    const cochees = (seanceEditee?.exercises || []).some((e) => (e.series || []).some((x) => x.fait));
    const modifiee = departSeance.current !== JSON.stringify(seanceEditee);
    if ((cochees || modifiee) && !window.confirm(cochees ? TEXTES_SERIES.quitter : TEXTES_SERIES.quitterNotes)) return;
    oublierBrouillon();
    setMinuteur(null);
    setModaleSeance(false);
  };

  const ouvrirRoutine = (routine) => {
    departRoutine.current = JSON.stringify(routine);
    setRoutineEditee(routine);
    setModaleRoutine(true);
  };
  const nouvelleRoutine = () => ouvrirRoutine({ id: null, name: "", description: "", color: ROUTINE_COLORS[0], exercises: [] });
  const fermerRoutine = () => {
    if (departRoutine.current !== JSON.stringify(routineEditee) && !window.confirm(TEXTES_SERIES.quitterModifs)) return;
    setModaleRoutine(false);
  };

  const enregistrerRoutine = async () => {
    const donnees = { ...routineEditee };
    delete donnees.id;
    // Une seance type qui porte des exercices est programmee : a chaque
    // demarrage, la liste vient du programme (et la charge, de la derniere
    // fois). Sans exercice, elle reprend la derniere seance, comme avant.
    const exercices = (donnees.exercises || []).filter((e) => String(e.name || "").trim());
    if (exercices.length) {
      donnees.exercises = exercices;
      donnees.programme = true;
    } else {
      delete donnees.exercises;
      delete donnees.programme;
    }
    if (routineEditee.id) await routinesApi.update(routineEditee.id, donnees);
    else await routinesApi.add(donnees);
    setModaleRoutine(false);
  };

  // Programme debutant du coach (valide le 22 octobre 2026) : ajoute les
  // seances types manquantes, deja programmees.
  const programmeManquant = seancesProgrammeDebutant(routinesApi.items, EXERCISE_LIBRARY, uid);
  const prendreProgramme = async () => {
    if (programmeManquant.length) await routinesApi.addMany(programmeManquant);
  };

  const supprimerRoutine = async () => {
    if (!routineEditee?.id || !window.confirm(TEXTES_DEBUTANT.confirmerSuppression)) return;
    await routinesApi.remove(routineEditee.id);
    setModaleRoutine(false);
  };

  const modifierExerciceProgramme = (k, correctif) =>
    setRoutineEditee((r) => ({
      ...r,
      exercises: (r.exercises || []).map((e, j) => (j === k ? { ...e, ...correctif } : e))
    }));

  const retirerExerciceProgramme = (k) =>
    setRoutineEditee((r) => ({ ...r, exercises: (r.exercises || []).filter((_, j) => j !== k) }));

  const monterExerciceProgramme = (k) =>
    setRoutineEditee((r) => {
      const liste = [...(r.exercises || [])];
      if (k > 0) [liste[k - 1], liste[k]] = [liste[k], liste[k - 1]];
      return { ...r, exercises: liste };
    });

  const ouvrirBibliotheque = (cible) => {
    setCibleBibliotheque(cible);
    setBibliothequeOuverte(true);
  };

  const voirSeancesTypes = () => {
    if (refSeancesTypes.current) refSeancesTypes.current.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Fait defiler la fenetre jusqu'a un element, une fois l'ecran redessine. */
  const amener = (selecteur, block) =>
    setTimeout(() => {
      const el = document.querySelector(selecteur);
      if (!el || !el.scrollIntoView) return;
      const doux = !window.matchMedia || !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: doux ? "smooth" : "auto", block });
    }, 60);

  /** Ouvre un exercice et l'amene en haut de la fenetre. */
  const ouvrirExercice = (i) => {
    setExerciceOuvert(i);
    amener(`.modal-panel [data-exercice="${i}"]`, "start");
  };

  /** Toute entree dans la fenetre de seance passe par ici. */
  const ouvrirSeance = (seance) => {
    departSeance.current = JSON.stringify(seance);
    setSeanceEditee(seance);
    setExerciceOuvert(premierAFaire(seance.exercises));
    setModaleSeance(true);
  };

  const demarrerSeance = (routine, dateImposee) => {
    const seance = preparerSeance(routine, sessionsApi.items, dateImposee);
    // Heure de demarrage : la duree se calcule seule si le client la laisse vide.
    ouvrirSeance(seance.date === todayISO() ? { ...seance, debutLe: Date.now() } : seance);
  };

  // Raccourci « Lancer ma séance » (lib/raccourcis.js) : la séance du jour
  // (prévue, ou la suivante de la rotation) s'ouvre. Séance déjà faite ou
  // jour de repos : l'onglet s'ouvre sur « Ta séance du jour », sans en
  // lancer une autre. Une séance déjà ouverte (brouillon) reste telle quelle.
  const refRaccourciSeance = useRef(null);
  refRaccourciSeance.current = () => {
    if (!prendreIntention("seance") || modaleSeance || charger(CLE_BROUILLON_SEANCE, null)) return;
    const jour = seanceDuJour(routinesApi.items, sessionsApi.items, planSemaine, todayISO());
    if ((jour.etat === "prevue" || jour.etat === "rotation") && jour.routine) demarrerSeance(jour.routine);
  };
  useEffect(() => {
    refRaccourciSeance.current();
    const surIntention = (e) => e.detail === "seance" && refRaccourciSeance.current();
    window.addEventListener(EVENEMENT_INTENTION, surIntention);
    return () => window.removeEventListener(EVENEMENT_INTENTION, surIntention);
  }, []);

  const modifierSeance = (s) => {
    ouvrirSeance({ ...s, exercises: s.exercises?.length ? s.exercises : [exerciceVide()] });
  };

  const enregistrerSeance = async () => {
    // Un exercice sans nom est une ligne que le client n'a pas remplie :
    // l'enregistrer polluerait son historique.
    const donnees = {
      ...seanceEditee,
      exercises: seanceEditee.exercises.filter((e) => e.name.trim()).map(finaliserSeries)
    };
    delete donnees.id;
    const auto = donnees.date === todayISO() ? dureeAuto(donnees.debutLe) : null;
    if (!String(donnees.durationMin ?? "").trim() && auto) donnees.durationMin = auto;
    delete donnees.debutLe;
    exercicesPerso.retenir(donnees.exercises);
    if (seanceEditee.id) await sessionsApi.update(seanceEditee.id, donnees);
    else {
      await sessionsApi.add(donnees);
      // Client en ligne : la seance part aussi au Journal du coach. Une
      // seance modifiee ensuite ne repart pas (le coach l'a deja recue).
      const maintenant = new Date();
      const pointage = pointageDepuisSeance(profile, donnees, {
        aujourdhui: todayISO(),
        heure: String(maintenant.getHours()).padStart(2, "0") + ":" + String(maintenant.getMinutes()).padStart(2, "0")
      });
      if (pointage) envoyerEvenement(profile, pointage);
    }
    oublierBrouillon();
    setMinuteur(null);
    setModaleSeance(false);
  };

  const modifierExercice = (i, correctif) => {
    const suivants = [...seanceEditee.exercises];
    suivants[i] = { ...suivants[i], ...correctif };
    setSeanceEditee({ ...seanceEditee, exercises: suivants });
  };

  /**
   * Change la technique d'un exercice, en posant ses valeurs de depart.
   *
   * Sans pre-remplissage, cocher « Dégressive » n'affiche rien : le client
   * voit deux champs vides et doit deviner ce qu'on attend. Les valeurs
   * posees sont celles que Coach Neiram programme le plus souvent, et
   * restent modifiables.
   */
  const changerTechnique = (i, technique) => {
    const ex = seanceEditee.exercises[i];
    if (technique === "superset" || technique === "triset" || technique === "circuit") {
      modifierExercice(i, { technique, supersetGroupe: ex.supersetGroupe || GROUPES_SUPERSET[0] });
    } else if (technique && technique !== "degressive") {
      modifierExercice(i, { technique, techniqueParams: { ...parametresParDefaut(technique), ...(ex.technique === technique ? ex.techniqueParams : {}) } });
    } else if (technique === "degressive") {
      modifierExercice(i, {
        technique,
        degressivePaliers: ex.degressivePaliers ?? DEGRESSIVE_PAR_DEFAUT.paliers,
        degressiveBaissePct: ex.degressiveBaissePct ?? DEGRESSIVE_PAR_DEFAUT.baissePct
      });
    } else {
      modifierExercice(i, { technique: "" });
    }
  };

  /** Change une serie ; les champs agreges de l'exercice suivent. */
  const modifierSerie = (i, k, correctif) => {
    const series = seriesDe(seanceEditee.exercises[i]);
    series[k] = { ...series[k], ...correctif };
    modifierExercice(i, avecSeries(series));
  };

  const ajouterSerie = (i) => {
    const series = seriesDe(seanceEditee.exercises[i]);
    if (series.length >= MAX_SERIES) return;
    modifierExercice(i, avecSeries([...series, serieSuivante(series)]));
  };

  const retirerSerie = (i) => {
    const series = seriesDe(seanceEditee.exercises[i]);
    if (series.length <= 1) return;
    modifierExercice(i, avecSeries(series.slice(0, -1)));
  };

  /**
   * Cocher une serie lance le repos et ouvre l'exercice suivant quand il
   * faut : fini, ou enchaine (superset). Dans un tour de superset, pas de
   * repos avant le dernier exercice du groupe : c'est le principe.
   */
  const cocherSerie = (i, k) => {
    const ex = seanceEditee.exercises[i];
    const series = seriesDe(ex);
    const fait = !series[k].fait;
    series[k] = { ...(fait ? series[k] : retirerReprise(series[k])), fait };
    if (fait && !seanceEditee.id) {
      const precedent = derniereFois(sessionsApi.items, ex.name, seanceEditee);
      const avant = precedent ? seriesDe(precedent.exercice)[k] : null;
      series[k] = reprendreDerniereFois(series[k], avant, !["pdc", "warmup"].includes(ex.mode || "muscu"));
    }
    const correctif = avecSeries(series);
    modifierExercice(i, correctif);
    if (!fait) return;
    const apres = seanceEditee.exercises.map((e, j) => (j === i ? { ...e, ...correctif } : e));
    const suivant = exerciceSuivant(apres, i);
    if (suivant !== i) setTimeout(() => ouvrirExercice(suivant), 350);
    else amener("[data-serie-courante]", "center");
    preparerSon();
    if (enchaineSansRepos(apres, i, suivant)) {
      setMinuteur(null);
    } else if (estChrono(ex)) {
      setMinuteur({ chrono: true, debut: Date.now() });
    } else {
      const duree = reposDe(ex);
      setMinuteur({ fin: Date.now() + duree * 1000, duree });
    }
  };

  const ajusterMinuteur = (secondes) =>
    setMinuteur((m) => (m ? { ...m, fin: m.fin + secondes * 1000, duree: Math.max(1, m.duree + secondes) } : m));

  const retirerExercice = (i) => {
    const nom = String(seanceEditee.exercises[i]?.name || "").trim();
    if (nom && typeof window !== "undefined" && !window.confirm(TEXTES_GUIDE.retirer(nom))) return;
    const restants = seanceEditee.exercises.filter((_, k) => k !== i);
    // La seance garde toujours au moins une ligne : un formulaire vide n'a
    // pas d'endroit ou saisir.
    setSeanceEditee({ ...seanceEditee, exercises: restants.length ? restants : [exerciceVide()] });
    setExerciceOuvert(Math.max(0, Math.min(i, restants.length - 1)));
  };

  const ajouterDeLaBibliotheque = (item) => {
    // La recherche ne doit pas filtrer la bibliotheque a sa prochaine ouverture.
    setExerciceLibre("");
    if (typeof cibleBibliotheque === "object" && cibleBibliotheque && "remplacer" in cibleBibliotheque) {
      const k = cibleBibliotheque.remplacer;
      setSeanceEditee({
        ...seanceEditee,
        exercises: seanceEditee.exercises.map((e, j) => (j === k ? remplacerExercice(e, item) : e))
      });
      setCibleBibliotheque("seance");
      setBibliothequeOuverte(false);
      return;
    }
    if (cibleBibliotheque === "routine") {
      setRoutineEditee((r) => ({ ...r, exercises: [...(r.exercises || []), exercicePourProgramme(item)] }));
      setBibliothequeOuverte(false);
      return;
    }
    const exercises = ajouterDepuisBibliotheque(seanceEditee.exercises, item);
    setSeanceEditee({ ...seanceEditee, exercises });
    setBibliothequeOuverte(false);
    ouvrirExercice(exercises.length - 1);
  };

  // Exercice absent de la bibliotheque : range tout de suite dans « Mes
  // exercices » (sans attendre l'enregistrement de la seance) et ajoute a la
  // seance en cours.
  const ajouterExerciceTape = () => {
    const item = exerciceTape(exerciceLibre, exercicesPerso.items);
    if (!item) return;
    exercicesPerso.retenir([{ name: item.name, mode: item.mode || "muscu" }]);
    setExerciceLibre("");
    ajouterDeLaBibliotheque(item);
  };

  const seancesTriees = [...sessionsApi.items].sort((a, b) => b.date.localeCompare(a.date));

  const historique = {
    routines: routinesApi.items,
    onModifier: (x) => (x.activite && onModifierActivite ? onModifierActivite(x) : modifierSeance(x)),
    onRefaire: onRefaireActivite,
    onSupprimer: (x) => sessionsApi.remove(x.id)
  };

  const groupesBibliotheque = [
    ...(exercicesPerso.items.length
      ? [
          {
            group: "Mes exercices",
            custom: true,
            note: "Exercices que tu as saisis toi-même, conservés pour les réutiliser.",
            items: exercicesPerso.items
          }
        ]
      : []),
    ...EXERCISE_LIBRARY.filter((g) => !g.plOnly || plOn)
  ];

  const exercicesSeance = (modaleSeance && seanceEditee?.exercises) || [];
  const rangOuvert = Math.min(exerciceOuvert, Math.max(0, exercicesSeance.length - 1));
  const seanceSansNom = exercicesSeance.length === 1 && !String(exercicesSeance[0].name || "").trim();
  const progression = progressionSeance(exercicesSeance);
  // L'action doree de la barre : la serie a valider, sinon l'exercice
  // suivant (cardio), sinon rien et « Enregistrer » devient l'action. Une
  // seance deja enregistree se modifie : il n'y a rien a valider.
  const actionSerie = (() => {
    const ex = exercicesSeance[rangOuvert];
    if (!ex || seanceEditee.id || seanceSansNom) return null;
    const k = serieAValider(ex);
    if (k >= 0) return { libelle: TEXTES_SEANCE.valider(k + 1), faire: () => cocherSerie(rangOuvert, k) };
    const suivant = exerciceSuivant(exercicesSeance, rangOuvert);
    return suivant !== rangOuvert ? { libelle: TEXTES_SEANCE.suivant, faire: () => ouvrirExercice(suivant) } : null;
  })();

  return (
    <div className="zone-seances">
      {avecSeanceDuJour && (
        <SeanceDuJour
          routines={routinesApi.items}
          sessions={sessionsApi.items}
          plan={planSemaine}
          onDemarrer={(r, date) => demarrerSeance(r, date)}
          onCreer={nouvelleRoutine}
          onVoirSeances={voirSeancesTypes}
          onPrendreProgramme={prendreProgramme}
        />
      )}
      {avant}

      <PlanSemaine
        plan={planSemaine}
        onAssigner={onAssignerJour}
        routines={routinesApi.items}
        sessions={sessionsApi.items}
        onDemarrer={demarrerSeance}
      />

      <section ref={refSeancesTypes} data-mes-seances style={{ marginBottom: ESPACE.entreCartes, scrollMarginTop: 80 }}>
        <SectionTitle tuto="noter-seance">{TEXTES_SEANCES.mesSeances}</SectionTitle>
        {routinesApi.items.length > 0 && (
          <div className="liste-seances">
            {(toutesSeances ? routinesApi.items : routinesApi.items.slice(0, MAX_SEANCES_VISIBLES)).map((r) => (
              <div key={r.id} data-seance-type={r.id} className="ligne-seance">
                <button type="button" className="ligne-principale" onClick={() => demarrerSeance(r)} aria-label={TEXTES_SEANCES.commencer(r.name)}>
                  <span className="pastille" style={{ background: r.color }} />
                  <span className="ligne-textes">
                    <span className="ligne-titre">{r.name}</span>
                    <span className="ligne-detail">{detailSeanceType(r)}</span>
                  </span>
                </button>
                <IconBtn
                  libelle={TEXTES_SEANCES.modifier(r.name)}
                  onClick={() => ouvrirRoutine(r)}
                >
                  <Pencil size={16} />
                </IconBtn>
              </div>
            ))}
          </div>
        )}
        {!toutesSeances && routinesApi.items.length > MAX_SEANCES_VISIBLES && (
          <button type="button" data-toutes-seances className="lien-options" onClick={() => setToutesSeances(true)}>
            {TEXTES_SEANCES.voirToutes(routinesApi.items.length)}
          </button>
        )}
        {routinesApi.items.length === 0 && (
          <p className="texte-doux">
            Crée tes séances types (ex. Haut du corps, Circuit cardio) pour les réutiliser à chaque entraînement.
          </p>
        )}
        <Btn variant="ghost" icon={Plus} onClick={nouvelleRoutine} style={{ width: "100%", marginTop: 12 }}>
          Nouvelle séance type
        </Btn>
        {/* Programme debutant du coach, propose aux clients qui ont deja une
            ou deux seances types a eux mais ne l'ont pas encore pris. */}
        {routinesApi.items.length > 0 && routinesApi.items.length < 3 && programmeManquant.length === 2 && (
          <Btn variant="ghost" icon={Plus} style={{ width: "100%", marginTop: 10 }} onClick={prendreProgramme}>
            {TEXTES_PROGRAMME.bouton}
          </Btn>
        )}
      </section>

      <section data-dernieres-seances style={{ marginBottom: ESPACE.entreCartes }}>
        <SectionTitle tuto="autres-sports">{TEXTES_SEANCES.dernieres}</SectionTitle>
        {seancesTriees.length === 0 ? (
          <p className="texte-doux">{TEXTES_SEANCES.aucune}</p>
        ) : (
          <Historique {...historique} seances={seancesTriees.slice(0, MAX_DERNIERES)} />
        )}
        {seancesTriees.length > MAX_DERNIERES && (
          <button type="button" data-tout-historique className="lien-options" onClick={() => setHistoriqueOuvert(true)}>
            {TEXTES_SEANCES.toutHistorique(seancesTriees.length)}
          </button>
        )}
      </section>

      <TuilesSousPages titre={TEXTES_SEANCES.explorer} tuiles={tuiles || []} />
      <SousPage open={historiqueOuvert} onClose={() => setHistoriqueOuvert(false)} titre="Historique des séances">
        <Historique {...historique} seances={seancesTriees} />
      </SousPage>

      <Modal
        open={modaleRoutine}
        onClose={fermerRoutine}
        title={routineEditee?.id ? "Modifier" : "Nouvelle séance type"}
      >
        {routineEditee && (
          <div>
            <Field label="Nom">
              <TextInput
                placeholder="Haut du corps, Circuit cardio..."
                value={routineEditee.name}
                onChange={(e) => setRoutineEditee({ ...routineEditee, name: e.target.value })}
              />
            </Field>
            <Field label="Description">
              <TextInput
                placeholder="Pecs / Dos..."
                value={routineEditee.description}
                onChange={(e) => setRoutineEditee({ ...routineEditee, description: e.target.value })}
              />
            </Field>
            <Field label="Couleur">
              <div style={{ display: "flex", gap: 8 }}>
                {ROUTINE_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setRoutineEditee({ ...routineEditee, color: c })}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      background: c,
                      border: routineEditee.color === c ? `2px solid ${COLORS.text}` : "2px solid transparent",
                      cursor: "pointer"
                    }}
                  />
                ))}
              </div>
            </Field>
            <Field label={TEXTES_DEBUTANT.exercicesRoutine}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(routineEditee.exercises || []).length === 0 && (
                  <p style={{ ...styleNoteTechnique, marginTop: 0 }}>{TEXTES_DEBUTANT.routineSansExercice}</p>
                )}
                {(routineEditee.exercises || []).map((ex, k) => (
                  <div
                    key={ex.id || k}
                    style={{
                      background: COLORS.bgAlt,
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: 10,
                      padding: 8
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontFamily: POLICES.chiffres, fontSize: 12, color: COLORS.textFaint, width: 16 }}>
                        {k + 1}
                      </span>
                      <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: COLORS.text, minWidth: 0 }}>
                        {ex.name}
                      </span>
                      {k > 0 && (
                        <button
                          aria-label={TEXTES_DEBUTANT.monter}
                          onClick={() => monterExerciceProgramme(k)}
                          style={{ background: "none", border: "none", color: COLORS.textFaint, cursor: "pointer", fontSize: 14 }}
                        >
                          ↑
                        </button>
                      )}
                      <button
                        aria-label={TEXTES_DEBUTANT.retirer}
                        onClick={() => retirerExerciceProgramme(k)}
                        style={{ background: "none", border: "none", color: COLORS.textFaint, cursor: "pointer", display: "flex" }}
                      >
                        <X size={15} />
                      </button>
                    </div>
                    {(ex.mode || "muscu") !== "cardio" && (
                      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 6, paddingLeft: 22 }}>
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label="Séries"
                          value={ex.sets ?? ""}
                          onChange={(e) => modifierExerciceProgramme(k, { sets: e.target.value })}
                          style={{ ...champCompact, width: 48, textAlign: "center" }}
                        />
                        <span style={{ fontSize: 12, color: COLORS.textMuted }}>{TEXTES_DEBUTANT.seriesReps}</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label={(ex.repUnit || "reps") === "sec" ? "Secondes" : "Répétitions"}
                          value={ex.reps ?? ""}
                          onChange={(e) => modifierExerciceProgramme(k, { reps: e.target.value })}
                          style={{ ...champCompact, width: 48, textAlign: "center" }}
                        />
                        <span style={{ fontSize: 12, color: COLORS.textMuted, flex: 1 }}>
                          {(ex.repUnit || "reps") === "sec" ? "s" : "reps"}
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ ...styleEtiquette, marginBottom: 0 }}>{TEXTES_SERIES.repos}</span>
                          <ChoixRepos ex={ex} onChange={(c) => modifierExerciceProgramme(k, c)} largeur={124} />
                        </span>
                      </div>
                    )}
                    <BoutonMouvement nom={ex.name} onVoir={setFicheOuverte} style={{ margin: "8px 0 0 22px" }} />
                    <input
                      aria-label={TEXTES_DEBUTANT.consigne}
                      placeholder={TEXTES_DEBUTANT.exempleConsigne}
                      maxLength={140}
                      value={ex.consigne ?? ""}
                      onChange={(e) => modifierExerciceProgramme(k, { consigne: e.target.value })}
                      style={{ ...champCompact, marginTop: 6, marginLeft: 22, width: "calc(100% - 22px)" }}
                    />
                  </div>
                ))}
                <button onClick={() => ouvrirBibliotheque("routine")} style={styleBoutonPointille}>
                  <Plus size={14} /> {TEXTES_DEBUTANT.ajouterExercice}
                </button>
              </div>
            </Field>
            <Btn onClick={enregistrerRoutine} style={{ width: "100%", marginTop: 8 }}>
              Enregistrer
            </Btn>
            {routineEditee.id && (
              <button
                onClick={supprimerRoutine}
                style={{
                  width: "100%",
                  marginTop: 10,
                  background: "none",
                  border: "none",
                  color: COLORS.bad,
                  fontSize: 12.5,
                  cursor: "pointer",
                  padding: 8
                }}
              >
                {TEXTES_DEBUTANT.supprimerRoutine}
              </button>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={modaleSeance}
        onClose={fermerSeance}
        title={routinesApi.items.find((r) => r.id === seanceEditee?.routineId)?.name || "Séance"}
      >
        {seanceEditee && (
          <div>
              {afficherGuide(sessionsApi.items.length) && (
                <div data-guide-seance style={styleGuide}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.gold }}>{TEXTES_GUIDE.titre}</div>
                  <ol style={styleEtapes}>
                    {TEXTES_GUIDE.etapes.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ol>
                </div>
              )}
              <div className="exos">
                {seanceEditee.exercises.map((ex, i) => (
                  <ExerciceEnCours
                    key={ex.id}
                    ex={ex}
                    i={i}
                    total={seanceEditee.exercises.length}
                    ouvert={i === rangOuvert}
                    onOuvrir={() => ouvrirExercice(i)}
                    modifier={(c) => modifierExercice(i, c)}
                    modifierSerie={(k, c) => modifierSerie(i, k, c)}
                    cocherSerie={(k) => cocherSerie(i, k)}
                    ajouterSerie={() => ajouterSerie(i)}
                    retirerSerie={() => retirerSerie(i)}
                    retirer={() => retirerExercice(i)}
                    remplacer={() => ouvrirBibliotheque({ remplacer: i })}
                    changerTechnique={(t) => changerTechnique(i, t)}
                    precedent={aDesSeries(ex) ? derniereFois(sessionsApi.items, ex.name, seanceEditee) : null}
                    maxisForce={maxisForce}
                    onVoir={setFicheOuverte}
                    avecRpe={avecRpe}
                    onRpe={() => setAvecRpe(true)}
                  />
                ))}
              </div>

              <Repli titre={TEXTES_SEANCE.ajouter} detail={TEXTES_SEANCE.ajouterDetail} attribut="ajouter-exercice" ouvertParDefaut={seanceSansNom}>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => {
                    const exercises = [...seanceEditee.exercises, exerciceVide()];
                    setSeanceEditee({ ...seanceEditee, exercises });
                    ouvrirExercice(exercises.length - 1);
                  }}
                  style={styleBoutonPointille}
                >
                  <Plus size={14} /> Exercice libre
                </button>
                <button onClick={() => ouvrirBibliotheque("seance")} style={styleBoutonPointille}>
                  <Search size={14} /> {TEXTES_DEBUTANT.ajouterExercice}
                </button>
              </div>
              <div style={{ marginTop: 10 }}>
                <ZoneDictee
                  type="seance"
                  exercicesPerso={exercicesPerso.items}
                  onResultat={(dictee) => setSeanceEditee((sx) => completerSeance(sx, dictee))}
                />
              </div>
              </Repli>

            <Repli titre={TEXTES_SEANCE.details} detail={TEXTES_SEANCE.detailsDetail} attribut="fin-seance" ouvertParDefaut={!!seanceEditee.id}>
            <Field label="Date">
              <TextInput
                type="date"
                value={seanceEditee.date}
                onChange={(e) => setSeanceEditee({ ...seanceEditee, date: e.target.value })}
              />
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Field label="Durée (min)">
                <NumberInput
                  placeholder={seanceEditee.debutLe ? TEXTES_GUIDE.dureeAuto(dureeAuto(seanceEditee.debutLe)) : undefined}
                  value={seanceEditee.durationMin}
                  onChange={(e) => setSeanceEditee({ ...seanceEditee, durationMin: e.target.value })}
                />
              </Field>
              <Field label="RPE (1-10)">
                <NumberInput
                  {...CHAMP_RPE}
                  value={seanceEditee.rpe}
                  onChange={(e) => setSeanceEditee({ ...seanceEditee, rpe: e.target.value })}
                />
              </Field>
            </div>

            <div style={{ border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: 11, marginBottom: 12 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: (seanceEditee.pains || []).length ? 9 : 0
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: COLORS.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: 0.5
                  }}
                >
                  Douleurs ressenties
                </span>
                <button
                  onClick={() =>
                    setSeanceEditee({
                      ...seanceEditee,
                      pains: [...(seanceEditee.pains || []), { id: uid(), zone: PAIN_ZONES[0], level: 3, note: "" }]
                    })
                  }
                  style={{
                    background: "none",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 8,
                    padding: "4px 10px",
                    color: COLORS.gold,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  + ajouter
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(seanceEditee.pains || []).map((pn, pi) => (
                  <div
                    key={pn.id}
                    style={{ display: "grid", gridTemplateColumns: "1fr 74px 26px", gap: 6, alignItems: "center" }}
                  >
                    <select
                      value={pn.zone}
                      onChange={(e) =>
                        setSeanceEditee({
                          ...seanceEditee,
                          pains: seanceEditee.pains.map((x, k) =>
                            k === pi ? { ...x, zone: e.target.value } : x
                          )
                        })
                      }
                      style={{ ...champCompact, padding: "8px 4px" }}
                    >
                      {PAIN_ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      placeholder="/10"
                      value={pn.level}
                      onChange={(e) =>
                        setSeanceEditee({
                          ...seanceEditee,
                          pains: seanceEditee.pains.map((x, k) =>
                            k === pi ? { ...x, level: e.target.value } : x
                          )
                        })
                      }
                      style={{ ...champCompact, textAlign: "center" }}
                    />
                    <button
                      onClick={() =>
                        setSeanceEditee({
                          ...seanceEditee,
                          pains: seanceEditee.pains.filter((_, k) => k !== pi)
                        })
                      }
                      style={{
                        background: "none",
                        border: "none",
                        color: COLORS.textFaint,
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "center"
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>

              {!(seanceEditee.pains || []).length && (
                <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 0" }}>
                  Aucune douleur signalée. Ajoute une zone si quelque chose a gêné pendant la séance.
                </p>
              )}
            </div>

            {plOn && (
              <button
                onClick={() => setSeanceEditee({ ...seanceEditee, deload: !seanceEditee.deload })}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  width: "100%",
                  background: seanceEditee.deload ? `${COLORS.gold}14` : "none",
                  border: `1px solid ${seanceEditee.deload ? COLORS.gold : COLORS.border}`,
                  borderRadius: 9,
                  padding: "9px 11px",
                  color: seanceEditee.deload ? COLORS.gold : COLORS.textMuted,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  marginBottom: 12
                }}
              >
                <span style={{ fontFamily: POLICES.chiffres }}>{seanceEditee.deload ? "■" : "□"}</span>
                Semaine de déload
              </button>
            )}

            <Field label="Notes">
              <TextArea
                value={seanceEditee.notes}
                onChange={(e) => setSeanceEditee({ ...seanceEditee, notes: e.target.value })}
              />
            </Field>

            </Repli>

            {/* Barre collee en bas : valider la serie au pouce, le repos au
                meme endroit, et « Enregistrer » toujours a portee. Une seule
                action doree a la fois : valider, puis enregistrer. */}
            <div data-barre-enregistrer className="barre-seance">
              {minuteur && (
                <MinuteurRepos
                  integre
                  chrono={!!minuteur.chrono}
                  debut={minuteur.debut}
                  fin={minuteur.fin}
                  duree={minuteur.duree}
                  onAjuster={ajusterMinuteur}
                  onFermer={() => setMinuteur(null)}
                />
              )}
              {progression.total > 0 && (
                <>
                  <div data-progression-seance className="barre-texte">
                    {TEXTES_GUIDE.progression(progression.faites, progression.total)}
                  </div>
                  <div className="barre-avancement">
                    <div style={{ width: `${Math.round((progression.faites / progression.total) * 100)}%` }} />
                  </div>
                </>
              )}
              <div className="barre-boutons">
                <Btn variant={actionSerie ? "ghost" : "primary"} onClick={enregistrerSeance} style={{ flex: 1 }}>
                  Enregistrer la séance
                </Btn>
                {actionSerie && (
                  <Btn onClick={actionSerie.faire} style={{ flex: 1.3 }}>
                    {actionSerie.libelle}
                  </Btn>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <BibliothequeExercices
        open={bibliothequeOuverte}
        onClose={() => setBibliothequeOuverte(false)}
        groupes={groupesBibliotheque}
        recherche={exerciceLibre}
        onRecherche={setExerciceLibre}
        onChoisir={ajouterDeLaBibliotheque}
        onCreer={ajouterExerciceTape}
        onOublier={exercicesPerso.oublier}
        onVoir={setFicheOuverte}
      />

      <FicheExercice nom={ficheOuverte} onFermer={() => setFicheOuverte(null)} />
    </div>
  );
}
