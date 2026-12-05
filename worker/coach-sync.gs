/** @OnlyCurrentDoc */
/**
 * Coach Neiram — synchro et alertes du coaching en ligne
 * Version 2.9 (5 décembre 2026) — vente automatique des cartes DÉCLIC.
 *
 * La v2.9 :
 *  - « vente_declic » : émise par le Worker après un paiement Stripe
 *    vérifié. Le code part par e-mail à l'acheteur (depuis ce compte
 *    Gmail, réponse vers l'adresse d'alerte), une copie à Marien, et une
 *    ligne dans Alertes SANS code ni e-mail. Jamais dans le Journal.
 *    Une vente n'est traitée qu'une fois (propriété vente_declic_<réf.>).
 *
 * Version 2.8 (4 décembre 2026) — carte cadeau DÉCLIC.
 *
 * La v2.8 :
 *  - « declic » : une séance du programme DÉCLIC pointée par le client
 *    (ligne dans Journal, colonne Type = declic, Statut « tenu ») ;
 *  - « alerte_declic_fin » : envoyée par le Worker (jamais par un
 *    téléphone) à la 8e séance et à J+21 ; onglet Alertes et mail (niveau
 *    attention), anti-doublon de 12 h inchangé.
 * Mise en place : coller ce fichier dans Code.gs, ENREGISTRER, puis
 *   Gérer les déploiements > crayon du déploiement ACTIF > Version :
 *   Nouvelle version > Déployer (même adresse /exec). Rien d'autre.
 *
 * Version 2.7 (17 novembre 2026) — réservations Feu Vert : robustesse.
 *
 * La v2.7 :
 *  - une même adresse email ne crée qu'UNE ligne par jour (double clic,
 *    renvoi de la page, robot) : empreinte SHA-256 de « email:jour » gardée
 *    dans les propriétés du script le temps de la journée (jamais l'email
 *    en clair), sous le verrou du script déjà pris par doPost ; le doublon
 *    reçoit ok: true (la page n'a rien à refaire), sans ligne ni mail ;
 *    si la page envoie un identifiant de demande (idDemande, généré à
 *    l'ouverture du formulaire), son empreinte sert AUSSI de clé : un renvoi
 *    de la même demande est reconnu même si l'email a été corrigé ;
 *  - le prénom est neutralisé avant le sujet et le corps du mail (lettres,
 *    espaces, tirets, apostrophes seulement) : plus de lien cliquable
 *    glissé dans un prénom.
 * Mise en place : coller ce fichier dans Code.gs, ENREGISTRER, puis
 *   Gérer les déploiements > crayon du déploiement ACTIF > Version :
 *   Nouvelle version > Déployer (même adresse /exec). Rien d'autre.
 *
 * Version 2.6 (15 novembre 2026) — réservations Feu Vert (remplace FormSubmit).
 *
 * La v2.6 reçoit, par le Worker (route /reservation-feu-vert, même enveloppe
 * signée), le questionnaire d'admission de la page Feu Vert :
 *  - une ligne dans l'onglet « Feu Vert – Réservations » (créé tout seul au
 *    premier envoi), colonne Statut à « nouvelle » ;
 *  - un mail court « [Feu Vert] Nouvelle réservation : Prénom » avec le
 *    parcours indicatif et le lien de l'onglet, SANS email, téléphone ni
 *    réponse santé ; 30 mails par jour au plus, séparés des alertes ;
 *  - rien dans Journal, Alertes ou Erreurs (donnée de santé) ;
 *  - purgerReservationsFeuVert() efface les lignes de plus de 12 mois, à
 *    chaque réservation et chaque jour par déclencheur.
 * Mise en place (5 minutes) :
 *   1. sauvegarder l'ancien Code.gs dans un fichier ENTIÈREMENT COMMENTÉ,
 *      coller ce fichier dans Code.gs, ENREGISTRER ;
 *   2. Gérer les déploiements > crayon du déploiement ACTIF > Version :
 *      Nouvelle version > Déployer (même adresse /exec) ;
 *   3. Déclencheurs (icône réveil) > Ajouter un déclencheur :
 *      purgerReservationsFeuVert, « Déclencheur horaire », « Jour »,
 *      entre 3 h et 4 h ;
 *   4. coller le nouveau Worker dans Cloudflare (aucune variable à ajouter).
 *
 * Version 2.5 (25 octobre 2026) — Smart Coach : gravité et statut des alertes.
 *
 * La v2.5 :
 *  - trois nouveaux types : « alerte_inactivite » (envoyée par le Worker
 *    lui-même, chaque matin : aucune saisie depuis 4 jours ou plus, une
 *    simple ouverture de l'appli ne compte pas),
 *    « alerte_poids » (variation brutale ou stagnation en phase de perte,
 *    tendance seulement) et « alerte_nutrition » (5 jours hors cible sur 7) ;
 *  - chaque alerte porte un NIVEAU : info, attention ou critique. Celui
 *    envoyé par l'application fait foi ; sans lui (application encore en
 *    cache), la table niveauParDefaut ci-dessous le donne ;
 *  - onglet Alertes : deux colonnes AJOUTÉES À LA FIN, « Niveau » et
 *    « Statut » (liste : nouveau, vu, traité, ignoré ; « nouveau » à
 *    l'écriture). Rien n'est décalé : la colonne E « Traité » reste, et le
 *    Dashboard actuel continue de compter ;
 *  - mail SEULEMENT pour attention et critique, niveau dans l'objet
 *    (« [Coach] ⚠️ … », « [Coach] 🔴 … ») ; une alerte « info » s'écrit
 *    seulement dans l'onglet. Plafonds et anti-doublon inchangés ;
 *  - « @OnlyCurrentDoc » (première ligne) : le script ne demande plus
 *    l'accès à TOUS tes Google Sheets, seulement à ce classeur.
 * Mise en place (5 minutes) :
 *   1. Extensions > Apps Script : copier l'ancien Code.gs dans un nouveau
 *      fichier « sauvegarde-v2.4 », le COMMENTER EN ENTIER (sélectionner
 *      tout, Ctrl+/) : deux doPost actifs casseraient le script ;
 *   2. coller ce fichier dans Code.gs, ENREGISTRER. La propriété
 *      EMAIL_COACH (v2.4) est déjà en place : rien à ressaisir ;
 *   3. lancer migrer() : Google redemande une AUTORISATION (à cause de
 *      @OnlyCurrentDoc, la portée change : « ce classeur » au lieu de
 *      « tous tes classeurs »). Accepter ; migrer() ajoute « Niveau » et
 *      « Statut » à la fin de l'onglet Alertes, avec la liste déroulante ;
 *   4. Gérer les déploiements > crayon du déploiement ACTIF > Version :
 *      Nouvelle version > Déployer (même adresse /exec : rien à changer
 *      dans Cloudflare) ;
 *   5. lancer verifier() (en-têtes, adresse : propriété), puis testerMail()
 *      (objet « [Coach] ⚠️ … »).
 *   6. Dashboard : formules dans worker/README.md (« Smart Coach »).
 * Revenir en arrière : décommenter la sauvegarde, vider Code.gs, nouvelle
 * version du déploiement. Les colonnes ajoutées peuvent rester.
 *
 * Version 2.4 (24 octobre 2026) — adresse d'alerte dans les propriétés.
 *
 * La v2.4 lit l'adresse qui reçoit les alertes dans la propriété du script
 * EMAIL_COACH (Paramètres du projet > Propriétés du script). Remplacer
 * Code.gs ne la fait donc plus perdre. Sans cette propriété, l'adresse
 * écrite plus bas sert encore (repli). Le secret envoyé en clair est
 * refusé par défaut (coupé chez le coach le 24/10/2026, version 17).
 * Mise en place, une seule fois :
 *   1. Paramètres du projet > Propriétés du script > Ajouter :
 *      EMAIL_COACH = ton adresse ; enregistrer ;
 *   2. sauvegarder l'ancien Code.gs dans un fichier ENTIÈREMENT COMMENTÉ,
 *      coller ce fichier dans Code.gs, ENREGISTRER ;
 *   3. lancer verifier() : il doit afficher « Adresse d'alerte : propriété » ;
 *   4. Gérer les déploiements > crayon du déploiement ACTIF > Nouvelle
 *      version (même adresse /exec), puis testerMail().
 *
 * Version 2.3 (24 octobre 2026) — alerte sommeil et stress.
 *
 * La v2.3 ajoute deux types :
 *  - « alerte_sommeil_stress » (nuits difficiles ou stress très élevé
 *    pendant 2 semaines, détail dans « message ») : une ligne dans Alertes
 *    et un mail ;
 *  - « activite » (autre sport : course, vélo, foot…) : une ligne dans le
 *    Journal (date, durée, RPE, détail), sans mail. Mise en place : coller ce fichier,
 * ENREGISTRER, puis Gérer les déploiements > Modifier > Nouvelle version
 * (même adresse /exec). Rien d'autre ne change.
 *
 * Version 2.2 (17 octobre 2026) — événements signés par le proxy.
 *
 * La v2.2 (audit P0-4) : le proxy ne transmet plus le secret. Il signe
 * chaque événement (HMAC-SHA256 de l'horodatage, d'un nonce et du
 * contenu) ; ce script refuse une signature fausse, un événement modifié,
 * un horodatage de plus de 5 minutes et un nonce déjà vu (rejeu). Un
 * événement refusé n'écrit RIEN, nulle part (pas même dans Erreurs).
 * Le prénom du client est désormais fixé par le proxy d'après le jeton du
 * client, et non plus tapé par le client.
 *
 * Mise en place de la v2.2 (détail dans worker/SECURITE.md) :
 *   a. coller ce fichier, ENREGISTRER, puis Déployer > Nouveau déploiement
 *      (nouvelle adresse /exec : l'ancienne est publique dans l'historique
 *      du dépôt) ;
 *   b. mettre la nouvelle adresse dans Cloudflare (COACH_SYNC_URL), coller
 *      le nouveau Worker ;
 *   c. vérifier qu'un pointage arrive, puis ACCEPTER_SECRET_EN_CLAIR = false,
 *      enregistrer, Gérer les déploiements > Nouvelle version ;
 *   d. archiver l'ANCIEN déploiement (Gérer les déploiements > Archiver) :
 *      c'est ce qui révoque l'ancienne adresse.
 *
 * Historique : version 2.1 (4 octobre 2026) — la v2 installée chez le coach, durcie.
 *
 * La v2 (écriture par en-têtes, anti-doublon, onglets Alertes, Erreurs et
 * Adherence, cases à cocher) est conservée telle quelle. La v2.1 ajoute :
 *   1. Secret partagé avec le proxy Cloudflare (activable en deux temps).
 *   2. Le secret n'est jamais écrit dans le classeur (colonne Brut nettoyée).
 *   3. Réponse { ok: false } en cas d'erreur : le proxy et l'application
 *      gardent l'événement et le renvoient, au lieu de le perdre en silence.
 *   4. Les champs envoyés par l'application (heureReelle, dureeMin, note,
 *      weekKey, chiffres du résumé hebdo) arrivent dans les bonnes colonnes ;
 *      l'onglet Adherence se remplit à partir du résumé hebdomadaire.
 *   5. Plafond d'e-mails par jour (20 au total, 3 par client), en plus de
 *      l'anti-doublon : de faux prénoms ne peuvent plus épuiser le quota.
 *   6. Un texte qui commence par = + - @ est écrit comme du texte, jamais
 *      exécuté comme une formule.
 *
 * INSTALLATION (le guide détaillé est dans worker/README.md)
 * 1. Classeur « Suivi Coaching en ligne » > Extensions > Apps Script.
 * 2. Remplace tout le contenu de Code.gs par ce fichier, enregistre.
 * 3. Lance UNE FOIS migrer() (ajoute les colonnes, ne décale rien).
 * 4. Lance UNE FOIS genererSecret() : il crée le secret et l'affiche.
 *    Recopie-le dans Cloudflare (variable COACH_SYNC_SECRET du Worker).
 * 5. Déployer > Gérer les déploiements > crayon > Version : Nouvelle version
 *    > Déployer. L'adresse /exec ne change pas.
 * 6. Nouvelle installation : mets EXIGER_SECRET = false tant qu'un vrai
 *    pointage n'est pas arrivé dans l'onglet Journal, puis remets true et
 *    redéploie. (En production chez le coach : true depuis le 04/10/2026.)
 */

