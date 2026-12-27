/**
 * Application Coach Neiram.
 *
 * C'est ici que les ecrans migres rencontrent les vraies donnees du
 * client. Tout le reste ne servait a rien tant que ce branchement
 * n'existait pas.
 *
 * Point capital : cette application lit le MEME stockage que la version
 * actuelle, avec les memes cles. Un client qui bascule retrouve ses
 * donnees telles quelles, et peut revenir en arriere sans rien perdre.
 * C'est ce qui rend la bascule reversible, et c'est verifie par
 * tests/stockage-compat.test.mjs.
 */

import { Tutos } from "./ui/Tutos.jsx";
import { EcranConsentementIa } from "./ui/EcranConsentementIa.jsx";
import { DELAI_TUTO_MS, initialiserTutos, marquerTutoVu, tutoAProposer, tutoPrincipal } from "./lib/tutos.js";
import { EVENEMENT_TUTO } from "./ui/ouvrir-tuto.js";
import { reparerCollection } from "./lib/reparer-donnees.js";
import { FiletEcran } from "./ui/FiletErreur.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { COLORS } from "./tokens.js";
import { todayISO } from "./lib/dates.js";
import { cleMoisPrecedent, dayIdOf, getMonthKey, getWeekKey, uid } from "./lib/semaine.js";
import { addDays } from "./lib/dates.js";
import { CLES_ANNEXES, STORAGE_KEYS, charger, enregistrer, surEchecEcriture } from "./lib/stockage.js";
import { collectionApi, journalDuJourApi } from "./lib/collections.js";
import { computeTargets } from "./lib/nutrition.js";
import { bilanHebdomadaire } from "./lib/bilan.js";
import { bilanMensuel } from "./lib/bilan-mensuel.js";
import { partagerBilan } from "./lib/bilan-html.js";
import { actionsPrecedentes, genererBilanHebdo, genererBilanMensuel } from "./lib/bilan-ia.js";
import { lireBilan } from "./lib/rapport.js";
import { messageErreur } from "./lib/ia.js";
import { redimensionnerPhoto } from "./lib/images.js";
import {
  PERIODE_VERIFICATION_MS,
  CLE_BILAN_ENVOYE,
  marquerBilanEnvoye,
  verifierRappelDimanche
} from "./lib/rappel-dimanche.js";
import {
  verifierRappelCreneau,
  totauxPourRappel,
  verifierRappelHydratation,
  verifierRappelNutrition
} from "./lib/moteur-rappels.js";
import { verifierAlerteNutrition, verifierAlertesCoach, verifierAlertesPoids } from "./lib/moteur-alertes.js";
import { derniereSaisie, envoyerPresence } from "./lib/presence.js";
import { useJourCourant } from "./lib/use-jour-courant.js";
import { ajouterPose, clePhotosSemaine, lotDeLaSemaine } from "./lib/photos-semaine.js";
import { demanderStockageDurable } from "./lib/stockage-durable.js";
import { TEXTES_PHOTOS_MOIS, etatPhotosMois, semainesPhotographiees } from "./lib/photos-mensuelles.js";
import { lignesPerformancesBilan } from "./lib/performances-bilan.js";
import { lireCompetitions } from "./lib/competitions.js";
import { construirePayloadPlateforme } from "./lib/plateforme.js";
import { lirePerformances } from "./lib/performances.js";
import { lignesHabitudesBilan } from "./lib/habitudes-bilan.js";
import { CLE_HABITUDES } from "./lib/habitudes.js";
import { viderFile } from "./lib/synchro-coach.js";
import { totauxDuJour } from "./lib/score-jour.js";
import { Coque, avecIcones } from "./ui/Coque.jsx";
import { ongletPermis, ongletsPour } from "./lib/onglets.js";
import { FeuVert } from "./ecrans/FeuVert.jsx";
import { feuVertActif, feuVertAJour, inscriptionDejaVerifiee, profilFeuVert, verifierInscriptionAuLancement } from "./lib/feu-vert.js";
import { accesActuel } from "./lib/acces.js";
import { ReglagesFeuVert } from "./ecrans/ReglagesFeuVert.jsx";
import { BandeauDeclic, EcranAccesDeclic, EcranFinDeclic, ProgrammeDeclic, ReglagesDeclic, ReperesDeclic } from "./ecrans/Declic.jsx";
import { declicActif, decisionAcces, lireEtatDeclic, profilConverti, rappelDuJour, surveillerEcheance, verifierCarteDeclic } from "./lib/carte-declic.js";
import { ChoixPhoto } from "./ui/ChoixPhoto.jsx";
import { Modal } from "./ui/primitives.jsx";
import { Droplet, Loader2 } from "./ui/icones.jsx";
import { Journal } from "./ecrans/Journal.jsx";
import { Repas } from "./ecrans/Repas.jsx";
import { Nutrition } from "./ecrans/Nutrition.jsx";
import { Sommeil } from "./ecrans/Sommeil.jsx";
import { Mensurations } from "./ecrans/Mensurations.jsx";
import { Entrainements } from "./ecrans/Entrainements.jsx";
import { Tendances } from "./ecrans/Tendances.jsx";
import { Reglages } from "./ecrans/Reglages.jsx";
import { Bienvenue } from "./ecrans/Bienvenue.jsx";
import { Aide, BandeauInstallation, QuoiDeNeuf } from "./ui/Annonces.jsx";
import { synchroniserPush } from "./lib/push.js";
import { CLE_INSTALLATION, bandeauInstallationVisible, estInstallee, finMasquage, plateformeInstallation } from "./lib/installation.js";
import { NOUVEAUTES_MAX, annoncesAutorisees, lireVues, marquerToutVu, nouveautesAMontrer, nouveautesPour } from "./lib/nouveautes.js";
import { CLE_SPORTS_PERSO, definirSportsPerso } from "./lib/activites.js";
import { messageEau } from "./lib/raccourcis.js";
import { brancherMessagesSW, brancherRaccourcis, ecouterRaccourcis, poserIntention } from "./lib/reception-raccourcis.js";
import { brancherInvitationDefi } from "./lib/defis-amis.js";
import { EcranCommunaute } from "./ui/EcranCommunaute.jsx";
import { publierSiBesoin, statsCommunaute } from "./lib/communaute.js";
import { PopupEngagement } from "./ui/PopupEngagement.jsx";

/** Duree d'affichage d'une notification passagere, en millisecondes. */
const DUREE_TOAST = 8000;

/** Attente apres la derniere frappe dans le champ Poids avant l'alerte poids. */
const DELAI_ALERTE_PESEE_MS = 3000;

/**
 * Charge une liste depuis le stockage.
 *
 * Une valeur corrompue renvoie une liste vide plutot que de faire tomber
 * l'application au demarrage : mieux vaut un ecran vide qu'un ecran noir,
 * et les autres donnees restent accessibles.
 */
function listeStockee(cle) {
  // Remise en forme des elements abimes (lib/reparer-donnees.js, repris de
  // l'app Neiram le 24 octobre 2026) : rien d'utilisable n'est jete.
  const nom = Object.keys(STORAGE_KEYS).find((k) => STORAGE_KEYS[k] === cle);
  return reparerCollection(nom, charger(cle, []));
}

const CLE_RAPPEL_DECLIC_VU = "cn_declic_rappel_vu";