/* ---------------------------------------------------------------- CONFIG */

/** Adresse de REPLI pour les alertes. Depuis la v2.4, l'adresse se met
 *  dans la propriété du script EMAIL_COACH (voir adresseCoach) : ce fichier
 *  peut alors être remplacé sans rien perdre. Le dépôt garde un exemple. */
var EMAIL_COACH = 'ton.adresse@exemple.com';

/** Nom de la propriété du script qui contient l'adresse d'alerte. */
var PROPRIETE_EMAIL = 'EMAIL_COACH';

/** Adresse qui reçoit les alertes : la propriété du script, sinon le repli. */
function adresseCoach() {
  var p = PropertiesService.getScriptProperties().getProperty(PROPRIETE_EMAIL);
  p = p ? String(p).trim() : '';
  return p || EMAIL_COACH;
}

var F_JOURNAL  = 'Journal';
var F_ALERTES  = 'Alertes';
var F_ERREURS  = 'Erreurs';
var F_ADHERENCE = 'Adherence';

/** true en production depuis le 4 octobre 2026 (version 13 du déploiement,
 *  vérifiée par un pointage réel accepté avec le secret). Sur une NOUVELLE
 *  installation : mettre false le temps de vérifier qu'un vrai pointage
 *  arrive dans le Journal, puis remettre true. */
var EXIGER_SECRET = true;

/** Nom de la propriété du script qui contient le secret. Le secret n'est
 *  jamais écrit dans ce fichier : genererSecret() le crée et le range dans
 *  Paramètres du projet > Propriétés du script. */
var PROPRIETE_SECRET = 'SECRET_SYNC';

/** Secret précédent, accepté pendant une rotation (voir tournerSecret). */
var PROPRIETE_SECRET_PRECEDENT = 'SECRET_SYNC_PRECEDENT';

/** Transition v2.1 → v2.2 : l'ancien proxy envoyait le secret en clair.
 *  false en production depuis le 24 octobre 2026 (version 17, pointages
 *  signés vérifiés). Ne le remettre à true que pour revenir en arrière. */
var ACCEPTER_SECRET_EN_CLAIR = false;

/** Âge maximal d'un événement signé, et durée de mémoire des nonces. */
var FENETRE_SIGNATURE_MS = 5 * 60 * 1000;
var MEMOIRE_NONCE_S = 15 * 60;

/** Types d'événements réellement envoyés par l'application (même liste
 *  que l'application et le proxy ; un test vérifie qu'elles sont égales). */
var TYPES_AUTORISES = [
  'pointage',
  'justification',
  'semaine_difficile',
  'alerte_semaines_difficiles',
  'alerte_seances_manquees',
  'alerte_decalages',
  'resume_hebdo',
  'alerte_sommeil_stress',
  'activite',
  'alerte_inactivite',
  'alerte_poids',
  'alerte_nutrition',
  'checkin_feu_vert',
  'declic',
  'alerte_declic_fin'
];

/** Gravité des alertes (v2.5). Mail seulement pour attention et critique. */
var NIVEAUX = ['info', 'attention', 'critique'];
var NIVEAUX_AVEC_MAIL = ['attention', 'critique'];

/** Statuts proposés dans la colonne Statut de l'onglet Alertes. */
var STATUTS = ['nouveau', 'vu', 'traité', 'ignoré'];

/**
 * Niveau par défaut, quand l'événement n'en porte pas (application encore
 * en cache). COPIE de app/src/lib/gravite-alertes.js (TABLE_NIVEAUX) :
 * tests/gravite-alertes.test.mjs vérifie que les deux rendent la même chose.
 * Première règle qui correspond.
 */
var TABLE_NIVEAUX = [
  { type: 'alerte_inactivite', champ: 'nbJours', min: 7, niveau: 'critique' },
  { type: 'alerte_inactivite', niveau: 'attention' },
  { type: 'alerte_sommeil_stress', niveau: 'critique' },
  { type: 'alerte_seances_manquees', champ: 'nbManquees', min: 3, niveau: 'critique' },
  { type: 'alerte_seances_manquees', niveau: 'attention' },
  { type: 'alerte_poids', champ: 'sousType', egal: 'stagnation', niveau: 'info' },
  { type: 'alerte_poids', niveau: 'attention' },
  { type: 'alerte_nutrition', niveau: 'attention' },
  { type: 'alerte_decalages', niveau: 'attention' },
  { type: 'alerte_semaines_difficiles', niveau: 'attention' },
  { type: 'justification', niveau: 'attention' },
  { type: 'resume_hebdo', niveau: 'attention' },
  { type: 'semaine_difficile', niveau: 'info' },
  { type: 'checkin_feu_vert', niveau: 'info' },
  { type: 'alerte_declic_fin', niveau: 'attention' }
];

function niveauParDefaut(d) {
  d = d || {};
  if (NIVEAUX.indexOf(d.niveau) !== -1) return d.niveau;
  for (var i = 0; i < TABLE_NIVEAUX.length; i++) {
    var r = TABLE_NIVEAUX[i];
    if (r.type !== d.type) continue;
    if (r.min !== undefined && !(Number(d[r.champ]) >= r.min)) continue;
    if (r.egal !== undefined && d[r.champ] !== r.egal) continue;
    return r.niveau;
  }
  return '';
}

/** Heures pendant lesquelles on n'envoie pas deux fois la même alerte
 *  pour le même client. Mets 0 pour désactiver l'anti-doublon. */
var ANTI_DOUBLON_HEURES = 12;

/** Plafonds d'e-mails par jour (le quota Gmail est d'environ 100 par jour). */
var MAX_MAILS_PAR_CLIENT_PAR_JOUR = 3;
var MAX_MAILS_TOTAL_PAR_JOUR = 20;

/** Le résumé hebdomadaire s'écrit toujours dans le classeur, mais ne
 *  déclenche une alerte et un e-mail que sous ce taux de respect. */
var SEUIL_RESPECT_MAIL_PCT = 70;

var LONGUEUR_MAX_TEXTE = 500;

/** Colonnes attendues. Si elles manquent, migrer() les ajoute à la FIN,
 *  sans jamais décaler celles qui existent déjà. */
var ENTETES_JOURNAL = ['Reçu le', 'Client', 'Type', 'Date séance', 'Créneau',
                       'Lieu', 'Heure réelle', 'Retard', 'Durée', 'RPE',
                       'Détail', 'Statut', 'Motif', 'Message', 'Brut',
                       'Note', 'Semaine', 'Tenus', 'Tranchés', 'Manqués',
                       'Décalés', '% respect (4 sem.)'];
var ENTETES_ALERTES = ['Reçu le', 'Client', 'Type', 'Détail', 'Traité', 'Niveau', 'Statut'];
var ENTETES_ERREURS = ['Recu le', 'Erreur', 'Donnees brutes'];
var ENTETES_ADHERENCE = ['Reçu le', 'Client', 'Semaine', 'Tenus', 'Tranchés',
                         'Manqués', 'Décalés', '% respect (4 sem.)'];

/** Correspondance entre les champs envoyés par l'application (après
 *  nettoyage) et les en-têtes du Journal. */
var CHAMPS = {
  client:      'Client',
  type:        'Type',
  date:        'Date séance',
  creneau:     'Créneau',
  lieu:        'Lieu',
  heureReelle: 'Heure réelle',
  retard:      'Retard',
  dureeMin:    'Durée',
  rpe:         'RPE',
  motif:       'Motif',
  message:     'Message',
  note:        'Note',
  weekKey:     'Semaine',
  honored:     'Tenus',
  resolved:    'Tranchés',
  missed:      'Manqués',
  shifted:     'Décalés',
  pct:         '% respect (4 sem.)'
};

/* ------------------------------------------------------------ POINT D'ENTRÉE */