// Hauteur du bandeau « Rien ne s'enregistre », lue par .sous-page (styles.css) : sans elle, il couvrait le bouton Retour.
const mesurerBandeauPanne = (noeud) => {
  const racine = document.documentElement;
  if (noeud) racine.style.setProperty("--bandeau-panne", `${noeud.offsetHeight}px`);
  else racine.style.removeProperty("--bandeau-panne");
};

export default function App() {
  const [pret, setPret] = useState(false);
  const [profile, setProfile] = useState(null);
  const [ongletChoisi, setOngletActif] = useState("journal");
  const [reglagesOuverts, setReglagesOuverts] = useState(false);
  // Section des Réglages a deplier a l'ouverture (« donnees » depuis le menu).
  const [sectionReglages, setSectionReglages] = useState(null);
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [communauteOuverte, setCommunauteOuverte] = useState(false);
  // Onglets selon la formule (lib/onglets.js). Garde-fou central (Feu Vert,
  // 25/11/2026) : un onglet hors de la liste — raccourci, notification,
  // « Quoi de neuf », ecran en erreur, ancien etat — affiche le premier
  // onglet permis ; pour un profil Feu Vert, toujours « feuvert ».
  const listeOnglets = ongletsPour(profile);
  const ongletActif = ongletPermis(profile, ongletChoisi);
  const feuVert = feuVertActif(profile);
  useEffect(() => {
    if (ongletChoisi !== ongletActif) setOngletActif(ongletActif);
  }, [ongletChoisi, ongletActif]);
  // Carte DÉCLIC : état connu sur ce téléphone (lib/carte-declic.js),
  // revérifié auprès du serveur à l'ouverture et à chaque retour au premier plan.
  const [etatDeclic, setEtatDeclic] = useState(() => lireEtatDeclic());
  const [verificationDeclic, setVerificationDeclic] = useState(false);
  const [, setHorlogeDeclic] = useState(0);
  const [toast, setToast] = useState(null);
  // « Quoi de neuf » (7 octobre 2026) : annonces non vues, montrees a l'ouverture.
  const [nouveautes, setNouveautes] = useState([]);
  const [aideOuverte, setAideOuverte] = useState(false);
  // Bandeau d'installation (7 octobre 2026) : invitation d'Android a
  // installer, gardee pour le bouton « Installer ».
  const [invitationInstall, setInvitationInstall] = useState(null);
  const [plateforme, setPlateforme] = useState("autre");
  const [installMasqueeJusqua, setInstallMasqueeJusqua] = useState(() => {
    try {
      return localStorage.getItem(CLE_INSTALLATION);
    } catch (e) {
      return null;
    }
  });

  /**
   * Panne d'ecriture du stockage.
   *
   * Elle ne s'efface pas toute seule, contrairement a une notification
   * passagere : tant qu'elle dure, RIEN n'est enregistre. Le client doit la
   * voir a chaque ecran, jusqu'a ce qu'il ait fait de la place.
   */
  const [pannePersistance, setPannePersistance] = useState(null);

  useEffect(() => surEchecEcriture((info) => setPannePersistance(info)), []);

  const [dishes, setDishes] = useState([]);
  const [logEntries, setLogEntries] = useState([]);
  const [bodyLogs, setBodyLogs] = useState([]);
  const [dailyForm, setDailyForm] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [routines, setRoutines] = useState([]);

  /**
   * Justifications de creneaux manques, indexees par « creneau|date ».
   * Elles vivent hors du prefixe coach_, comme dans l'application actuelle.
   */
  const [raisonsCreneaux, setRaisonsCreneaux] = useState({});

  /** Semaines basculees en format maintien, indexees par lundi. */
  const [semainesDifficiles, setSemainesDifficiles] = useState({});

  /** Seance type assignee a chaque jour de la semaine. */
  const [planSemaine, setPlanSemaine] = useState({});

  /** Maxis de reference en force athletique, par mouvement. */
  const [maxisForce, setMaxisForce] = useState({});

  useEffect(() => {
    setProfile(charger(STORAGE_KEYS.profile, null));
    setDishes(listeStockee(STORAGE_KEYS.dishes));
    setLogEntries(listeStockee(STORAGE_KEYS.logEntries));
    setBodyLogs(listeStockee(STORAGE_KEYS.bodyLogs));
    setDailyForm(listeStockee(STORAGE_KEYS.dailyForm));
    setSessions(listeStockee(STORAGE_KEYS.sessions));
    setMeasurements(listeStockee(STORAGE_KEYS.measurements));
    setRoutines(listeStockee(STORAGE_KEYS.routines));
    setRaisonsCreneaux(charger(CLES_ANNEXES.raisonsCreneaux, {}) || {});
    setSemainesDifficiles(charger(CLES_ANNEXES.semainesDifficiles, {}) || {});
    setPlanSemaine(charger(CLES_ANNEXES.planSemaine, {}) || {});
    setMaxisForce(charger(CLES_ANNEXES.maxisForce, {}) || {});
    // Sports crees par le client (autres sports, 24/10/2026).
    definirSportsPerso(charger(CLE_SPORTS_PERSO, []));
    // Feu Vert : l'application s'ouvre sur l'onglet du programme collectif.
    if (feuVertActif(charger(STORAGE_KEYS.profile, null))) setOngletActif("feuvert");
    setPret(true);
  }, []);

  // Une seconde notification annule le minuteur de la premiere : sans
  // cela, elle se refermait des que la premiere arrivait a echeance.
  const minuteurToast = useRef(null);
  const afficherToast = (message) => {
    setToast(message);
    window.clearTimeout(minuteurToast.current);
    minuteurToast.current = window.setTimeout(() => setToast(null), DUREE_TOAST);
  };

  /**
   * Photos de progression de la semaine en cours.
   *
   * Elles vivent sous « coach_photos_<semaine> », une cle par semaine :
   * c'est ce que fait l'application d'origine, et c'est aussi ce qui
   * permet de les purger semaine par semaine quand le stockage sature.
   */
  // Relu a chaque retour dans l'application (lib/jour-courant.js) : tout ce
  // qui depend du jour ou de la semaine se redessine.
  const jourCourant = useJourCourant();
  const cleSemaineCourante = getWeekKey(jourCourant);
  const clePhotos = clePhotosSemaine(cleSemaineCourante);
  const [lotPhotos, setLotPhotos] = useState(() => lotDeLaSemaine(null, clePhotos));
  const lotCourant = useRef(lotPhotos);
  const photos = useMemo(() => lotDeLaSemaine(lotPhotos, clePhotos).photos, [lotPhotos, clePhotos]);

  /**
   * Choix d'une photo.
   *
   * L'application d'origine gardait un <input type=file> cache par pose.
   * Ici l'ecran ne connait que la pose et remonte l'intention ; l'input
   * est cree a la volee. Meme resultat pour le client, un champ de moins
   * a maintenir dans l'ecran.
   */
  /**
   * Pose dont on attend une photo.
   *
   * L'application d'origine ouvrait directement le selecteur de fichiers.
   * Sur Android, ce selecteur seul n'expose pas toujours l'appareil photo
   * — des clientes ne pouvaient photographier que depuis leur photothèque.
   * Le choix de la source passe donc par une petite fenetre.
   */
  const [poseAPhotographier, setPoseAPhotographier] = useState(null);

  const traiterPhoto = (pose, fichier) => {
    if (!fichier) return;
    redimensionnerPhoto(fichier, 500, 0.72)
      .then((dataUrl) => {
        // Par la reference : deux photos choisies coup sur coup ne
        // s'effacent pas l'une l'autre pendant le redimensionnement.
        const suivant = ajouterPose(lotCourant.current, clePhotos, pose, dataUrl);
        lotCourant.current = suivant;
        setLotPhotos(suivant);
        if (!enregistrer(clePhotos, suivant.photos)) {
          afficherToast("Stockage plein : la photo n'a pas pu être enregistrée.");
        }
      })
      .catch((e) => {
        afficherToast(
          e && e.message === "image-format"
            ? "Photo illisible dans ce format (souvent les HEIC d'iPhone ouvertes sur ordinateur). Essaie une photo JPEG/PNG."
            : "Photo illisible, réessaie avec une autre."
        );
      });
  };

  /**
   * Envoi du bilan au coach.
   *
   * « Bilan envoye » n'est note que si le partage a abouti : un partage
   * annule doit laisser le rappel du dimanche revenir.
   */
  const lignesPerformances = () =>
    lignesPerformancesBilan({
      performances: lirePerformances(),
      maxisForce,
      seances: sessions,
      profil: profile,
      poidsKg: poidsCourant,
      bodyLogs,
      date: todayISO(),
      competitions: lireCompetitions()
    });

  /**
   * Envoi du bilan a la plateforme Coach Neiram (16 novembre 2026,
   * lib/plateforme.js) : en plus du fichier, jamais a sa place.
   */
  const construirePlateforme = (semaine) =>
    construirePayloadPlateforme({
      weekStats: semaine,
      profil: profile,
      mesures: measurements,
      bilan: bilanDeLaSemaine(semaine),
      performances: lignesPerformances()
    });
  const bilanDeLaSemaine = (semaine) => reports.find((r) => r.weekKey === semaine.weekKey) || null;
  const bilanEnvoyePlateforme = (semaine) => {
    // Envoyer la semaine passee ne doit pas relancer le rappel de la semaine en cours.
    const derniere = charger(CLE_BILAN_ENVOYE, null);
    if (derniere && derniere > semaine.weekKey) return;
    marquerBilanEnvoye(semaine.weekKey);
    synchroniserPush({ profil: profile, seances: sessions, bilanEnvoye: semaine.weekKey });
  };

  const envoyerBilan = async (semaine) => {
    if (!profile || !semaine) return;
    const enCours = semaine.weekKey === cleSemaineCourante;
    const resultat = await partagerBilan({
      profile,
      weekStats: semaine,
      report: bilanDeLaSemaine(semaine),
      photos: enCours ? photos : charger("coach_photos_" + semaine.weekKey, {}) || {},
      targets,
      // Performances, niveau et transformation (24 octobre 2026).
      performances: lignesPerformances(),
      // Habitudes et déclics (24 octobre 2026).
      habitudes: lignesHabitudesBilan({
        habitudes: charger(CLE_HABITUDES, null),
        journal: dailyForm,
        seances: sessions,
        date: enCours ? todayISO() : semaine.end
      })
    });
    if (resultat === "shared" || resultat === "downloaded") bilanEnvoyePlateforme(semaine);
    if (resultat === "downloaded") {
      afficherToast("Rapport téléchargé — envoie le fichier à ton coach (WhatsApp, mail...).");
    }
  };

  /**
   * Bilans rediges par l'IA, hebdomadaires et mensuels.
   *
   * REGRESSION DE LA BASCULE : la generation n'avait jamais ete portee, et
   * l'affichage non plus. Les deux boutons « Bilan IA » et « Generer le
   * bilan mensuel » etaient donc inertes — le client appuyait, rien ne se
   * passait, sans le moindre message.
   */
  const [reports, setReports] = useState(() => listeStockee(STORAGE_KEYS.reports));
  const [monthlyReports, setMonthlyReports] = useState(() => listeStockee(STORAGE_KEYS.monthlyReports));
  const [enGeneration, setEnGeneration] = useState(false);
  const [enGenerationMensuelle, setEnGenerationMensuelle] = useState(false);
  const [erreurGeneration, setErreurGeneration] = useState(null);
  const [erreurGenerationMensuelle, setErreurGenerationMensuelle] = useState(null);

  const cleMoisCourant = getMonthKey(jourCourant);
  const bilanCourant = reports.find((r) => r.weekKey === cleSemaineCourante) || null;
  const bilanMensuelCourant = monthlyReports.find((r) => r.monthKey === cleMoisCourant) || null;

  const genererBilan = async () => {
    if (!weekStats || !profile || enGeneration) return;
    setEnGeneration(true);
    setErreurGeneration(null);
    try {
      // La semaine precedente sert de point de comparaison : sans elle, la
      // section EVOLUTION du bilan n'a rien a comparer et le modele invente.
      const cleSemainePrecedente = addDays(cleSemaineCourante, -7);
      const texte = await genererBilanHebdo({
        weekStats,
        lastWeekStats: bilanHebdomadaire(cleSemainePrecedente, donneesCompletes, profile, targets),
        profile,
        lastActionsText: actionsPrecedentes(reports.find((r) => r.weekKey === cleSemainePrecedente)),
        thisPhotos: photos,
        lastPhotos: charger("coach_photos_" + cleSemainePrecedente, null)
      });
      const suivant = [
        {
          id: uid(),
          weekKey: cleSemaineCourante,
          start: weekStats.start,
          end: weekStats.end,
          stats: weekStats,
          sections: lireBilan(texte),
          generatedAt: new Date().toISOString()
        },
        ...reports.filter((r) => r.weekKey !== cleSemaineCourante)
      ];
      setReports(suivant);
      if (!enregistrer(STORAGE_KEYS.reports, suivant)) {
        setErreurGeneration("Bilan généré mais non enregistré : la mémoire de l'application est pleine.");
      }
    } catch (e) {
      setErreurGeneration(
        messageErreur(e, "Le bilan IA n'a pas pu être généré. Vérifie ta connexion, puis réessaie.")
      );
    } finally {
      setEnGeneration(false);
    }
  };

  const genererBilanDuMois = async () => {
    if (!monthStats || !profile || enGenerationMensuelle) return;
    // Photos du mois obligatoires (26 octobre 2026), sauf exception de santé.
    if (etatPhotosMois({ cleMois: monthStats.monthKey, profil: profile, semaines: semainesPhotographiees() }).bloque) {
      setErreurGenerationMensuelle(TEXTES_PHOTOS_MOIS.bloque);
      return;
    }
    setEnGenerationMensuelle(true);
    setErreurGenerationMensuelle(null);
    try {
      const clePrecedente = cleMoisPrecedent(cleMoisCourant);
      const texte = await genererBilanMensuel({
        monthStats,
        prevMonthStats: bilanMensuel(clePrecedente, donneesCompletes, profile, targets),
        profile,
        lastActionsText: actionsPrecedentes(monthlyReports.find((r) => r.monthKey === clePrecedente))
      });
      const suivant = [
        {
          id: uid(),
          monthKey: cleMoisCourant,
          stats: monthStats,
          sections: lireBilan(texte),
          generatedAt: new Date().toISOString()
        },
        ...monthlyReports.filter((r) => r.monthKey !== cleMoisCourant)
      ];
      setMonthlyReports(suivant);
      if (!enregistrer(STORAGE_KEYS.monthlyReports, suivant)) {
        setErreurGenerationMensuelle(
          "Bilan généré mais non enregistré : la mémoire de l'application est pleine."
        );
      }
    } catch (e) {
      setErreurGenerationMensuelle(
        messageErreur(e, "Le bilan mensuel n'a pas pu être généré. Vérifie ta connexion, puis réessaie.")
      );
    } finally {
      setEnGenerationMensuelle(false);
    }
  };

  const dishesApi = collectionApi(STORAGE_KEYS.dishes, dishes, setDishes);
  const logEntriesApi = collectionApi(STORAGE_KEYS.logEntries, logEntries, setLogEntries);
  const sessionsApi = collectionApi(STORAGE_KEYS.sessions, sessions, setSessions);
  const measurementsApi = collectionApi(STORAGE_KEYS.measurements, measurements, setMeasurements);
  const routinesApi = collectionApi(STORAGE_KEYS.routines, routines, setRoutines);
  const bodyApi = journalDuJourApi(STORAGE_KEYS.bodyLogs, bodyLogs, setBodyLogs);
  const formApi = journalDuJourApi(STORAGE_KEYS.dailyForm, dailyForm, setDailyForm);

  // Raccourcis (appui long sur l'icone, adresse ?raccourci=...) : voir
  // lib/raccourcis.js. Le traitement lit toujours l'etat le plus recent.
  const gererRaccourci = useRef(null);
  gererRaccourci.current = async (action) => {
    // Feu Vert : aucun raccourci ni notification n'ouvre un autre ecran
    // (eau du Journal, seance, repas, bilan). L'app reste sur Feu Vert.
    if (feuVertActif(profile)) return;
    setReglagesOuverts(false);
    if (action.id === "eau") {
      const date = todayISO();
      const avant = Number((formApi.getForDate(date) || {}).waterMl) || 0;
      await formApi.upsert(date, { waterMl: avant + action.ml });
      setOngletActif("journal");
      afficherToast(messageEau(action.ml, avant + action.ml));
      return;
    }
    if (action.id === "seance" || action.id === "repas" || action.id === "bilan") poserIntention(action.id);
    setOngletActif(action.onglet);
  };
  useEffect(() => {
    brancherRaccourcis();
    // Appui sur le rappel du dimanche, application deja ouverte (public/sw.js).
    const retirerMessagesSW = brancherMessagesSW();
    // Lien d'invitation a un defi entre amis (?defi=CODE) : code retenu
    // pour la carte du Journal, adresse nettoyee.
    brancherInvitationDefi();
    return retirerMessagesSW;
  }, []);
  useEffect(() => {
    if (!pret || !profile) return undefined;
    return ecouterRaccourcis((a) => gererRaccourci.current(a));
  }, [pret, Boolean(profile)]);
  // Communaute Team Neiram (lib/communaute.js) : avec un profil seulement,
  // les chiffres permis par les accords partent au plus toutes les 30 min.
  useEffect(() => {
    // Feu Vert : pas de communaute Team Neiram (hors de son application).
    if (declicActif(profile)) return undefined; // carte DÉCLIC : hors application complète
    if (!pret || !profile || feuVertActif(profile)) return undefined;
    const minuteur = setTimeout(() => {
      publierSiBesoin({
        stats: statsCommunaute({ date: todayISO(), seances: sessions, repas: logEntries, journal: dailyForm, corps: bodyLogs, profil: profile, maxis: maxisForce })
      });
    }, 3000);
    return () => clearTimeout(minuteur);
  }, [pret, profile, sessions, logEntries, dailyForm, bodyLogs, maxisForce]);

  /**
   * Poids courant : la derniere pesee, a defaut le poids de depart du
   * profil. Sans repli, les objectifs disparaitraient tant que le client
   * ne s'est pas pese une premiere fois.
   */
  const poidsCourant = useMemo(() => {
    const pesees = bodyLogs
      .filter((b) => b.weightKg != null)
      .sort((a, b) => a.date.localeCompare(b.date));
    return pesees.length ? pesees[pesees.length - 1].weightKg : profile?.startWeightKg || null;
  }, [bodyLogs, profile]);

  const targets = useMemo(
    () => (profile ? computeTargets(profile, poidsCourant) : null),
    [profile, poidsCourant]
  );

  const donneesCompletes = { sessions, dailyForm, bodyLogs, logEntries, measurements, weekPlan: planSemaine, routines, hardWeeks: semainesDifficiles };

  /**
   * Le rappel du dimanche.
   *
   * Une verification au montage puis une par minute, comme dans
   * l'application d'origine : le client peut ouvrir l'app a 9 h 58 un
   * dimanche, il faut que le rappel parte a 10 h sans qu'il ait a la
   * relancer. La decision elle-meme est dans lib/rappel-dimanche.js,
   * pour etre testable sans navigateur.
   */
  useEffect(() => {
    // Feu Vert : ces rappels (bilan du dimanche, eau, nutrition, creneau)
    // renvoient vers des ecrans qu'il n'a pas.
    if (declicActif(profile)) return; // carte DÉCLIC : hors application complète
    if (!pret || !profile || feuVertActif(profile)) return;
    let arrete = false;
    const verifier = () => {
      if (arrete) return;
      verifierRappelDimanche({ profile, afficherToast });
      verifierRappelHydratation({
        profile,
        journalDuJour: dailyForm.find((f) => f.date === todayISO()),
        afficherToast
      });
      verifierRappelNutrition({
        profile,
        targets,
        totaux: totauxPourRappel(totauxDuJour(logEntries.filter((e) => e.date === todayISO()))),
        afficherToast
      });
      verifierRappelCreneau({ profile, seances: sessions, afficherToast });
    };
    verifier();
    const minuteur = window.setInterval(verifier, PERIODE_VERIFICATION_MS);
    return () => {
      arrete = true;
      window.clearInterval(minuteur);
    };
  }, [pret, profile, targets, dailyForm, logEntries, sessions]);

  /**
   * Les alertes envoyees au coach.
   *
   * Elles ne tournent pas sur minuteur : un changement de seances suffit
   * a les reevaluer. Les envoyer en boucle chaque minute reviendrait a
   * relire la meme situation sans rien de neuf.
   */
  useEffect(() => {
    // Feu Vert : creneaux et semaines difficiles vivent dans Séances, hors de
    // son application ; son suivi passe par le pointage et le check-in.
    if (declicActif(profile)) return; // carte DÉCLIC : hors application complète
    if (!pret || !profile || feuVertActif(profile)) return;
    let arrete = false;
    verifierAlertesCoach({
      profile,
      seances: sessions,
      justifications: raisonsCreneaux,
      journal: dailyForm,
      afficherToast: (m) => {
        if (!arrete) afficherToast(m);
      }
    });
    return () => {
      arrete = true;
    };
  }, [pret, profile, sessions, raisonsCreneaux, dailyForm]);

  /**
   * Smart Coach (25 octobre 2026), coaching en ligne seulement ; les
   * decisions sont dans lib/presence.js et lib/alertes-smart.js.
   *
   * 1. Presence : a l'ouverture, une fois par jour, puis quand la date de
   *    la derniere saisie change, cette date part au Worker (alerte
   *    d'inactivite, cote serveur).
   * 2. Nutrition : a l'ouverture, au plus un controle par jour.
   */
  const dateDerniereSaisie = useMemo(
    () => derniereSaisie({ repas: logEntries, seances: sessions, pesees: bodyLogs, journal: dailyForm, aujourdhui: todayISO() }),
    [logEntries, sessions, bodyLogs, dailyForm]
  );
  useEffect(() => {
    if (!pret || !profile) return;
    envoyerPresence({
      profil: profile,
      donnees: { repas: logEntries, seances: sessions, pesees: bodyLogs, journal: dailyForm },
      aujourdhui: todayISO()
    });
    // Relance quand la date de la derniere saisie change (au plus une ou
    // deux fois par jour) : la saisie du jour arrive le jour meme.
  }, [pret, profile, dateDerniereSaisie]);

  useEffect(() => {
    if (declicActif(profile)) return; // carte DÉCLIC : hors application complète
    if (!pret || !profile || !targets || feuVertActif(profile)) return;
    verifierAlerteNutrition({ profile, repas: logEntries, cibles: targets });
  }, [pret, profile, targets]);

  /**
   * 3. Poids : a l'enregistrement d'une pesee. Le champ « Poids » enregistre
   *    a chaque frappe (« 7 », « 78 », « 78,4 ») : on attend que la saisie
   *    soit posee avant d'evaluer, sinon « 7 kg » passerait pour une
   *    variation brutale. Les pesees deja la a l'ouverture ne declenchent
   *    rien.
   */
  const signaturePesees = useMemo(
    () =>
      bodyLogs
        .filter((b) => b && Number(b.weightKg) > 0)
        .map((b) => b.date + ":" + b.weightKg)
        .sort()
        .join("|"),
    [bodyLogs]
  );
  const peseesVues = useRef(null);
  useEffect(() => {
    if (declicActif(profile)) return undefined; // carte DÉCLIC : hors application complète
    if (!pret || !profile || feuVertActif(profile)) return undefined;
    if (peseesVues.current === null) {
      peseesVues.current = signaturePesees;
      return undefined;
    }
    if (peseesVues.current === signaturePesees) return undefined;
    const minuteur = setTimeout(() => {
      peseesVues.current = signaturePesees;
      verifierAlertesPoids({ profile, pesees: bodyLogs });
    }, DELAI_ALERTE_PESEE_MS);
    return () => clearTimeout(minuteur);
  }, [pret, profile, signaturePesees]);

  /**
   * Les envois restes en file (hors ligne, proxy ou script indisponible)
   * repartent a l'ouverture et des que le telephone retrouve le reseau,
   * sans attendre le prochain pointage.
   */
  useEffect(() => {
    if (!pret || !profile) return;
    const relancer = () => {
      viderFile(profile);
    };
    relancer();
    window.addEventListener("online", relancer);
    return () => window.removeEventListener("online", relancer);
  }, [pret, profile]);


  useEffect(() => {
    if (!pret || !annoncesAutorisees()) return;
    const vues = lireVues();
    if (!profile) {
      // Nouvelle installation : tout lui est neuf, rien a annoncer.
      if (vues === null) marquerToutVu();
      return;
    }
    const aMontrer = nouveautesAMontrer({ vues, profil: profile });
    if (aMontrer.length) setNouveautes((deja) => (deja.length ? deja : aMontrer));
  }, [pret, profile]);

  useEffect(() => {
    if (!annoncesAutorisees()) return;
    const calculer = () =>
      setPlateforme(plateformeInstallation({ userAgent: navigator.userAgent, installee: estInstallee() }));
    calculer();
    const surInvitation = (e) => {
      e.preventDefault();
      setInvitationInstall(e);
    };
    const surInstallee = () => {
      setInvitationInstall(null);
      setPlateforme("installee");
    };
    window.addEventListener("beforeinstallprompt", surInvitation);
    window.addEventListener("appinstalled", surInstallee);
    return () => {
      window.removeEventListener("beforeinstallprompt", surInvitation);
      window.removeEventListener("appinstalled", surInstallee);
    };
  }, []);

  const masquerInstallation = () => {
    const fin = finMasquage(todayISO());
    setInstallMasqueeJusqua(fin);
    try {
      localStorage.setItem(CLE_INSTALLATION, fin);
    } catch (e) {
      // Stockage refuse : le bandeau reviendra, sans gravite.
    }
  };

  const installer = async () => {
    if (!invitationInstall) return;
    invitationInstall.prompt();
    try {
      const choix = await invitationInstall.userChoice;
      if (choix && choix.outcome === "accepted") setPlateforme("installee");
    } catch (e) {
      // Fenetre fermee : le bandeau reste.
    }
    setInvitationInstall(null);
  };

  const fermerNouveautes = () => {
    marquerToutVu();
    setNouveautes([]);
  };
  // Tutos (lib/tutos.js, repris de l'app Neiram le 24 octobre 2026) : celui
  // de l'onglet s'ouvre a sa premiere visite, une fois, quand aucune autre
  // fenetre n'est ouverte. Le bouton « ? » le rouvre a tout moment.
  const [vueTutos, setVueTutos] = useState(null);
  // Bouton « ? » d'une carte (ui/ouvrir-tuto.js) : ouvre le tuto de la fonction.
  useEffect(() => {
    const surTuto = (e) => e.detail && setVueTutos({ tuto: e.detail });
    window.addEventListener(EVENEMENT_TUTO, surTuto);
    return () => window.removeEventListener(EVENEMENT_TUTO, surTuto);
  }, []);
  const dejaInstalle = useRef(null);
  useEffect(() => {
    if (!pret || dejaInstalle.current !== null) return;
    dejaInstalle.current = !!profile;
    initialiserTutos(localStorage, { dejaInstalle: !!profile });
  }, [pret, profile]);
  const autreFenetre =
    nouveautes.length > 0 || menuOuvert || communauteOuverte || reglagesOuverts || aideOuverte || !!invitationInstall || !!poseAPhotographier || !!vueTutos;
  useEffect(() => {
    if (declicActif(profile)) return undefined; // carte DÉCLIC : pas de tuto de fonctions masquées
    if (!pret || !profile || autreFenetre) return undefined;
    const id = tutoAProposer({ onglet: ongletActif, stockage: localStorage });
    if (!id) return undefined;
    const minuteur = setTimeout(() => {
      // Jamais par-dessus une séance ou une fenêtre déjà ouverte : le tuto
      // reste à voir et reviendra à la prochaine visite de l'onglet.
      if (document.querySelector(".modal-panel")) return;
      marquerTutoVu(localStorage, id);
      setVueTutos({ tuto: id });
    }, DELAI_TUTO_MS);
    return () => clearTimeout(minuteur);
  }, [pret, profile, ongletActif, autreFenetre]);
  const ouvrirTutoOnglet = () => {
    const t = tutoPrincipal(ongletActif);
    if (t) {
      marquerTutoVu(localStorage, t.id);
      setVueTutos({ tuto: t.id });
    }
  };


  // Le suivi n'existe que sur ce telephone : demander au navigateur de le garder.
  const aUnProfil = !!profile;
  useEffect(() => {
    if (pret && aUnProfil) demanderStockageDurable();
  }, [pret, aUnProfil]);

  /**
   * Carte DÉCLIC : vérification à l'ouverture, au retour au premier plan
   * et toutes les 30 min appli ouverte. Le serveur décide (heure serveur) ;
   * hors ligne, l'état connu vaut encore 24 h (decisionAcces).
   */
  const verifierDeclic = useRef(null);
  verifierDeclic.current = async () => {
    if (!lireEtatDeclic() && !declicActif(profilCourant.current)) return;
    setVerificationDeclic(true);
    const r = await verifierCarteDeclic();
    setVerificationDeclic(false);
    setEtatDeclic(lireEtatDeclic());
    setHorlogeDeclic((n) => n + 1);
    const p = profilCourant.current;
    if (r.resultat === "converti" && p && declicActif(p)) enregistrerProfil(profilConverti(p, r.type));
  };
  useEffect(() => {
    if (!pret) return undefined;
    verifierDeclic.current();
    const surVisibilite = () => {
      if (document.visibilityState === "visible") verifierDeclic.current();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    window.addEventListener("online", surVisibilite);
    const minuteur = window.setInterval(() => verifierDeclic.current(), 30 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      window.removeEventListener("online", surVisibilite);
      window.clearInterval(minuteur);
    };
  }, [pret]);

  // Carte DÉCLIC : écran maintenu ouvert et inactif. Un réveil local à la date
  // de fin (heure du serveur) redessine l'écran, qui se ferme, puis redemande
  // au serveur. Recalculé à chaque nouvel état et au retour au premier plan.
  useEffect(() => {
    if (!pret) return undefined;
    const veille = surveillerEcheance({
      surEcheance: () => {
        setHorlogeDeclic((n) => n + 1);
        verifierDeclic.current();
      }
    });
    const surVisibilite = () => {
      if (document.visibilityState === "visible") veille.rearmer();
    };
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      document.removeEventListener("visibilitychange", surVisibilite);
      veille.arreter();
    };
  }, [pret, etatDeclic]);

  // Carte DÉCLIC : rappel du jour dans l'appli ouverte (J-7, J-2, 7 jours
  // sans séance), au plus une fois par jour, même sans notifications.
  useEffect(() => {
    if (!pret || !declicActif(profile) || decisionAcces(etatDeclic) !== "ok") return;
    const message = rappelDuJour({ etat: etatDeclic, seances: sessions });
    if (!message) return;
    try {
      if (localStorage.getItem(CLE_RAPPEL_DECLIC_VU) === todayISO()) return;
      localStorage.setItem(CLE_RAPPEL_DECLIC_VU, todayISO());
    } catch (e) {
      return;
    }
    afficherToast(message);
  }, [pret, profile, etatDeclic, sessions]);

  // Rappels push (7 octobre 2026) : a chaque ouverture et a chaque seance
  // notee, le planning des 7 prochains jours repart au serveur s'il a change
  // (un creneau pointe n'a plus a etre rappele).
  useEffect(() => {
    if (!pret || !profile) return;
    synchroniserPush({ profil: profile, seances: sessions, bilanEnvoye: charger(CLE_BILAN_ENVOYE, null) });
  }, [pret, profile, sessions]);
  // Carte DÉCLIC : la vérification de l'ouverture donne la date de fin du serveur ;
  // J-7 et J-2 sont recalés dessus.
  useEffect(() => {
    if (!pret || !declicActif(profile)) return;
    synchroniserPush({ profil: profile, seances: sessions, bilanEnvoye: null });
  }, [etatDeclic]);

  // jourCourant : sans lui, le bilan demande le lundi matin portait encore
  // sur la semaine passee, range sous la cle de la nouvelle.
  const weekStats = useMemo(
    () => (profile && targets ? bilanHebdomadaire(cleSemaineCourante, donneesCompletes, profile, targets) : null),
    // planSemaine, routines et semainesDifficiles entrent dans le bilan
    // (programme, semaine difficile) : sans eux, le resume du programme
    // restait celui d'avant la derniere modification (audit P0-10).
    [profile, targets, sessions, dailyForm, bodyLogs, logEntries, measurements, planSemaine, routines, semainesDifficiles, jourCourant]
  );

  // La semaine passee reste envoyable (lib/plateforme.js, semainesDuBilan).
  const semainePrecedente = useMemo(
    () => (profile && targets ? bilanHebdomadaire(addDays(cleSemaineCourante, -7), donneesCompletes, profile, targets) : null),
    [profile, targets, sessions, dailyForm, bodyLogs, logEntries, measurements, planSemaine, routines, semainesDifficiles, jourCourant]
  );

  const monthStats = useMemo(
    () => (profile && targets ? bilanMensuel(cleMoisCourant, donneesCompletes, profile, targets) : null),
    // planSemaine, routines et semainesDifficiles entrent dans le bilan
    // (programme, semaine difficile) : sans eux, le resume du programme
    // restait celui d'avant la derniere modification (audit P0-10).
    [profile, targets, sessions, dailyForm, bodyLogs, logEntries, measurements, planSemaine, routines, semainesDifficiles, jourCourant]
  );

  const definirRaisonCreneau = (cle, entree) => {
    const suivant = { ...raisonsCreneaux, [cle]: entree };
    setRaisonsCreneaux(suivant);
    enregistrer(CLES_ANNEXES.raisonsCreneaux, suivant);
  };

  const definirSemaineDifficile = (cleSemaine, entree) => {
    const suivant = { ...semainesDifficiles, [cleSemaine]: entree };
    setSemainesDifficiles(suivant);
    enregistrer(CLES_ANNEXES.semainesDifficiles, suivant);
  };

  const assignerJour = (idJour, idRoutine) => {
    const suivant = { ...planSemaine };
    // Un jour sans seance sort du plan plutot que de valoir null : c'est le
    // format qu'ecrit l'application actuelle.
    if (idRoutine) suivant[idJour] = idRoutine;
    else delete suivant[idJour];
    setPlanSemaine(suivant);
    enregistrer(CLES_ANNEXES.planSemaine, suivant);
  };

  const definirMaxiForce = (mouvement, valeur) => {
    // « maj » : date de chaque maxi, pour l'athlete du mois de la
    // communaute (lib/stats-disciplines.js), comme dans l'app Neiram.
    const suivant = { ...maxisForce, [mouvement]: valeur, maj: { ...(maxisForce.maj || {}), [mouvement]: todayISO() } };
    setMaxisForce(suivant);
    enregistrer(CLES_ANNEXES.maxisForce, suivant);
  };

  const enregistrerProfil = (suivant) => {
    // Passage en Feu Vert (code a l'accueil ou dans les réglages) : on ouvre son onglet.
    if (feuVertActif(suivant) && !feuVertActif(profile)) setOngletActif("feuvert");
    setProfile(suivant);
    enregistrer(STORAGE_KEYS.profile, suivant);
  };

  // Client individuel dont le code est celui d'un membre Feu Vert inscrit
  // (profil créé à l'accueil, code entré ensuite) : une vérification par
  // lancement et une seule fois par code (mémorisée), et le profil bascule
  // en Feu Vert verrouillé, sans rien effacer.
  const inscriptionVerifiee = useRef(false);
  const profilCourant = useRef(profile);
  profilCourant.current = profile;
  useEffect(() => {
    if (declicActif(profile)) return; // carte DÉCLIC : hors application complète
    if (!pret || !profile || feuVertActif(profile) || inscriptionVerifiee.current || !accesActuel() || inscriptionDejaVerifiee()) return;
    inscriptionVerifiee.current = true;
    verifierInscriptionAuLancement().then((reglages) => {
      const p = profilCourant.current;
      if (reglages && p && !feuVertActif(p)) enregistrerProfil(profilFeuVert(p, reglages));
    });
  }, [pret, profile]);

  // Feu Vert : cohorte, parcours ou début changés par Marien (réponse de
  // /feuvert/etat, lue par l'écran à chaque ouverture) → profil mis à jour.
  const reglagesFeuVertRecus = (reglages) => {
    const suivant = feuVertAJour(profile, reglages);
    if (suivant) enregistrerProfil(suivant);
  };

  if (!pret) {
    return (
      <div
        style={{
          minHeight: "100vh",
          background: COLORS.bg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <Loader2 size={26} className="spin" color={COLORS.gold} />
      </div>
    );
  }

  /**
   * Sans profil, rien ne peut etre calcule ni affiche : ni objectifs
   * caloriques, ni bilan, ni score du jour. Un nouveau client passe donc
   * par l'accueil avant de voir l'application.
   */
  // Carte DÉCLIC terminée : l'écran de fin est le SEUL écran, profil ou non.
  const rafraichirDeclic = () => {
    setEtatDeclic(lireEtatDeclic());
    setHorlogeDeclic((n) => n + 1);
  };
  const resultatCodeDeclic = (r) => {
    rafraichirDeclic();
    // Carte convertie (code de suivi saisi sur l'écran de fin) : application complète.
    if (r && r.ok && r.type !== "declic" && profile && declicActif(profile)) enregistrerProfil(profilConverti(profile, r.type));
  };
  if (etatDeclic && etatDeclic.statut === "expire") {
    return <EcranFinDeclic seances={sessions} etat={etatDeclic} onResultat={resultatCodeDeclic} />;
  }
  if (!profile) return <Bienvenue onSave={enregistrerProfil} declicEnAttente={!!(etatDeclic && etatDeclic.statut === "actif")} onEtatDeclic={rafraichirDeclic} />;
  if (declicActif(profile)) {
    const decision = decisionAcces(etatDeclic);
    if (decision !== "ok") {
      const motif = verificationDeclic && decision === "connexion" ? "verification" : decision;
      return (
        <EcranAccesDeclic
          motif={motif}
          remplace={!!(etatDeclic && etatDeclic.statut === "remplace")}
          onResultat={resultatCodeDeclic}
          onReessayer={() => verifierDeclic.current()}
        />
      );
    }
  }
  const declic = declicActif(profile);

  const profil = profile;

  // Suivi avant l'application (date de debut, seances deja faites) : saisi
  // sur la carte de progres (Tendances) ou dans les trophees (Seances), les
  // deux ecrivent les memes champs du profil.
  const definirDebutCoaching = (d) => {
    // Date effacee : retour au calcul automatique (premiere saisie).
    const { coachingStartDate, ...reste } = profil;
    enregistrerProfil(d ? { ...reste, coachingStartDate: d } : reste);
  };
  // Contrat en cours (formule + date de debut) : compte a rebours dans les
  // trophees. null : contrat retire du profil.
  const definirContrat = (c) => {
    const { contrat, ...reste } = profil;
    enregistrerProfil(c ? { ...reste, contrat: c } : reste);
  };
  const definirSeancesAvantApp = (n) => {
    // 0 : plus de seances d'avant l'application, champ retire du profil.
    const { seancesAvantApp, ...reste } = profil;
    enregistrerProfil(n > 0 ? { ...reste, seancesAvantApp: n } : reste);
  };

  const ouvrirReglages = (section = null) => {
    setSectionReglages(section);
    setReglagesOuverts(true);
  };

  const onglets = avecIcones(listeOnglets);

  const ecrans = {
    feuvert: feuVertActif(profil) ? (
      <FeuVert profile={profil} sessionsApi={sessionsApi} onToast={afficherToast} onOuvrirReglages={() => setReglagesOuverts(true)} onReglagesServeur={reglagesFeuVertRecus} />
    ) : null,
    journal: (
      <Journal
        logEntriesApi={logEntriesApi}
        dishesApi={dishesApi}
        bodyApi={bodyApi}
        formApi={formApi}
        sessionsApi={sessionsApi}
        targets={targets}
        profile={profil}
        semainesDifficiles={semainesDifficiles}
        routines={routines}
        planSemaine={planSemaine}
        onAller={(onglet, intention) => {
          if (intention) poserIntention(intention);
          setOngletActif(onglet);
        }}
        onToast={afficherToast}
      />
    ),
    repas: <Repas api={dishesApi} profile={profil} targets={targets} logEntries={logEntries} />,
    nutrition: declic ? (
      <ReperesDeclic form={dailyForm.find((f) => f.date === todayISO())} onChanger={(cle, valeur) => formApi.upsert(todayISO(), { [cle]: valeur })} />
    ) : (
      <Nutrition
        profile={profil}
        targets={targets}
        currentWeight={poidsCourant}
        bodyLogs={bodyLogs}
        logEntries={logEntries}
        seances={sessions}
        seancePrevue={!!(planSemaine && planSemaine[dayIdOf(todayISO())])}
        onApplyCalibration={(kcal, couverture) =>
          enregistrerProfil({
            ...profil,
            calibratedMaintenanceKcal: kcal,
            // La couverture du journal est enregistree AVEC l'estimation :
            // sans elle, on ne peut plus savoir, plus tard, si le calibrage
            // reposait sur un journal complet.
            calibratedCoverage: kcal ? (couverture ?? null) : null,
            calibratedAt: kcal ? new Date().toISOString() : null
          })
        }
      />
    ),
    sommeil: <Sommeil formApi={formApi} profile={profil} />,
    mensurations: <Mensurations api={measurementsApi} bodyApi={bodyApi} objectif={profil?.goal} profil={profil} />,
    entrainements: declic ? (
      <ProgrammeDeclic profile={profil} sessionsApi={sessionsApi} etat={etatDeclic} onToast={afficherToast} />
    ) : (
      <Entrainements
        routinesApi={routinesApi}
        sessionsApi={sessionsApi}
        profile={profil}
        raisonsCreneaux={raisonsCreneaux}
        onDefinirRaisonCreneau={definirRaisonCreneau}
        semainesDifficiles={semainesDifficiles}
        onDefinirSemaineDifficile={definirSemaineDifficile}
        planSemaine={planSemaine}
        onAssignerJour={assignerJour}
        maxisForce={maxisForce}
        onDefinirMaxiForce={definirMaxiForce}
        onEnregistrerLienSheets={(url) => enregistrerProfil({ ...profil, sheetsUrl: url })}
        onDebutCoaching={definirDebutCoaching}
        onSeancesAvantApp={definirSeancesAvantApp}
        onContrat={definirContrat}
        formDuJour={dailyForm.find((f) => f.date === todayISO())}
        poidsKg={poidsCourant}
        journal={dailyForm}
        corps={bodyLogs}
        repas={logEntries}
      />
    ),
    tendances: weekStats ? (
      <Tendances
        allData={donneesCompletes}
        profile={profil}
        targets={targets}
        weekStats={weekStats}
        semainePrecedente={semainePrecedente}
        monthStats={monthStats}
        photos={photos}
        onUploadPhoto={setPoseAPhotographier}
        onDebutCoaching={definirDebutCoaching}
        onSeancesAvantApp={definirSeancesAvantApp}
        onPartager={envoyerBilan}
        onConstruirePlateforme={construirePlateforme}
        onEnvoyePlateforme={bilanEnvoyePlateforme}
        onOuvrirReglages={() => ouvrirReglages("codes")}
        onGenerate={genererBilan}
        onGenerateMonthly={genererBilanDuMois}
        bilanCourant={bilanCourant}
        bilanMensuelCourant={bilanMensuelCourant}
        bilans={reports}
        bilansMensuels={monthlyReports}
        enGeneration={enGeneration}
        enGenerationMensuelle={enGenerationMensuelle}
        erreurGeneration={erreurGeneration}
        erreurGenerationMensuelle={erreurGenerationMensuelle}
      />
    ) : null
  };

  return (
    <>
      {/* TEXTE-NOUVEAU
          Bandeau de panne de stockage. Ajoute apres un signalement client :
          « on ne peut meme plus enregistrer de repas, ca ne fonctionne
          plus ». Le stockage du navigateur etait plein, chaque ecriture
          echouait, et RIEN ne le disait — ni message, ni erreur.
      */}
      {pannePersistance && (
        <div
          role="alert"
          ref={mesurerBandeauPanne}
          style={{
            position: "sticky",
            top: 0,
            zIndex: 60,
            background: COLORS.bad,
            color: "#fff",
            padding: "10px 14px",
            fontSize: 13,
            lineHeight: 1.45,
            textAlign: "center"
          }}
        >
          <strong>Rien ne s'enregistre.</strong>{" "}
          {pannePersistance.quota
            ? feuVert
              ? "La mémoire du navigateur est pleine : libère de la place sur ton téléphone, puis rouvre l'application. Tes pointages récents ne sont pas conservés tant que ce message est là ; préviens Marien sur la plateforme Coach Neiram."
              : "La mémoire de l'application est pleine. Ouvre le Menu, puis « Réglages », pour faire de la place — tes saisies récentes ne sont pas conservées tant que ce message est là."
            : "Le navigateur refuse d'écrire. Vérifie que la navigation privée est désactivée, puis rouvre l'application."}
        </div>
      )}
      {/* FIN-TEXTE-NOUVEAU */}

      <Coque
        onglets={onglets}
        ongletActif={ongletActif}
        onChangerOnglet={setOngletActif}
        onOuvrirReglages={() => ouvrirReglages()}
        onOuvrirTuto={declic ? undefined : ouvrirTutoOnglet}
        toast={toast}
        onFermerToast={() => setToast(null)}
        iconeToast={Droplet}
        menu={
          declic || feuVert
            ? undefined
            : {
                ouvert: menuOuvert,
                onOuvrir: () => setMenuOuvert(true),
                onFermer: () => setMenuOuvert(false),
                actions: {
                  reglages: () => ouvrirReglages(),
                  sauvegarde: () => ouvrirReglages("donnees"),
                  guide: () => setVueTutos({ guide: true }),
                  aide: () => setAideOuverte(true),
                  nouveautes: () => setNouveautes(nouveautesPour(profil).slice(0, NOUVEAUTES_MAX)),
                  communaute: () => setCommunauteOuverte(true)
                }
              }
        }
      >
        {bandeauInstallationVisible({ plateforme, masqueJusqua: installMasqueeJusqua, aujourdhui: todayISO() }) && (
          <BandeauInstallation
            plateforme={plateforme}
            peutProposer={!!invitationInstall}
            onInstaller={installer}
            onMasquer={masquerInstallation}
          />
        )}
        {declic && <BandeauDeclic jours={etatDeclic && etatDeclic.joursRestants} />}
        {/* Un ecran qui plante n'emporte pas l'app (ui/FiletErreur.jsx). */}
        <FiletEcran key={ongletActif} ecran={ongletActif} onRetourJournal={feuVert ? undefined : () => setOngletActif("journal")}>
          {ecrans[ongletActif]}
        </FiletEcran>
      </Coque>

      {/* Communauté ouverte depuis le menu : la même fenêtre que dans Séances. */}
      {!declic && !feuVert && (
        <EcranCommunaute
          open={communauteOuverte}
          onClose={() => setCommunauteOuverte(false)}
          onToast={afficherToast}
          donnees={{ seances: sessions, repas: logEntries, journal: dailyForm, corps: bodyLogs, profil, maxis: maxisForce }}
        />
      )}

      {/* Fin d'engagement (J-30, J-7) : sur le Journal seulement, jamais pendant une séance. */}
      <PopupEngagement actif={ongletActif === "journal"} />

      <Modal
        open={!!poseAPhotographier}
        onClose={() => setPoseAPhotographier(null)}
        title="Photo de progression"
      >
        {poseAPhotographier && (
          <div>
            {/* TEXTE-NOUVEAU
                Le choix explicite « appareil ou photothèque » n'existe pas
                dans l'application d'origine, qui ouvrait directement le
                selecteur de fichiers. Sur Android, celui-ci n'expose pas
                toujours l'appareil photo : des clientes ne pouvaient
                photographier que depuis leur photothèque. */}
            <p style={{ fontSize: 12.5, color: COLORS.textMuted, margin: "0 0 14px", lineHeight: 1.5 }}>
              Même lieu, même lumière, même tenue que la semaine précédente.
            </p>
            <ChoixPhoto
              onFichier={(fichier) => {
                const pose = poseAPhotographier;
                setPoseAPhotographier(null);
                traiterPhoto(pose, fichier);
              }}
              libelleAppareil="Prendre la photo"
              libelleGalerie="Choisir une photo"
            />
            {/* FIN-TEXTE-NOUVEAU */}
          </div>
        )}
      </Modal>

      {declic && (
        <ReglagesDeclic
          open={reglagesOuverts}
          onClose={() => setReglagesOuverts(false)}
          profile={profil}
          onSave={enregistrerProfil}
          etat={etatDeclic}
          seances={sessions}
          onOuvrirAide={() => {
            setReglagesOuverts(false);
            setAideOuverte(true);
          }}
        />
      )}
      {feuVert ? (
        // Feu Vert : réglages réduits, pré-réglés et en lecture seule
        // (prénom et code d'accès seuls modifiables), aide et guide Feu Vert.
        <ReglagesFeuVert
          open={reglagesOuverts}
          onClose={() => setReglagesOuverts(false)}
          profile={profil}
          onSave={enregistrerProfil}
          onOuvrirAide={() => {
            setReglagesOuverts(false);
            setAideOuverte(true);
          }}
          onOuvrirGuide={() => {
            setReglagesOuverts(false);
            setVueTutos({ guide: true });
          }}
        />
      ) : (
        <Reglages
          section={sectionReglages}
          open={reglagesOuverts && !declic}
          onClose={() => setReglagesOuverts(false)}
          profile={profil}
          onSave={enregistrerProfil}
          seances={sessions}
          onOuvrirAide={() => {
            setReglagesOuverts(false);
            setAideOuverte(true);
          }}
          onOuvrirGuide={() => {
            setReglagesOuverts(false);
            setVueTutos({ guide: true });
          }}
          onVoirNouveautes={() => {
            setReglagesOuverts(false);
            setNouveautes(nouveautesPour(profil).slice(0, NOUVEAUTES_MAX));
          }}
        />
      )}

      <QuoiDeNeuf
        nouveautes={nouveautes}
        onFermer={fermerNouveautes}
        onVoir={(n) => {
          fermerNouveautes();
          if (n.ouvre === "aide") setAideOuverte(true);
          else if (n.ouvre === "guide") setVueTutos({ guide: true });
          else setOngletActif(n.onglet);
        }}
      />

      <Tutos vue={vueTutos} onClose={() => setVueTutos(null)} feuVert={feuVert} />
      <EcranConsentementIa />
      <Aide open={aideOuverte} onClose={() => setAideOuverte(false)} objectifCalories={targets?.calories} feuVert={feuVertActif(profile)} />
    </>
  );
}