function doPost(e) {
  var verrou = LockService.getScriptLock();
  try {
    verrou.waitLock(20000);
  } catch (err) {
    // Trop d'envois simultanés : l'application renverra l'événement.
    return reponse(false, 'occupe');
  }
  try {
    // Authentification AVANT toute écriture : un envoi refusé ne laisse
    // aucune trace dans le classeur (sinon n'importe qui pourrait remplir
    // l'onglet Erreurs avec l'ancienne adresse /exec).
    var auth = authentifier(lireCorps(e));
    if (!auth.ok) return reponse(false, auth.erreur);
    var recu = auth.recu;
    // v2.6 : questionnaire Feu Vert. Traité À PART : jamais dans le Journal,
    // les Alertes ni l'onglet Erreurs (il contient une donnée de santé).
    if (recu.type === TYPE_RESERVATION_FV) return reponse(enregistrerReservationFeuVert(recu));
    // v2.9 : vente Stripe d'une carte DÉCLIC. Traitée À PART : le code et
    // l'e-mail de l'acheteur n'entrent jamais dans le Journal ni dans Erreurs.
    if (recu.type === TYPE_VENTE_DECLIC) {
      // Envoie un e-mail à une adresse reçue : seulement sur enveloppe
      // signée par le Worker, jamais en clair (même EXIGER_SECRET = false).
      if (!auth.signe) return reponse(false, 'non-autorise');
      try {
        return reponse(enregistrerVenteDeclic(recu));
      } catch (err) {
        // Jamais le corps (code, e-mail de l'acheteur) : la référence seule.
        journaliserErreur('Vente DÉCLIC : erreur (référence ' + String(recu.reference || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) + ')', '');
        return reponse(false, 'erreur');
      }
    }
    if (TYPES_AUTORISES.indexOf(String(recu.type || '')) === -1) {
      journaliserErreur('Type inconnu : ' + court(recu.type), JSON.stringify(nettoyer(recu)));
      return reponse(false, 'type-inconnu');
    }

    var data = nettoyer(recu);
    journaliser(data);
    if (data.type === 'resume_hebdo') {
      try { majAdherence(); } catch (err) { journaliserErreur('Adherence : ' + err, ''); }
    }

    if (doitAlerter(data)) {
      consignerAlerte(data);
      // L'événement est enregistré : un échec d'e-mail ne doit pas le faire
      // renvoyer par l'application, sinon il serait écrit deux fois.
      try {
        var adresse = adresseCoach();
        if (/@exemple\.com$/.test(adresse)) {
          journaliserErreur('EMAIL_COACH non renseigné : alerte non envoyée', JSON.stringify(data));
        } else if (mailSelonNiveau(data) && doitEnvoyerMail(data) && peutEnvoyerMail(data.client)) {
          var m = composerMail(data);
          MailApp.sendEmail(adresse, m.sujet, m.corps);
          marquerEnvoi(data);
        }
      } catch (err) {
        journaliserErreur('E-mail non envoyé : ' + err, JSON.stringify(data));
      }
    }
    return reponse(true);

  } catch (err) {
    journaliserErreur(String(err), brutSansSecret(e));
    // ok: false → le proxy répond une erreur, l'application garde
    // l'événement en file et le renverra.
    return reponse(false, 'erreur');
  } finally {
    verrou.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput(
    'Synchro Coach Neiram active (v2.9). Utiliser POST.');
}

/* ------------------------------------------------------------------ LECTURE */

function lireCorps(e) {
  if (!e || !e.postData || !e.postData.contents) return null;
  try {
    var d = JSON.parse(e.postData.contents);
    return d && typeof d === 'object' ? d : null;
  } catch (err) { return null; }
}

/** Le corps reçu, sans le secret, pour l'onglet Erreurs. */
function brutSansSecret(e) {
  try {
    var contenu = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    try {
      var d = JSON.parse(contenu);
      // « charge » (enveloppe v2) peut contenir un code DÉCLIC ou un e-mail :
      // jamais recopiée dans Erreurs.
      if (d && typeof d === 'object') { delete d.secret; if ('charge' in d) d.charge = '(masquée)'; return JSON.stringify(d).slice(0, 2000); }
    } catch (err) { /* pas du JSON : on masque ce qui ressemble au secret */ }
    return String(contenu).replace(/"secret"\s*:\s*"[^"]*"/g, '"secret":"***"').slice(0, 2000);
  } catch (err) { return ''; }
}

/* ------------------------------------------------------------------ SECRET */

function secretAttendu() {
  return PropertiesService.getScriptProperties().getProperty(PROPRIETE_SECRET) || '';
}

function secretValide(fourni) {
  var attendu = secretAttendu();
  return attendu !== '' && egaliteConstante(String(fourni || ''), attendu);
}

/** Comparaison en temps constant. */
function egaliteConstante(a, b) {
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function hmacHex(secret, message) {
  var octets = Utilities.computeHmacSha256Signature(message, secret, Utilities.Charset.UTF_8);
  return octets.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/**
 * Qui a envoyé cet événement ? Rend { ok: true, recu } ou { ok: false, erreur }.
 *
 * Format v2 (proxy v2.2) : { v: 2, ts, nonce, charge, sig } où
 * sig = HMAC-SHA256(secret, 'v2.' + ts + '.' + nonce + '.' + charge).
 * Contrôles, dans cet ordre : forme, signature (secret actuel ou
 * précédent), fraîcheur, nonce jamais vu. Le nonce n'est mémorisé
 * qu'après une signature valide : un inconnu ne peut pas remplir la mémoire.
 *
 * Limite connue : la mémoire des nonces (CacheService) peut être vidée
 * plus tôt par Google. La fenêtre de 5 minutes borne alors le rejeu.
 */
function authentifier(corps) {
  if (!corps) return { ok: false, erreur: 'json-invalide' };

  if (corps.v === 2) {
    if (typeof corps.ts !== 'number' || !/^[0-9a-f]{32}$/.test(String(corps.nonce)) ||
        typeof corps.charge !== 'string' || corps.charge.length > 20000 ||
        !/^[0-9a-f]{64}$/.test(String(corps.sig))) {
      return { ok: false, erreur: 'signature-invalide' };
    }
    var message = 'v2.' + corps.ts + '.' + corps.nonce + '.' + corps.charge;
    var props = PropertiesService.getScriptProperties();
    var secrets = [props.getProperty(PROPRIETE_SECRET), props.getProperty(PROPRIETE_SECRET_PRECEDENT)]
      .filter(function (s) { return s; });
    if (!secrets.length) return { ok: false, erreur: 'non-autorise' };
    var signe = secrets.some(function (s) { return egaliteConstante(hmacHex(s, message), corps.sig); });
    if (!signe) return { ok: false, erreur: 'signature-invalide' };
    if (Math.abs(Date.now() - corps.ts) > FENETRE_SIGNATURE_MS) return { ok: false, erreur: 'horodatage-expire' };
    var cache = CacheService.getScriptCache();
    if (cache.get('nonce:' + corps.nonce)) return { ok: false, erreur: 'rejeu' };
    cache.put('nonce:' + corps.nonce, '1', MEMOIRE_NONCE_S);
    var recu;
    try { recu = JSON.parse(corps.charge); } catch (err) { return { ok: false, erreur: 'json-invalide' }; }
    if (!recu || typeof recu !== 'object') return { ok: false, erreur: 'json-invalide' };
    return { ok: true, recu: recu, signe: true };
  }

  // Ancien format (proxy v2.1) : secret en clair dans le corps.
  if (!EXIGER_SECRET) return { ok: true, recu: corps };
  if (ACCEPTER_SECRET_EN_CLAIR && secretValide(corps.secret)) return { ok: true, recu: corps };
  return { ok: false, erreur: 'non-autorise' };
}

/**
 * À lancer UNE FOIS : crée un secret aléatoire, le range dans les
 * propriétés du script et l'affiche pour que tu le recopies dans Cloudflare.
 * Si un secret existe déjà, il est seulement réaffiché (rien ne change).
 */
function genererSecret() {
  var props = PropertiesService.getScriptProperties();
  var actuel = props.getProperty(PROPRIETE_SECRET);
  if (!actuel) {
    actuel = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty(PROPRIETE_SECRET, actuel);
  }
  afficher('Secret de synchro (à coller dans Cloudflare, variable COACH_SYNC_SECRET) :\n\n' + actuel);
  return actuel;
}

/**
 * Rotation du secret, sans coupure :
 *   1. lancer tournerSecret() : un nouveau secret est créé et affiché,
 *      l'ancien reste accepté ;
 *   2. le coller dans Cloudflare (COACH_SYNC_SECRET) ;
 *   3. vérifier qu'un pointage arrive, puis lancer oublierAncienSecret().
 * À faire si le secret a pu être vu, et au moins une fois par an.
 */
function tournerSecret() {
  var props = PropertiesService.getScriptProperties();
  var actuel = props.getProperty(PROPRIETE_SECRET);
  if (actuel) props.setProperty(PROPRIETE_SECRET_PRECEDENT, actuel);
  var nouveau = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  props.setProperty(PROPRIETE_SECRET, nouveau);
  afficher('Nouveau secret (à coller dans Cloudflare, COACH_SYNC_SECRET). L\'ancien reste accepté jusqu\'à oublierAncienSecret() :\n\n' + nouveau);
  return nouveau;
}

function oublierAncienSecret() {
  PropertiesService.getScriptProperties().deleteProperty(PROPRIETE_SECRET_PRECEDENT);
  afficher('Ancien secret oublié : seul le secret actuel est accepté.');
}

/* ---------------------------------------------------------------- NETTOYAGE */

/** Recopie champ par champ en plafonnant chaque texte : le secret et tout
 *  champ inattendu restent dehors. */
function nettoyer(d) {
  var propre = {
    type: court(d.type),
    client: court(d.client) || 'Client sans prénom',
    date: court(d.date),
    creneau: court(d.creneau),
    lieu: court(d.lieu),
    heureReelle: court(d.heureReelle),
    retard: d.retard === true || d.retard === 'true' ? 'oui' : '',
    maintien: d.maintien === true || d.maintien === 'true',
    dureeMin: nombre(d.dureeMin),
    rpe: nombre(d.rpe),
    ecartMin: nombre(d.ecartMin),
    motif: court(d.motif),
    message: court(d.message),
    note: court(d.note),
    weekKey: court(d.weekKey),
    nbManquees: nombre(d.nbManquees),
    nbDecalages: nombre(d.nbDecalages),
    honored: nombre(d.honored),
    resolved: nombre(d.resolved),
    missed: nombre(d.missed),
    shifted: nombre(d.shifted),
    pct: nombre(d.pct),
    nbJours: nombre(d.nbJours)
  };
  propre.creneauxManques = creneauxCourts(d.creneauxManques);
  propre.creneauxDecales = creneauxCourts(d.creneauxDecales);
  // v2.5 : le niveau reçu s'il est valide, sinon celui de la table.
  propre.niveau = niveauParDefaut({ type: propre.type, niveau: court(d.niveau),
                                    nbJours: propre.nbJours, nbManquees: propre.nbManquees });
  return propre;
}

function court(v) {
  if (v === undefined || v === null) return '';
  return String(v).slice(0, LONGUEUR_MAX_TEXTE);
}

function nombre(v) {
  if (v === undefined || v === null || v === '') return '';
  var n = Number(v);
  return isNaN(n) ? '' : n;
}

/** Renvoie [] quand ce n'est pas un tableau. */
function creneauxCourts(liste) {
  if (Object.prototype.toString.call(liste) !== '[object Array]') return [];
  return liste.slice(0, 20).map(function (m) {
    m = m || {};
    return { jour: court(m.jour), heure: court(m.heure), date: court(m.date), lieu: court(m.lieu) };
  });
}

/** Un texte qui commence par = + - @ serait lu comme une formule par le
 *  classeur : on le préfixe d'une apostrophe pour qu'il reste du texte. */
function sansFormule(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

/* --------------------------------------------------------- FEUILLES & ÉCRITURE */

function feuille(nom, entetes) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    sh.appendRow(entetes);
    sh.getRange(1, 1, 1, entetes.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Lit la ligne 1 et renvoie { 'Nom de colonne': index0 } */
function indexEntetes(sh) {
  var derniere = Math.max(sh.getLastColumn(), 1);
  var row = sh.getRange(1, 1, 1, derniere).getValues()[0];
  var map = {};
  for (var i = 0; i < row.length; i++) {
    var k = String(row[i]).trim();
    if (k) map[k] = i;
  }
  return map;
}

/**
 * Écrit une ligne en se repérant sur les EN-TÊTES, jamais sur des positions.
 * Une colonne absente est créée à la fin de la feuille.
 */
function ecrireParEntetes(sh, valeurs) {
  var map = indexEntetes(sh);

  for (var nom in valeurs) {
    if (!(nom in map)) {
      var col = sh.getLastColumn() + 1;
      sh.getRange(1, col).setValue(nom).setFontWeight('bold');
      map[nom] = col - 1;
    }
  }

  var largeur = sh.getLastColumn();
  var ligne = new Array(largeur);
  for (var i = 0; i < largeur; i++) ligne[i] = '';
  for (var cle in valeurs) ligne[map[cle]] = sansFormule(valeurs[cle]);

  sh.appendRow(ligne);
  return sh.getLastRow();
}

/* ---------------------------------------------------------------- JOURNAL */

function journaliser(d) {
  var sh = feuille(F_JOURNAL, ENTETES_JOURNAL);
  var v = { 'Reçu le': new Date(), 'Brut': JSON.stringify(d).slice(0, 5000) };

  for (var champ in CHAMPS) {
    if (d[champ] !== undefined && d[champ] !== null && d[champ] !== '') {
      v[CHAMPS[champ]] = d[champ];
    }
  }
  // Un pointage est une séance tenue ; une séance maintien le dit.
  if (d.type === 'pointage') v['Statut'] = d.maintien ? 'tenu (maintien)' : 'tenu';
  // v2.8 : séance du programme DÉCLIC.
  if (d.type === 'declic') v['Statut'] = 'tenu';
  // Colonne Détail lisible d'un coup d'œil.
  var detail = d.message || d.note || d.motif || (d.maintien ? 'séance maintien' : '');
  if (detail) v['Détail'] = detail;

  ecrireParEntetes(sh, v);
}

function journaliserErreur(message, donneesBrutes) {
  try {
    var sh = feuille(F_ERREURS, ENTETES_ERREURS);
    ecrireParEntetes(sh, {
      'Recu le': new Date(),
      'Erreur': String(message).slice(0, LONGUEUR_MAX_TEXTE),
      'Donnees brutes': donneesBrutes || ''
    });
  } catch (e) { /* dernier recours : on ne casse pas la réponse */ }
}

/* ---------------------------------------------------------------- ALERTES */

function doitAlerter(d) {
  var t = String(d.type || '');
  if (t === 'resume_hebdo') return d.pct !== '' && d.pct < SEUIL_RESPECT_MAIL_PCT;
  return t.indexOf('alerte') === 0 ||
         t === 'semaine_difficile' ||
         t === 'justification' ||
         // Feu Vert : chaque check-in du lundi entre dans l'onglet Alertes
         // (niveau info, donc sans mail) pour pointer les réponses du jour.
         t === 'checkin_feu_vert';
}

function consignerAlerte(d) {
  var sh = feuille(F_ALERTES, ENTETES_ALERTES);
  // Par en-têtes : sur l'onglet du coach (5 colonnes), « Niveau » et
  // « Statut » se créent à la fin si migrer() n'a pas encore tourné.
  var ligne = ecrireParEntetes(sh, {
    'Reçu le': new Date(),
    'Client': d.client || '',
    'Type': d.type || '',
    'Détail': d.message || d.motif || '',
    'Traité': false,
    'Niveau': d.niveau || '',
    'Statut': 'nouveau'
  });

  // Case à cocher, pour que tu puisses pointer ce que tu as traité.
  var map = indexEntetes(sh);
  if ('Traité' in map) {
    sh.getRange(ligne, map['Traité'] + 1)
      .insertCheckboxes()
      .setValue(false);
  }
  if ('Statut' in map) {
    sh.getRange(ligne, map['Statut'] + 1).setDataValidation(regleStatut());
  }
}

/** Liste déroulante de la colonne Statut. */
function regleStatut() {
  return SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUTS, true)
    .setAllowInvalid(false)
    .build();
}

/** v2.5 : un mail seulement pour une alerte attention ou critique. */
function mailSelonNiveau(d) {
  return NIVEAUX_AVEC_MAIL.indexOf(String(d.niveau || '')) !== -1;
}

/* ------------------------------------------------------------ ANTI-DOUBLON */

function cleDoublon(d) {
  return 'ALERTE::' + String(d.client || '?') + '::' + String(d.type || '?');
}

/**
 * Une alerte de créneaux manqués est un ÉTAT, pas un événement : tant que
 * la condition reste vraie, l'application peut la renvoyer.
 */
function doitEnvoyerMail(d) {
  if (!ANTI_DOUBLON_HEURES) return true;
  var props = PropertiesService.getScriptProperties();
  var dernier = props.getProperty(cleDoublon(d));
  if (!dernier) return true;
  var ecoule = (new Date().getTime() - Number(dernier)) / 3600000;
  return ecoule >= ANTI_DOUBLON_HEURES;
}

function marquerEnvoi(d) {
  PropertiesService.getScriptProperties()
    .setProperty(cleDoublon(d), String(new Date().getTime()));
}

/** À lancer si tu veux forcer le renvoi immédiat de toutes les alertes. */
function reinitialiserAntiDoublon() {
  var props = PropertiesService.getScriptProperties();
  var toutes = props.getProperties();
  var n = 0;
  for (var k in toutes) {
    if (k.indexOf('ALERTE::') === 0) { props.deleteProperty(k); n++; }
  }
  afficher(n + ' verrou(s) anti-doublon supprimé(s).');
}

/* ---------------------------------------------------------- PLAFOND D'E-MAILS */

/**
 * Compteur d'e-mails du jour, rangé dans les propriétés du script.
 * Renvoie false quand un plafond est atteint : l'alerte reste écrite dans
 * l'onglet Alertes, seul l'e-mail est supprimé.
 */
function peutEnvoyerMail(client) {
  var props = PropertiesService.getScriptProperties();
  var aujourdHui = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var etat;
  try {
    etat = JSON.parse(props.getProperty('quota_mails') || '{}');
  } catch (err) {
    etat = {};
  }
  if (etat.jour !== aujourdHui) etat = { jour: aujourdHui, total: 0, clients: {} };

  var parClient = etat.clients[client] || 0;
  if (etat.total >= MAX_MAILS_TOTAL_PAR_JOUR) return false;
  if (parClient >= MAX_MAILS_PAR_CLIENT_PAR_JOUR) return false;

  etat.total += 1;
  etat.clients[client] = parClient + 1;
  props.setProperty('quota_mails', JSON.stringify(etat));
  return true;
}

/* ------------------------------------------------------------------- MAILS */

function listeCreneaux(liste) {
  return (liste || []).map(function (m) {
    return '  - ' + m.jour + ' ' + m.heure + (m.date ? ' (' + m.date + ')' : '') + (m.lieu ? ' — ' + m.lieu : '');
  }).join('\n');
}

function composerMail(d) {
  var client = d.client || 'Un client';
  var detail = d.message || d.motif || '';
  var t = String(d.type || '');
  var sujet, corps;

  if (t === 'alerte_seances_manquees') {
    var n = d.nbManquees || (d.creneauxManques || []).length || 2;
    sujet = '[Coach] ' + client + ' : ' + n + ' créneaux manqués';
    corps = client + ' a manqué ' + n + ' créneaux sur les 14 derniers jours.\n\n' +
      (d.creneauxManques && d.creneauxManques.length ? listeCreneaux(d.creneauxManques) + '\n\n' : '') +
      'Reprends contact aujourd\'hui, pas la semaine prochaine. ' +
      'Le sujet à traiter est le créneau, pas le programme.';

  } else if (t === 'alerte_decalages') {
    var nd = d.nbDecalages || (d.creneauxDecales || []).length;
    sujet = '[Coach] ' + client + ' : ' + nd + ' créneaux décalés';
    corps = client + ' a décalé ou rattrapé ' + nd + ' créneaux sur les 4 dernières semaines.\n\n' +
      (d.creneauxDecales && d.creneauxDecales.length ? listeCreneaux(d.creneauxDecales) + '\n\n' : '') +
      'Les séances ont bien eu lieu : c\'est l\'horaire qui ne tient plus. ' +
      'Reprends la cartographie de sa semaine au lieu d\'ajuster le programme.';

  } else if (t === 'resume_hebdo') {
    sujet = '[Coach] ' + client + ' : taux de respect à ' + d.pct + ' %';
    corps = client + ' est à ' + d.pct + ' % de respect de ses créneaux sur 4 semaines (' +
      d.honored + ' tenus sur ' + d.resolved + ' tranchés, ' + d.missed + ' manqués, ' +
      d.shifted + ' décalés).\n\n' +
      'Sous ' + SEUIL_RESPECT_MAIL_PCT + ' %, le créneau lui-même est en cause plus souvent que la motivation.';

  } else if (t === 'alerte_sommeil_stress') {
    sujet = '[Coach] ' + client + ' : sommeil ou stress à surveiller';
    corps = client + ' : signal d\'alerte dans son suivi sommeil et stress.\n\n' +
      (detail ? detail + '\n\n' : '') +
      'L\'appli lui a conseillé d\'en parler à son médecin si ça continue. ' +
      'De ton côté : un message bienveillant, et une charge allégée cette semaine si besoin.';

  } else if (t === 'alerte_declic_fin') {
    sujet = '[Coach] ' + client + ' : fin de carte DÉCLIC';
    corps = client + ' : ' + (detail || 'carte DÉCLIC bientôt terminée') + '\n\n' +
      'C\'est le moment de lui proposer un suivi : les 99 € de sa carte sont déduits de son 1er mois ' +
      's\'il démarre dans les 15 jours suivant son bilan.';

  } else if (t === 'alerte_inactivite') {
    var nj = d.nbJours || '';
    sujet = '[Coach] ' + client + ' : aucune saisie depuis ' + nj + ' jours';
    corps = client + ' n\'a rien noté dans l\'appli (repas, séance, pesée, journal) ' +
      'depuis ' + nj + ' jours.\n\n' +
      'Un message court et sans reproche aujourd\'hui : demande-lui comment se passe sa semaine, ' +
      'pas pourquoi il ne note plus.';

  } else if (t === 'alerte_poids') {
    sujet = '[Coach] ' + client + ' : tendance du poids';
    corps = client + ' : ' + (detail || 'tendance du poids à regarder') + '.\n\n' +
      'Regarde la courbe dans son prochain bilan avant de toucher aux calories : ' +
      'eau, sel, cycle et sommeil font bouger la balance d\'une semaine à l\'autre.';

  } else if (t === 'alerte_nutrition') {
    sujet = '[Coach] ' + client + ' : nutrition hors cible';
    corps = client + ' : ' + (detail || 'nutrition hors cible plusieurs jours') + '.\n\n' +
      'Une question simple d\'abord : la cible lui paraît-elle tenable ? ' +
      'Ajuster un repas type vaut mieux qu\'un sermon.';

  } else if (t === 'alerte_semaines_difficiles') {
    sujet = '[Coach] ' + client + ' : 2 semaines maintien d\'affilée';
    corps = client + ' est passé en mode maintien deux semaines consécutives' +
      (d.motif ? ' (motif : ' + d.motif + ')' : '') + '.\n\n' +
      'Le créneau actuel ne tient plus. Propose-lui d\'en changer ' +
      'plutôt que de réduire encore le volume.';

  } else if (t === 'justification') {
    sujet = '[Coach] ' + client + ' : créneau manqué justifié';
    corps = client + ' a signalé lui-même un créneau manqué.\n\n' +
      (detail ? detail + '\n\n' : '') +
      'Il a fait la démarche : réponds vite et sans reproche. ' +
      'Un accusé de réception en deux lignes suffit à garder la chaîne.';

  } else if (t === 'semaine_difficile') {
    sujet = '[Coach] ' + client + ' : semaine basculée en maintien';
    corps = client + ' a basculé sa semaine en format maintien' +
      (d.motif ? ' (motif : ' + d.motif + ')' : '') + '.\n\n' +
      'Rien à corriger : c\'est le protocole qui fonctionne. ' +
      'Un message court pour le confirmer, et on remonte la semaine prochaine.';

  } else {
    sujet = '[Coach] ' + client + ' : ' + (t || 'événement');
    corps = 'Événement reçu depuis l\'application.\n\n' +
      'Client : ' + client + '\n' +
      'Type : ' + t + '\n\n' + detail;
  }

  corps += '\n\n—\nOnglet Alertes du classeur, colonne Statut : passe la ligne à ' +
           '« vu », puis « traité » une fois que tu as écrit au client (ou coche Traité).';

  // v2.5 : le niveau dans l'objet, juste après « [Coach] ».
  var marque = d.niveau === 'critique' ? '🔴 ' : (d.niveau === 'attention' ? '⚠️ ' : '');
  if (marque && sujet.indexOf('[Coach] ') === 0) sujet = '[Coach] ' + marque + sujet.slice(8);

  return { sujet: sujet, corps: corps };
}

/* --------------------------------------------------------------- ADHERENCE */

/**
 * Recalcule l'onglet Adherence à partir des résumés hebdomadaires du
 * Journal : une ligne par client et par semaine, le dernier résumé reçu
 * faisant foi. Les chiffres portent sur les 4 dernières semaines (c'est ce
 * que calcule l'application). Renvoie le nombre de lignes écrites.
 */
function majAdherence() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var j = ss.getSheetByName(F_JOURNAL);
  if (!j || j.getLastRow() < 2) return 0;

  var map = indexEntetes(j);
  var requis = ['Reçu le', 'Client', 'Type', 'Semaine', 'Tenus', 'Tranchés', 'Manqués', 'Décalés', '% respect (4 sem.)'];
  for (var q = 0; q < requis.length; q++) if (!(requis[q] in map)) return 0;

  var lignes = j.getRange(2, 1, j.getLastRow() - 1, j.getLastColumn()).getValues();
  var dernier = {}, ordre = [];
  for (var r = 0; r < lignes.length; r++) {
    var l = lignes[r];
    if (String(l[map['Type']]) !== 'resume_hebdo') continue;
    var client = String(l[map['Client']] == null ? '' : l[map['Client']]).trim();
    var sem = texteSemaine(l[map['Semaine']]);
    if (!client || !sem) continue;
    var cle = client + '|' + sem;
    if (!dernier[cle]) ordre.push(cle);
    dernier[cle] = l; // le plus récent l'emporte (le Journal est chronologique)
  }

  ordre.sort(function (a, b) {
    var sa = a.split('|')[1], sb = b.split('|')[1];
    if (sa !== sb) return sa < sb ? -1 : 1;
    return a < b ? -1 : (a > b ? 1 : 0);
  });

  var sortie = ordre.map(function (cle) {
    var l = dernier[cle];
    var pct = l[map['% respect (4 sem.)']];
    return [l[map['Reçu le']], l[map['Client']], l[map['Semaine']],
            l[map['Tenus']], l[map['Tranchés']], l[map['Manqués']], l[map['Décalés']],
            pct === '' ? '' : Number(pct) / 100];
  });

  var sh = feuille(F_ADHERENCE, ENTETES_ADHERENCE);
  // En-têtes remis à jour à chaque calcul (la v2 avait « Résolus »).
  sh.getRange(1, 1, 1, ENTETES_ADHERENCE.length).setValues([ENTETES_ADHERENCE]).setFontWeight('bold');
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, ENTETES_ADHERENCE.length).clearContent();
  }
  if (sortie.length) {
    sh.getRange(2, 1, sortie.length, ENTETES_ADHERENCE.length).setValues(sortie);
    sh.getRange(2, 8, sortie.length, 1).setNumberFormat('0%');
  }
  return sortie.length;
}

/** Le classeur transforme « 2026-09-07 » en date : on revient au texte
 *  ISO pour regrouper et trier les semaines correctement. */
function texteSemaine(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v == null ? '' : v).trim();
}

/** À lancer à la main depuis l'éditeur pour vérifier. */
function testerAdherence() {
  var n = majAdherence();
  afficher('Adherence : ' + n + ' ligne(s) recalculée(s)');
}

/* ---------------------------------------------- RÉSERVATIONS FEU VERT (v2.6) */

/**
 * Questionnaire d'admission de la page Feu Vert, relayé par le Worker
 * (route /reservation-feu-vert, déjà validé champ par champ là-bas, revalidé
 * ici). Une ligne dans l'onglet « Feu Vert – Réservations » et un mail
 * court au coach : prénom et parcours indicatif, plus le lien de l'onglet.
 * Le mail ne contient NI email, NI téléphone, NI la réponse à la question 7
 * (contre-indication médicale) : ces données restent dans le classeur.
 *
 * Conservation : 12 mois au plus après l'envoi (politique de
 * confidentialité Feu Vert, point 2.1). purgerReservationsFeuVert() efface
 * les lignes plus anciennes ; elle tourne à chaque réservation et, en plus,
 * chaque jour grâce au déclencheur à créer une fois (voir worker/README.md).
 */
var TYPE_RESERVATION_FV = 'reservation_feu_vert';
var F_RESERVATIONS_FV = 'Feu Vert – Réservations';
var CONSERVATION_RESERVATIONS_JOURS = 365;
var MAX_MAILS_RESERVATION_PAR_JOUR = 30;
var ENTETES_RESERVATIONS_FV = ['Reçu le', 'Prénom', 'Parcours indicatif', 'Email', 'Téléphone',
  'Instagram', 'Niveau', 'Blocages', 'Objectif', 'Créneaux', 'Lieu', 'Salle / matériel',
  'Contre-indication (oui/non)', 'Suivi présentiel', 'Tableau de régularité', 'Pseudo',
  'Binôme', 'Consentement', 'Statut'];

var CHOIX_RESERVATION_FV = {
  niveau: ["Je n'ai jamais pratiqué", "J'ai arrêté depuis plus d'un an", 'Je pratique depuis moins de 6 mois', 'Je pratique depuis plus de 6 mois'],
  objectif: ['Apprendre les bons gestes', "Me sentir à l'aise en salle", 'Reprendre une routine', 'Me renforcer', 'Autre'],
  lieu: ['En salle, abonnement en cours', 'En salle, abonnement prévu avant janvier', 'À la maison uniquement'],
  contreIndication: ['Oui', 'Non']
};

function texteResa(v, max) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, max);
}

function listeResa(v) {
  if (Object.prototype.toString.call(v) !== '[object Array]') return '';
  return v.slice(0, 10).map(function (x) { return texteResa(x, 120); }).join(' ; ');
}

/**
 * Prénom pour le mail (v2.7) : lettres (accents compris), espaces, tirets et
 * apostrophes. Tout ce qui ressemble à un lien (http, www, ://) est retiré
 * AVANT le filtrage, pour qu'un « www.site.fr » ne devienne pas « wwwsitefr ».
 */
function prenomPourMail(prenom) {
  var t = String(prenom || '')
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S*/gi, ' ')
    .replace(/:\/\//g, ' ')
    .replace(/https?/gi, ' ')
    .replace(/www\.?\S*/gi, ' ');
  t = t.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ' -]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t || '(prénom illisible)';
}

var CLE_EMPREINTES_RESA = 'resa_fv_empreintes';
// 250 empreintes de 24 caractères ≈ 7 Ko : sous la limite de 9 Ko d'une propriété de script.
var MAX_EMPREINTES_RESA = 250;

/** Empreinte hexadécimale (SHA-256 tronqué à 24 caractères) de « email:jour ». Jamais l'email en clair. */
function empreinteReservation(email, jour) {
  var octets = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    String(email || '').trim().toLowerCase() + ':' + jour, Utilities.Charset.UTF_8);
  return octets.map(function (o) { return ('0' + (o & 0xff).toString(16)).slice(-2); }).join('').slice(0, 24);
}

/** Empreinte de l'identifiant de demande envoyé par la page ('' si absent ou mal formé). */
function empreinteIdDemande(id, jour) {
  var t = String(id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(t)) return '';
  var octets = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    'id:' + t + ':' + jour, Utilities.Charset.UTF_8);
  return octets.map(function (o) { return ('0' + (o & 0xff).toString(16)).slice(-2); }).join('').slice(0, 24);
}

/** Empreintes du jour (les jours précédents sont oubliés). */
function lireEmpreintesResa(jour) {
  var etat;
  try { etat = JSON.parse(PropertiesService.getScriptProperties().getProperty(CLE_EMPREINTES_RESA) || '{}'); } catch (err) { etat = {}; }
  if (!etat || etat.jour !== jour || Object.prototype.toString.call(etat.e) !== '[object Array]') etat = { jour: jour, e: [] };
  return etat;
}

/** Rend true si la réservation est écrite (le Worker répond alors ok). */
function enregistrerReservationFeuVert(r) {
  var empreinte = '';
  var empreinteId = '';
  var empreintes = null;
  try {
    var prenom = texteResa(r.prenom, 60);
    if (!prenom || !/@/.test(String(r.email || '')) || r.consentement !== true ||
        CHOIX_RESERVATION_FV.niveau.indexOf(r.niveau) === -1 ||
        CHOIX_RESERVATION_FV.objectif.indexOf(r.objectif) === -1 ||
        CHOIX_RESERVATION_FV.lieu.indexOf(r.lieu) === -1 ||
        CHOIX_RESERVATION_FV.contreIndication.indexOf(r.contreIndication) === -1) {
      journaliserErreur('Réservation Feu Vert refusée : champs invalides (détail non conservé)', '');
      return false;
    }
    // v2.7 — doublon (même email, même jour, ou même identifiant de demande
    // envoyé par la page) : déjà dans l'onglet, rien à réécrire ni à notifier. doPost tient déjà le verrou du script
    // (LockService) : pas de course entre la lecture et l'écriture des
    // empreintes. Sans empreinte lisible, on écrit (un doublon vaut mieux
    // qu'une demande perdue).
    try {
      var jour = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
      empreinte = empreinteReservation(r.email, jour);
      empreinteId = empreinteIdDemande(r.idDemande, jour);
      empreintes = lireEmpreintesResa(jour);
      if (empreintes.e.indexOf(empreinte) !== -1) return true;
      if (empreinteId && empreintes.e.indexOf(empreinteId) !== -1) return true;
    } catch (err) {
      empreinte = '';
      empreinteId = '';
      empreintes = null;
    }
    var blocages = listeResa(r.blocage);
    if (r.blocageAutre) blocages = blocages.replace('Autre', 'Autre : ' + texteResa(r.blocageAutre, 200));
    var objectif = r.objectif === 'Autre' && r.objectifAutre ? 'Autre : ' + texteResa(r.objectifAutre, 200) : r.objectif;
    var parcours = texteResa(r.parcoursIndicatif, 60);

    var sh = feuille(F_RESERVATIONS_FV, ENTETES_RESERVATIONS_FV);
    ecrireParEntetes(sh, {
      'Reçu le': new Date(),
      'Prénom': prenom,
      'Parcours indicatif': parcours,
      'Email': texteResa(r.email, 254),
      // Apostrophe : le classeur garde le 0 initial (sinon 0600… devient 600…).
      'Téléphone': r.telephone ? "'" + texteResa(r.telephone, 30) : '',
      'Instagram': texteResa(r.instagram, 60),
      'Niveau': r.niveau,
      'Blocages': blocages,
      'Objectif': objectif,
      'Créneaux': listeResa(r.creneaux),
      'Lieu': r.lieu,
      'Salle / matériel': texteResa(r.salle, 200),
      'Contre-indication (oui/non)': r.contreIndication,
      'Suivi présentiel': r.presentiel === true ? 'Oui' : 'Non',
      'Tableau de régularité': r.tableau === true ? 'Oui' : 'Non',
      'Pseudo': texteResa(r.pseudo, 40),
      'Binôme': r.binome === true ? 'Oui' : 'Non',
      'Consentement': 'Oui (dont question 7)',
      'Statut': 'nouvelle'
    });
    if (empreinte && empreintes) {
      try {
        empreintes.e.push(empreinte);
        if (empreinteId) empreintes.e.push(empreinteId);
        if (empreintes.e.length > MAX_EMPREINTES_RESA) empreintes.e = empreintes.e.slice(-MAX_EMPREINTES_RESA);
        PropertiesService.getScriptProperties().setProperty(CLE_EMPREINTES_RESA, JSON.stringify(empreintes));
      } catch (err) { /* la ligne est écrite : un doublon possible, pas une perte */ }
    }
  } catch (err) {
    // Message seul : jamais les réponses (donnée de santé) dans Erreurs.
    journaliserErreur('Réservation Feu Vert non écrite : ' + String(err && err.message || err).slice(0, 200), '');
    return false;
  }

  // La ligne est écrite : la purge et le mail ne doivent plus faire échouer.
  try { purgerReservationsFeuVert(); } catch (err) { journaliserErreur('Purge Feu Vert : ' + err, ''); }
  try {
    var adresse = adresseCoach();
    if (/@exemple\.com$/.test(adresse)) {
      journaliserErreur('EMAIL_COACH non renseigné : notification Feu Vert non envoyée', '');
    } else if (peutNotifierReservation()) {
      var m = composerMailReservation(prenom, parcours, sh);
      MailApp.sendEmail(adresse, m.sujet, m.corps);
    }
  } catch (err) {
    journaliserErreur('Notification Feu Vert non envoyée : ' + err, '');
  }
  return true;
}

/** Mail de notification : prénom, parcours indicatif, lien. Rien d'autre. */
function composerMailReservation(prenom, parcours, sh) {
  // v2.7 : le prénom vient d'un formulaire public ; jamais de lien dans le mail.
  prenom = prenomPourMail(prenom);
  var lien = '';
  try { lien = SpreadsheetApp.getActiveSpreadsheet().getUrl() + '#gid=' + sh.getSheetId(); } catch (err) { lien = ''; }
  return {
    sujet: '[Feu Vert] Nouvelle réservation : ' + prenom,
    corps: 'Nouvelle réservation Feu Vert.\n\n' +
      'Prénom : ' + prenom + '\n' +
      'Parcours indicatif : ' + (parcours || '—') + '\n\n' +
      'Réponses complètes dans l\'onglet « ' + F_RESERVATIONS_FV + ' »' + (lien ? ' :\n' + lien : '.') + '\n\n' +
      'Ce mail ne contient volontairement ni coordonnées ni réponse à la question santé.\n' +
      'Pense à passer la colonne Statut à « contactée », « inscrite » ou « refusée ».'
  };
}

/** Plafond propre aux notifications Feu Vert (séparé des alertes clients). */
function peutNotifierReservation() {
  var props = PropertiesService.getScriptProperties();
  var aujourdHui = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var etat;
  try { etat = JSON.parse(props.getProperty('quota_mails_feu_vert') || '{}'); } catch (err) { etat = {}; }
  if (etat.jour !== aujourdHui) etat = { jour: aujourdHui, n: 0 };
  if (etat.n >= MAX_MAILS_RESERVATION_PAR_JOUR) return false;
  etat.n += 1;
  props.setProperty('quota_mails_feu_vert', JSON.stringify(etat));
  return true;
}

/**
 * Efface les réservations reçues il y a plus de 12 mois (365 jours).
 * À brancher sur un déclencheur quotidien (Déclencheurs > Ajouter >
 * purgerReservationsFeuVert, « Déclencheur horaire », « Jour »). Rend le
 * nombre de lignes effacées. Une ligne dont la date est illisible est gardée
 * et signalée dans Erreurs : à vérifier à la main.
 */
function purgerReservationsFeuVert() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(F_RESERVATIONS_FV);
  if (!sh || sh.getLastRow() < 2) return 0;
  var map = indexEntetes(sh);
  if (!('Reçu le' in map)) return 0;
  var col = map['Reçu le'];
  var limite = new Date().getTime() - CONSERVATION_RESERVATIONS_JOURS * 86400000;
  var valeurs = sh.getRange(2, col + 1, sh.getLastRow() - 1, 1).getValues();
  var effacees = 0;
  var illisibles = 0;
  // Du bas vers le haut : effacer une ligne ne décale pas celles qui restent à lire.
  for (var i = valeurs.length - 1; i >= 0; i--) {
    var v = valeurs[i][0];
    var t = v instanceof Date ? v.getTime() : (v === '' ? NaN : new Date(v).getTime());
    if (isNaN(t)) { illisibles++; continue; }
    if (t < limite) { sh.deleteRow(i + 2); effacees++; }
  }
  if (illisibles) journaliserErreur('Purge Feu Vert : ' + illisibles + ' ligne(s) sans date lisible, à vérifier', '');
  return effacees;
}

/* ------------------------------------------------------- OUTILS À LANCER À LA MAIN */

/**
 * À lancer UNE FOIS après installation.
 * Crée les onglets manquants, complète les en-têtes sans rien décaler,
 * et transforme la colonne Traité en cases à cocher.
 */
function migrer() {
  var rapport = [];

  var j = feuille(F_JOURNAL, ENTETES_JOURNAL);
  rapport.push('Journal : ' + completerEntetes(j, ENTETES_JOURNAL) + ' colonne(s) ajoutée(s)');

  var a = feuille(F_ALERTES, ENTETES_ALERTES);
  rapport.push('Alertes : ' + completerEntetes(a, ENTETES_ALERTES) + ' colonne(s) ajoutée(s)');

  var er = feuille(F_ERREURS, ENTETES_ERREURS);
  rapport.push('Erreurs : ' + completerEntetes(er, ENTETES_ERREURS) + ' colonne(s) ajoutée(s)');

  var ad = feuille(F_ADHERENCE, ENTETES_ADHERENCE);
  ad.getRange(1, 1, 1, ENTETES_ADHERENCE.length).setValues([ENTETES_ADHERENCE]);
  rapport.push('Adherence : en-têtes mis à jour');

  var map = indexEntetes(a);
  // v2.5 : liste déroulante sur toute la colonne Statut. Les anciennes
  // lignes restent SANS statut : le Dashboard se rabat sur « Traité ».
  if ('Statut' in map && a.getMaxRows() > 1) {
    a.getRange(2, map['Statut'] + 1, a.getMaxRows() - 1, 1).setDataValidation(regleStatut());
    rapport.push('Alertes : liste déroulante posée sur la colonne Statut');
  }
  if ('Traité' in map && a.getLastRow() > 1) {
    var plage = a.getRange(2, map['Traité'] + 1, a.getLastRow() - 1, 1);
    plage.insertCheckboxes();
    var vals = plage.getValues();
    for (var i = 0; i < vals.length; i++) {
      if (vals[i][0] === '' || vals[i][0] === null) vals[i][0] = false;
    }
    plage.setValues(vals);
    rapport.push('Alertes : colonne Traité passée en cases à cocher');
  }

  [j, a, er, ad].forEach(function (sh) {
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
  });

  afficher('Migration terminée\n\n' + rapport.join('\n'));
}

function completerEntetes(sh, attendus) {
  var map = indexEntetes(sh);
  var ajoutes = 0;
  for (var i = 0; i < attendus.length; i++) {
    if (!(attendus[i] in map)) {
      var col = sh.getLastColumn() + 1;
      sh.getRange(1, col).setValue(attendus[i]).setFontWeight('bold');
      map[attendus[i]] = col - 1;
      ajoutes++;
    }
  }
  return ajoutes;
}

/** Envoie un mail de test et écrit une ligne d'essai dans les deux onglets. */
function testerMail() {
  var faux = nettoyer({
    client: 'TEST — ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm:ss'),
    type: 'alerte_seances_manquees',
    nbManquees: 2,
    message: '2 créneaux manqués sur les 14 derniers jours.'
  });
  journaliser(faux);
  consignerAlerte(faux);
  var m = composerMail(faux);
  var adresse = adresseCoach();
  MailApp.sendEmail(adresse, m.sujet, m.corps);
  afficher('Mail de test envoyé à ' + adresse);
}

/** Affiche les en-têtes réellement présents, onglet par onglet. */
function verifier() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var lignes = [];
  ss.getSheets().forEach(function (sh) {
    var n = sh.getLastColumn();
    var e = n ? sh.getRange(1, 1, 1, n).getValues()[0].join(' | ') : '(vide)';
    lignes.push(sh.getName() + '\n   ' + e);
  });
  var propriete = PropertiesService.getScriptProperties().getProperty(PROPRIETE_EMAIL);
  lignes.push('Adresse d\'alerte : ' + (propriete && String(propriete).trim() ? 'propriété' :
              (/@exemple\.com$/.test(EMAIL_COACH) ? 'NON RENSEIGNÉE' : 'repli dans le code')));
  lignes.push('Secret en place : ' + (secretAttendu() ? 'oui' : 'NON') +
              ' · exigé : ' + (EXIGER_SECRET ? 'oui' : 'non') +
              ' · ancien format (secret en clair) accepté : ' + (ACCEPTER_SECRET_EN_CLAIR ? 'OUI, à couper' : 'non') +
              ' · ancien secret encore accepté : ' +
              (PropertiesService.getScriptProperties().getProperty(PROPRIETE_SECRET_PRECEDENT) ? 'oui' : 'non'));
  afficher(lignes.join('\n\n'));
}

/* ---------------------------------------------------------------- RÉPONSE */

/** { ok } est ce que lit le proxy : ok: false garde l'événement en file. */
function reponse(ok, erreur) {
  var corps = { ok: !!ok, statut: ok ? 'ok' : 'erreur' };
  if (erreur) corps.error = erreur;
  return ContentService
    .createTextOutput(JSON.stringify(corps))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Fenêtre dans le classeur si possible, sinon journal d'exécution. */
function afficher(message) {
  try { SpreadsheetApp.getUi().alert(message); }
  catch (err) { Logger.log(message); }
}

/* ------------------------------------------------- VENTE DÉCLIC (v2.9) */

/**
 * Vente Stripe d'une carte DÉCLIC (5 décembre 2026). Émise par le Worker
 * seulement (enveloppe signée), après un paiement vérifié par Stripe.
 *   1. l'acheteur reçoit son code par e-mail (texte validé par Marien) ;
 *   2. Marien reçoit une copie (code, bénéficiaire, référence) ;
 *   3. une ligne « vente_declic » dans Alertes, SANS code ni e-mail.
 * Une même vente (référence) n'est traitée qu'une fois. E-mail de
 * l'acheteur absent ou refusé : Marien reçoit un e-mail « [URGENT] » avec
 * le code à transmettre lui-même.
 */
var TYPE_VENTE_DECLIC = 'vente_declic';
var LIEN_APP = 'https://coachneiram.github.io/coach-neiram-app/';
var TEL_COACH = '06 75 35 90 69';

function mailVenteDeclic(code, beneficiaire) {
  var pour = beneficiaire ? ' pour ' + beneficiaire : '';
  return {
    sujet: 'Ta carte DÉCLIC Coach Neiram : ton code',
    corps:
      'Bonjour,\n\n' +
      'Merci pour ton achat ! Voici le code de la carte DÉCLIC' + pour + ' :\n\n' +
      '    ' + code + '\n\n' +
      'Pour démarrer :\n' +
      '1. Ouvre l\'application Coach Neiram : ' + LIEN_APP + '\n' +
      '2. Touche « J\'ai une carte DÉCLIC » et saisis le code.\n' +
      '3. Les 30 jours d\'accès démarrent à cette première activation : 8 séances guidées en salle et tes repères alimentaires.\n\n' +
      'Carte nominative valable 12 mois (cessible une fois). Si c\'est un cadeau, transmets ce message à la personne qui la reçoit.\n' +
      'Bonus : bilan réservé avant le 28/02/2027 = 1 séance offerte. Les 99 € sont déduits du 1er mois si un suivi est signé dans les 15 jours suivant le bilan.\n\n' +
      'Une question ? Réponds à cet e-mail ou écris-moi au ' + TEL_COACH + '.\n\n' +
      'Marien, Coach Neiram'
  };
}

function enregistrerVenteDeclic(v) {
  var code = String(v.code || '');
  var reference = String(v.reference || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
  if (!/^DECLIC-[A-HJ-NP-Z2-9]{6}$/.test(code) || !reference) {
    journaliserErreur('Vente DÉCLIC illisible (référence ' + reference + ')', '');
    return false;
  }
  var props = PropertiesService.getScriptProperties();
  var cle = 'vente_declic_' + reference;
  if (props.getProperty(cle)) return true; // déjà traitée : le Worker ne renverra plus
  var client = court(v.client).slice(0, 40);
  var beneficiaire = court(v.beneficiaire).replace(/[\r\n]/g, ' ').slice(0, 80);
  var email = String(v.email || '');
  var adresse = adresseCoach();
  var envoyeAcheteur = false;
  var copieEnvoyee = false;

  if (/^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>".]{2,24}$/.test(email)) {
    var m = mailVenteDeclic(code, beneficiaire);
    try {
      MailApp.sendEmail(email, m.sujet, m.corps, { name: 'Coach Neiram', replyTo: adresse });
      envoyeAcheteur = true;
    } catch (err) {
      // Adresse refusée, quota… : Marien reçoit le code (« [URGENT] »). Le
      // message d'erreur n'est pas noté : il peut contenir l'adresse.
      journaliserErreur('Vente DÉCLIC : e-mail à l\'acheteur non envoyé (référence ' + reference + ')', '');
    }
  }

  if (!/@exemple\.com$/.test(adresse)) {
    try {
      MailApp.sendEmail(
        adresse,
        (envoyeAcheteur ? '[Coach] Carte DÉCLIC vendue : ' : '[URGENT] Carte DÉCLIC vendue, code à transmettre : ') + client,
        'Carte DÉCLIC payée sur Stripe (référence …' + reference + ').\n' +
          'Bénéficiaire : ' + (beneficiaire || 'non précisé') + '\n' +
          'Code : ' + code + '\n\n' +
          (envoyeAcheteur
            ? 'Le code a été envoyé automatiquement par e-mail à l\'acheteur.'
            : 'Le code n\'a PAS pu être envoyé à l\'acheteur (e-mail absent ou refusé) : transmets-le-lui toi-même (Stripe → Paiements pour ses coordonnées).')
      );
      copieEnvoyee = true;
    } catch (err) {
      journaliserErreur('Copie de vente DÉCLIC non envoyée (référence ' + reference + ')', '');
    }
  }

  // Personne n'a reçu le code (Gmail en panne) : refus, le Worker retentera
  // et l'Espace coach affiche la vente en attente avec son code.
  if (!envoyeAcheteur && !copieEnvoyee) return false;

  // Marquage en échec : on répond quand même « ok » (un e-mail est parti),
  // sinon le Worker renverrait et l'acheteur recevrait un 2e e-mail.
  try {
    props.setProperty(cle, String(new Date().getTime()));
  } catch (err) { /* sans effet sur l'envoi déjà fait */ }
  try {
    consignerAlerte({
      type: TYPE_VENTE_DECLIC,
      client: client,
      niveau: envoyeAcheteur ? 'info' : 'critique',
      message: 'Carte DÉCLIC vendue (Stripe …' + reference + ')' + (envoyeAcheteur ? ' · code envoyé à l\'acheteur par e-mail' : ' · code À TRANSMETTRE (e-mail acheteur absent ou refusé)')
    });
  } catch (err) {
    journaliserErreur('Vente DÉCLIC : ligne Alertes non écrite (référence ' + reference + ')', '');
  }
  return true;
}
