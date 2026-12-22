/**
 * Coach Neiram — proxy Cloudflare Worker
 *
 * Role : servir d'intermediaire entre l'application (page publique) et les
 * services qui demandent un secret. Rien de sensible ne reste dans le
 * navigateur du client.
 *
 * Routes :
 *   POST /ai              -> relaie vers Google Gemini avec la cle du coach
 *   POST /coach-sync      -> relaie vers le Google Apps Script, signe (HMAC)
 *   POST /auth/activer    -> echange un code d'invitation contre un jeton client
 *                            (+ reglages Feu Vert d'un membre inscrit, 25/11/2026)
 *   POST /admin/...       -> invitations et revocations (secret du coach)
 *   POST /push/cle        -> cle publique des notifications push (VAPID)
 *   POST /push/abonner    -> enregistre un telephone et ses rappels a venir
 *   POST /push/desabonner -> l'oublie
 *   POST /defis/...       -> defis entre amis, reserves aux clients du coach
 *                            (jeton client obligatoire, meme en transition)
 *   POST /communaute/...  -> communaute « Team Neiram » entre clients du coach :
 *                            classements, athlete du mois, mur des
 *                            transformations (jeton client obligatoire)
 *   POST /presence        -> « je suis la, derniere saisie le … » (Smart Coach,
 *                            jeton client obligatoire, quelques appels par jour)
 *   POST /admin/presence  -> presence des clients, pour l'Espace coach
 *   POST /feuvert/...     -> Feu Vert (coaching collectif) : Passeport fixe par le
 *                            coach, missions validees, tableau de regularite de
 *                            la cohorte (jeton client obligatoire)
 *   POST /admin/feuvert   -> le coach inscrit une membre et met a jour son Passeport
 *                            (et son parcours, 25/11/2026)
 *   POST /acces/declic    -> carte cadeau DÉCLIC : code DECLIC-XXXXXX + appareil
 *                            → jeton client ; 30 jours a partir de la 1re
 *                            activation, fixes par le serveur
 *   GET  /acces/verifier  -> DÉCLIC : { valide, type, expires_at, jours_restants }
 *                            (jeton en en-tete, heure du serveur)
 *   POST /admin/declic/... -> creer, liste, fin, convertir (secret du coach ;
 *                      pas de prolongation : 30 jours stricts, décision de Marien du 4/12/2026)
 *   GET  /photo?q=…       -> photo d'une recette du Menu de la semaine (banque
 *                            d'images libre Pexels), sans jeton : plafonds par
 *                            adresse IP et par jour, recherches gardees 30 jours
 *   GET  /photo/img/<id>.<jpeg|png> -> relais de l'image (le telephone ne
 *                            contacte jamais Pexels)
 *   POST /reservation-feu-vert -> questionnaire d'admission de la page publique
 *                            Feu Vert (sans jeton, origine coachneiram.github.io
 *                            seulement) : valide, puis remet au script Google
 *                            (onglet « Feu Vert – Réservations ») ; rien n'est
 *                            garde dans D1 hormis des compteurs anti-abus
 * Et une tache planifiee (Cron Trigger, toutes les 15 minutes) qui envoie
 * les rappels arrives a echeance, meme application fermee, efface les
 * defis termines depuis plus de 60 jours et fait le menage de la
 * communaute (vieux scores, signalements traites). Une fois par jour,
 * entre 8 h et 9 h (heure de Paris), elle previent aussi le coach des
 * clients sans saisie depuis 4 jours (attention) ou 7 jours (critique) : voir
 * la section « Presence et inactivite ».
 *
 * Variables a definir dans Cloudflare (Settings > Variables and Secrets) :
 *   GEMINI_API_KEY      (secret)   cle API Google Gemini
 *   COACH_SYNC_URL      (secret)   URL /exec du Google Apps Script
 *   COACH_SYNC_SECRET   (secret)   cle de signature partagee avec le script
 *   ADMIN_SECRET        (secret)   cle du coach pour les routes /admin
 *                                  (32 caracteres au moins ; sans elle, /admin repond 404)
 *   ACCES_CLIENTS       (variable) « obligatoire » (defaut) ou « transition »
 *   PLAFOND_IA_JOUR     (variable, optionnel) appels IA par jour, tous clients (defaut 800)
 *   ALLOWED_ORIGINS     (variable, optionnel) origines autorisees, separees par des
 *                       virgules ; defaut : https://coachneiram.github.io
 *   DB                  (liaison D1) invitations, jetons et compteurs ;
 *                       sans elle, /ai et /coach-sync repondent 503 en mode obligatoire
 *   PEXELS_API_KEY      (secret, optionnel) photos des recettes ; sans elle,
 *                       /photo repond 503 et le menu s'affiche sans photo
 *   PUSH_KV             (liaison KV, pour les rappels push) espace de stockage des
 *                       abonnements ; sans lui, les routes /push repondent 503
 *
 * ACCES DES CLIENTS (17 octobre 2026, audit P0-3 et P0-4)
 *
 * Avant : /ai et /coach-sync acceptaient n'importe quelle requete. N'importe
 * qui pouvait consommer le quota Gemini du coach, ou ecrire de fausses
 * alertes dans son classeur sous le prenom de son choix.
 *
 * Maintenant : chaque client recoit du coach un code d'invitation a usage
 * unique, qu'il saisit une fois dans l'application. Le Worker l'echange
 * contre un JETON aleatoire propre a ce client, dont seule l'empreinte
 * (SHA-256) est gardee dans D1. L'application l'envoie dans l'en-tete
 * Authorization. Le Worker en deduit QUI appelle :
 *   - /ai : plafonds par client (par minute, par jour) et plafond global ;
 *   - /coach-sync : le prenom vient de la fiche client, jamais de la requete.
 * Le coach peut revoquer un client (telephone perdu, fin de suivi).
 *
 * Ce jeton n'est pas un secret partage : il n'ouvre que l'acces de CE
 * client, a son propre quota, et il est revocable. Ce n'est pas une cle
 * embarquee dans le code (aucune cle n'est dans l'application publiee).
 *
 * Mode « transition » : tant que tous les clients n'ont pas saisi leur code,
 * une requete SANS jeton reste acceptee, sous des plafonds anonymes stricts,
 * et ses evenements arrivent marques « (non vérifié) ». Ce mode ne protege
 * PAS l'acces : il borne seulement le cout. Il doit etre quitte des que les
 * codes sont distribues (ACCES_CLIENTS = obligatoire, ou variable supprimee).
 *
 * Note honnete sur ALLOWED_ORIGINS : le controle d'origine n'arrete qu'un
 * navigateur. Un script hors navigateur peut annoncer l'origine qu'il veut.
 * La vraie protection, ce sont les jetons clients, les plafonds et la
 * validation des donnees ci-dessous.
 */

// Modeles autorises : empeche d'utiliser le proxy pour appeler n'importe quoi.
const MODELES_AUTORISES = [
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest"
];

// Plafonds de taille : une requete plus grosse est refusee sans etre relayee.
const TAILLE_MAX_AI = 8 * 1024 * 1024;   // 8 Mo (les photos de repas sont en base64)
const TAILLE_MAX_SYNC = 16 * 1024;       // 16 Ko : un evenement de pointage est minuscule
const TAILLE_MAX_AUTH = 2 * 1024;

// Forme des requetes /ai : ce que l'application envoie reellement, rien de plus.
const IA_MESSAGES_MAX = 30;
const IA_PARTIES_MAX = 20;
const IA_IMAGES_MAX = 8;               // bilan mensuel : 3 poses x 2 mois
const IA_TEXTE_MAX = 60000;            // tous textes confondus, consigne comprise
const IA_IMAGE_MAX = 6 * 1024 * 1024;  // une image, en base64
const IA_TYPES_IMAGE = ["image/jpeg", "image/png", "image/webp"];
const IA_JETONS_SORTIE_MAX = 4096;
const IA_DELAI_MS = 60000;
/** Le menu sur mesure ecrit jusqu'a 14 recettes : l'app attend 120 s, le Worker 110 s. */
const IA_DELAI_PAR_FONCTION = { planrepas: 110000 };

/**
 * Fonctions nommees par l'application (champ facultatif `fonction`).
 * « programme » (lecture d'un programme sur photo, PDF ou texte dicte) :
 * un PDF n'est accepte que pour elle, et ses reponses ont 8 192 jetons de
 * sortie (un programme de plusieurs semaines tient rarement dans 4 096).
 * « planrepas » (menu sur mesure de la semaine, 20/11/2026) : jusqu'a 14
 * recettes completes, 8 192 jetons aussi, et 3 menus par jour et par
 * client. Les autres appels n'ont pas de fonction et gardent exactement
 * les regles d'avant.
 */
const IA_FONCTIONS = ["programme", "planrepas"];
const IA_TYPES_DOCUMENT = { programme: ["application/pdf"] };
const IA_JETONS_SORTIE_PAR_FONCTION = { programme: 8192, planrepas: 8192 };

// Origines autorisees quand ALLOWED_ORIGINS n'est pas renseignee.
const ORIGINES_PAR_DEFAUT = ["https://coachneiram.github.io"];

/**
 * Plafonds, par client identifie ou pour les requetes anonymes (mode
 * transition). Un appel compte des qu'il est recu, meme s'il echoue
 * ensuite : c'est ce qui empeche de marteler le proxy.
 */
const PLAFONDS = {
  iaParMinute: 8,
  iaParJour: 80,
  iaGlobalParJour: 800,      // remplacable par PLAFOND_IA_JOUR
  programmeParJour: 5,       // lectures de programme (photo/PDF), par client : un appel coute plusieurs fois une photo de repas
  planRepasParJour: 3,       // menus sur mesure de la semaine, par client (recettes creees par l'IA)
  iaAnonymeParHeure: 20,     // par adresse IP (empreinte), mode transition
  iaAnonymeParJour: 200,     // toutes adresses confondues, mode transition
  syncParMinute: 20,
  syncParJour: 200,
  syncAnonymeParHeure: 30,
  activationParHeure: 10,    // codes essayes, par adresse IP
  // Global : ne compte que les codes bien formes (17/11/2026). A 60, une
  // rafale de requetes invalides bloquait toutes les vraies activations.
  activationGlobaleParHeure: 300,
  adminEchecsParHeure: 10,
  presenceParJour: 6         // l'application en envoie une par jour
};

// Codes d'invitation : 8 caracteres sans 0/O ni 1/I, valables 30 jours.
const ALPHABET_CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LONGUEUR_CODE = 8;
const DUREE_CODE_MS = 30 * 24 * 3600 * 1000;

// Limitation de debit "au mieux", en memoire : ne sert plus qu'en mode
// transition SANS base D1 (et aux routes /push). La memoire d'un Worker
// n'est pas partagee entre ses instances : ce n'est pas une garantie.
const FENETRE_MS = 60 * 1000;
const MAX_PAR_FENETRE = { ai: 20, sync: 30, push: 30 };
const compteurs = new Map();

function tropDeRequetes(cle, categorie) {
  const maintenant = Date.now();
  const entree = compteurs.get(cle);
  if (!entree || maintenant - entree.debut > FENETRE_MS) {
    compteurs.set(cle, { debut: maintenant, n: 1 });
    if (compteurs.size > 5000) compteurs.clear(); // garde-fou memoire
    return false;
  }
  entree.n += 1;
  return entree.n > (MAX_PAR_FENETRE[categorie] || 20);
}

function originesAutorisees(env) {
  const liste = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return liste.length ? liste : ORIGINES_PAR_DEFAUT;
}

/** Une requete sans en-tete Origin ne vient pas d'un navigateur : rien a verifier ici. */
function origineAcceptee(request, env) {
  const origine = request.headers.get("Origin");
  if (!origine) return true;
  const liste = originesAutorisees(env);
  return liste.includes("*") || liste.includes(origine);
}

function enTetesCors(request, env) {
  const origine = request.headers.get("Origin") || "";
  const autorisee = origine && origineAcceptee(request, env);
  return {
    "Access-Control-Allow-Origin": autorisee ? origine : "null",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function reponseJson(donnees, statut, cors) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { "Content-Type": "application/json", ...cors }
  });
}

/**
 * Journal minimal : route, statut, raison, et 8 caracteres de
 * l'identifiant client. Ni contenu, ni prenom, ni adresse IP.
 */
function journal(route, statut, raison, client) {
  try {
    console.log(JSON.stringify({ r: route, s: statut, e: raison || null, c: client ? String(client.id).slice(0, 8) : null }));
  } catch (e) {
    // Un journal ne doit jamais faire echouer une requete.
  }
}

function refus(route, statut, erreur, cors, client) {
  journal(route, statut, erreur, client);
  return reponseJson({ ok: false, error: erreur }, statut, cors);
}

/*
 * Feu Vert (25/11/2026) : un membre inscrit dans la table feuvert n'a que
 * son programme collectif. Le proxy le garantit aussi (l'application n'est
 * qu'un confort) : /ai, /defis, /communaute et les evenements /coach-sync
 * autres que ceux de l'ecran Feu Vert lui sont refuses (403). Restent :
 * /feuvert/*, /coach-sync « pointage » et « checkin_feu_vert », /presence et
 * /push (planning vide en Feu Vert), /auth/activer.
 */
const ERREUR_RESERVE_INDIVIDUEL = "reserve-coaching-individuel";
const TYPES_FEU_VERT = ["pointage", "checkin_feu_vert"];
/** Carte DÉCLIC (4 decembre 2026) : seulement le pointage de son programme. */
const TYPES_DECLIC = ["declic"];
const refusFeuVert = (route, cors, client) => refus(route, 403, ERREUR_RESERVE_INDIVIDUEL, cors, client);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Questionnaire public de la page Feu Vert : origine unique, verifiee a
    // part (voir la section « Reservation Feu Vert »), quel que soit
    // ALLOWED_ORIGINS.
    if (url.pathname === ROUTE_RESERVATION_FV) {
      try {
        return await routeReservationFeuVert(request, env, ctx);
      } catch (e) {
        return refus(ROUTE_RESERVATION_FV, 500, "erreur-interne", corsReservation());
      }
    }

    // Webhook Stripe (cartes DÉCLIC) : appel de Stripe, sans origine de
    // navigateur. Protégé par la signature Stripe (STRIPE_WEBHOOK_SECRET).
    // Depuis le 12/12/2026, un paiement DÉCLIC n'émet plus de code d'appli.
    if (url.pathname === ROUTE_STRIPE && request.method === "POST") {
      try {
        return await webhookStripe(request, env, Date.now());
      } catch (e) {
        return refus(ROUTE_STRIPE, 500, "erreur-interne", {});
      }
    }

    const cors = enTetesCors(request, env);

    if (!origineAcceptee(request, env)) {
      return refus(url.pathname, 403, "origine-refusee", cors);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    // Photos des recettes : seules routes en GET (balises <img>). Jamais
    // d'erreur 500 : sans base, sans cle ou en panne, 503 et l'application
    // affiche le menu sans photo.
    if (request.method === "GET" && (url.pathname === "/photo" || url.pathname.startsWith("/photo/img/"))) {
      try {
        return await routePhotos(request, url, env, cors, Date.now());
      } catch (e) {
        return refus(url.pathname, 503, "photos-indisponibles", cors);
      }
    }
    if (url.pathname === "/acces/verifier" && (request.method === "GET" || request.method === "POST")) {
      try {
        return await verifierDeclic(request, url, env, cors);
      } catch (e) {
        return refus(url.pathname, 500, "erreur-interne", cors);
      }
    }
    if (request.method !== "POST") {
      return reponseJson({ ok: false, error: "method-not-allowed" }, 405, cors);
    }

    // Compteurs par IP : une IPv6 compte pour tout son /64.
    const ip = ipPourCompteur(request.headers.get("CF-Connecting-IP"));

    try {
      if (url.pathname === "/ai") return await relaiIa(request, env, cors, ip);
      if (url.pathname === "/coach-sync") return await relaiCoachSync(request, env, cors, ip);
      if (url.pathname === "/presence") return await routePresence(request, env, cors);
      if (url.pathname === "/auth/activer") return await activerCode(request, env, cors, ip);
      if (url.pathname === "/acces/declic") return await activerDeclic(request, env, cors, ip);
      if (url.pathname.startsWith("/admin/")) return await routeAdmin(url.pathname, request, env, cors, ip);
      if (url.pathname.startsWith("/push/")) return await routePush(url.pathname, request, env, cors, ip);
      if (url.pathname.startsWith("/defis/")) return await routeDefis(url.pathname, request, env, cors);
      if (url.pathname.startsWith("/communaute/")) return await routeCommunaute(url.pathname, request, env, cors);
      if (url.pathname.startsWith("/feuvert/")) return await routeFeuVert(url.pathname, request, env, cors);
    } catch (e) {
      // Jamais de detail interne dans la reponse.
      return refus(url.pathname, 500, "erreur-interne", cors);
    }

    return reponseJson({ ok: false, error: "not-found" }, 404, cors);
  },

  /** Cron Trigger : envoie les rappels push arrives a echeance, nettoie les compteurs. */
  async scheduled(evenement, env, ctx) {
    const taches = [];
    if (env.PUSH_KV) taches.push(envoyerRappelsDus(env, Date.now()).catch(() => null));
    if (env.PUSH_KV) taches.push(envoyerAnnonces(env, Date.now(), env.ANNONCES_TEST || ANNONCES).catch(() => null));
    if (env.DB) taches.push(nettoyerCompteurs(env, Date.now()).catch(() => null));
    if (env.DB) taches.push(nettoyerDefis(env, Date.now()).catch(() => null));
    if (env.DB) taches.push(nettoyerCommunaute(env, Date.now()).catch(() => null));
    // Tache separee : une panne ici n'empeche ni les rappels ni le menage.
    if (env.DB) taches.push(alerterInactivite(env, Date.now()).catch(() => null));
    if (env.DB) taches.push(tacheDeclic(env, Date.now()).catch(() => null));
    if (env.DB) taches.push(relancerVentesDeclic(env, Date.now()).catch(() => null));
    if (env.DB) taches.push(revoquerFinsPlateforme(env, Date.now()).catch(() => null));
    const tout = Promise.all(taches);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(tout);
    await tout;
  }
};

/* ------------------------------------------------------------------ */
/* Base D1 : invitations, jetons, compteurs                            */
/* ------------------------------------------------------------------ */

// Une instruction par entree : D1 n'execute pas plusieurs instructions
// dans un meme prepare.
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, libelle TEXT NOT NULL, cree_le INTEGER NOT NULL, revoque_le INTEGER)",
  "CREATE TABLE IF NOT EXISTS invitations (empreinte TEXT PRIMARY KEY, client_id TEXT NOT NULL, cree_le INTEGER NOT NULL, expire_le INTEGER NOT NULL, utilise_le INTEGER)",
  "CREATE TABLE IF NOT EXISTS jetons (empreinte TEXT PRIMARY KEY, client_id TEXT NOT NULL, cree_le INTEGER NOT NULL, revoque_le INTEGER)",
  "CREATE TABLE IF NOT EXISTS compteurs (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, expire_le INTEGER NOT NULL)",
  // Defis entre amis (24 octobre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS defis (code TEXT PRIMARY KEY, type TEXT NOT NULL, debut TEXT NOT NULL, fin TEXT NOT NULL, createur TEXT NOT NULL, cree_le INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS defis_participants (code TEXT NOT NULL, client_id TEXT NOT NULL, pseudo TEXT NOT NULL, valeur REAL NOT NULL DEFAULT 0, maj_le INTEGER NOT NULL, PRIMARY KEY (code, client_id))",
  "CREATE INDEX IF NOT EXISTS defis_participants_client ON defis_participants (client_id)",
  // Communaute Team Neiram (24 octobre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS communaute_profils (client_id TEXT PRIMARY KEY, pseudo TEXT NOT NULL, pseudo_norme TEXT NOT NULL UNIQUE, stats TEXT NOT NULL DEFAULT '{}', accord_disc INTEGER NOT NULL DEFAULT 0, accord_transfo INTEGER NOT NULL DEFAULT 0, maj_le INTEGER NOT NULL, cree_le INTEGER NOT NULL, masque INTEGER NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS communaute_scores_mois (mois TEXT NOT NULL, discipline TEXT NOT NULL, client_id TEXT NOT NULL, score REAL NOT NULL, maj_le INTEGER NOT NULL, PRIMARY KEY (mois, discipline, client_id))",
  "CREATE INDEX IF NOT EXISTS communaute_scores_client ON communaute_scores_mois (client_id)",
  "CREATE TABLE IF NOT EXISTS communaute_transformations (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT NOT NULL, periode TEXT NOT NULL, jours INTEGER NOT NULL, gras REAL, muscle REAL, texte TEXT NOT NULL, cree_le INTEGER NOT NULL, masque INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS communaute_transformations_date ON communaute_transformations (masque, cree_le)",
  "CREATE TABLE IF NOT EXISTS communaute_bravos (transformation INTEGER NOT NULL, client_id TEXT NOT NULL, le INTEGER NOT NULL, PRIMARY KEY (transformation, client_id))",
  "CREATE TABLE IF NOT EXISTS communaute_signalements (id INTEGER PRIMARY KEY AUTOINCREMENT, cible_type TEXT NOT NULL, cible TEXT NOT NULL, motif TEXT, auteur TEXT NOT NULL, cree_le INTEGER NOT NULL, traite INTEGER NOT NULL DEFAULT 0, UNIQUE (cible_type, cible, auteur))",
  // Presence (Smart Coach, 25 octobre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS presence (client_id TEXT PRIMARY KEY, vu_le INTEGER NOT NULL, derniere_saisie TEXT, alerte_le INTEGER, niveau TEXT)",
  // Feu Vert (coaching collectif, 14 novembre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS feuvert (client_id TEXT PRIMARY KEY, cohorte TEXT NOT NULL, passeport TEXT NOT NULL DEFAULT '{}', missions TEXT NOT NULL DEFAULT '{}', maj_le INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS feuvert_videos (cohorte TEXT NOT NULL, semaine INTEGER NOT NULL, url TEXT NOT NULL, maj_le INTEGER NOT NULL, PRIMARY KEY (cohorte, semaine))",
  "CREATE TABLE IF NOT EXISTS feuvert_tableau (client_id TEXT PRIMARY KEY, cohorte TEXT NOT NULL, pseudo TEXT NOT NULL, pseudo_norme TEXT NOT NULL, semaines TEXT NOT NULL DEFAULT '{}', maj_le INTEGER NOT NULL, UNIQUE (cohorte, pseudo_norme))",
  // Carte DÉCLIC (4 decembre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS declic (client_id TEXT PRIMARY KEY, code_empreinte TEXT NOT NULL UNIQUE, type TEXT NOT NULL DEFAULT 'declic', statut TEXT NOT NULL DEFAULT 'actif', cree_le INTEGER NOT NULL, active_le INTEGER, expire_le INTEGER, appareil TEXT, seances INTEGER NOT NULL DEFAULT 0, derniere_seance TEXT, fin_8_le INTEGER, fin_j21_le INTEGER, activations INTEGER NOT NULL DEFAULT 0)",
  // Une ligne par jour pointe : le compteur DÉCLIC ne se gonfle pas en alternant deux dates.
  "CREATE TABLE IF NOT EXISTS declic_seances (client_id TEXT NOT NULL, date TEXT NOT NULL, PRIMARY KEY (client_id, date))",
  // Ventes Stripe de cartes DÉCLIC : une ligne par paiement (idempotence).
  // Le code et l'e-mail de l'acheteur n'y restent que le temps de la
  // remise au script Google (effacés dès qu'elle réussit).
  "CREATE TABLE IF NOT EXISTS declic_ventes (session TEXT PRIMARY KEY, client_id TEXT, libelle TEXT, beneficiaire TEXT, email TEXT, code TEXT, cree_le INTEGER NOT NULL, remis_le INTEGER, essais INTEGER NOT NULL DEFAULT 0)",
  // Photos des recettes (20 novembre 2026) : voir la section dediee plus bas.
  "CREATE TABLE IF NOT EXISTS photos_recherches (cle TEXT PRIMARY KEY, photo TEXT, expire_le INTEGER NOT NULL)"
];

/*
 * Migrations sans perte : colonnes ajoutees a une table qui existe deja en
 * production. SQLite n'a pas de « ADD COLUMN IF NOT EXISTS » : la colonne
 * est cherchee d'abord (pragma_table_info), et une colonne deja la (deux
 * instances du Worker qui migrent en meme temps) n'est pas une erreur.
 * Jamais de DROP ni de reecriture : les lignes existantes gardent tout,
 * la nouvelle colonne vaut NULL.
 */
const MIGRATIONS = [
  // Feu Vert (25 novembre 2026) : parcours fixe par le coach (reprise |
  // basesplus). NULL : pas encore fixe, le membre le choisit une fois.
  { table: "feuvert", colonne: "parcours", sql: "ALTER TABLE feuvert ADD COLUMN parcours TEXT" },
  // Accès à l'appli selon la formule (12 décembre 2026, règle de Marien) : code de formule et « appli maintenue
  // jusqu'au » (AAAA-MM-JJ). NULL : formule pas encore renseignée, accès inchangé.
  { table: "clients", colonne: "formule", sql: "ALTER TABLE clients ADD COLUMN formule TEXT" },
  { table: "clients", colonne: "appli_jusqu", sql: "ALTER TABLE clients ADD COLUMN appli_jusqu TEXT" },
  // Fin d'engagement (12/12/2026) : dernier jour d'accès (AAAA-MM-JJ) ; le lendemain, l'appli est bloquée. NULL : à
  // renseigner, aucune coupure.
  { table: "clients", colonne: "fin_acces", sql: "ALTER TABLE clients ADD COLUMN fin_acces TEXT" },
  // Client cree par la plateforme (12/12/2026) : identifiant du membre de la plateforme. NULL : client cree par le coach.
  { table: "clients", colonne: "plateforme_ref", sql: "ALTER TABLE clients ADD COLUMN plateforme_ref TEXT" },
  // Profil de communaute masque puis supprime (22/12/2026) : un profil recree reste masque jusqu'a « Afficher ».
  { table: "clients", colonne: "communaute_masque", sql: "ALTER TABLE clients ADD COLUMN communaute_masque INTEGER" }
];

/*
 * Accès à l'appli selon la formule (règle finale de Marien, 12/12/2026, 13 h 40) :
 *  - suivi hebdomadaire (Hebdo 3, 6 et 12 mois, AUTONOME 90, CAP 90, CAP 365, Binôme hebdo compris) : PLATEFORME + APPLI ;
 *  - toutes les autres offres (Suivi Mensuel, en ligne, ÉLAN, DÉCLIC, BASE 30, Analyse, packs) : PLATEFORME seulement ;
 *  - « appli maintenue jusqu'au » : les clients actuels (et un acheteur DÉCLIC à qui l'appli a été promise) la gardent
 *    jusqu'à la fin de leur période, date incluse ;
 *  - formule non renseignée : accès inchangé (rien ne coupe avant que le coach ait renseigné la formule).
 * Les cartes DÉCLIC actives (table declic) gardent leurs 30 jours : engagement déjà pris.
 */
const FORMULES_APPLI = ["hebdo3", "hebdo6", "hebdo12", "autonome90", "cap90", "cap365"];
const FORMULES_PLATEFORME = ["mensuel", "enligne", "elan", "declic", "base30", "analyse", "pack3", "pack5", "pack10"];
const FORMULES = [...FORMULES_APPLI, ...FORMULES_PLATEFORME];
function jourParis(ms) {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}
function suiviTermine(finAcces, maintenant = Date.now()) {
  return typeof finAcces === "string" && /^\d{4}-\d{2}-\d{2}$/.test(finAcces) && jourParis(maintenant) > finAcces;
}
function appliAutorisee(formule, appliJusqu, maintenant = Date.now()) {
  if (!formule) return true;
  if (FORMULES_APPLI.includes(formule)) return true;
  return typeof appliJusqu === "string" && /^\d{4}-\d{2}-\d{2}$/.test(appliJusqu) && jourParis(maintenant) <= appliJusqu;
}

/**
 * Rend true si tout est en place. Un ALTER qui echoue pour une autre raison
 * qu'une colonne deja la est journalise, sans faire tomber les autres routes :
 * base() la retentera a la requete suivante.
 */
async function migrer(db) {
  let complet = true;
  for (const m of MIGRATIONS) {
    let deja = false;
    try {
      const r = await db.prepare(`SELECT name FROM pragma_table_info('${m.table}')`).all();
      deja = (r.results || []).some((c) => c.name === m.colonne);
    } catch (e) {
      // Lecture du schema impossible : on tente l'ajout, le doublon est ignore.
    }
    if (deja) continue;
    try {
      await db.prepare(m.sql).run();
    } catch (e) {
      if (/duplicate column/i.test(String((e && e.message) || ""))) continue;
      complet = false;
      journal("/migration", 500, "migration-echouee:" + m.table + "." + m.colonne, null);
    }
  }
  return complet;
}

// Schema cree une fois par base et par instance du Worker.
const schemasPrets = new WeakMap();

/** La base, schema pret (tables puis migrations) ; null si la liaison DB n'existe pas. */
async function base(env) {
  if (!env.DB) return null;
  let pret = schemasPrets.get(env.DB);
  if (!pret) {
    pret = env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)))
      .then(() => migrer(env.DB))
      .then((complet) => {
        // Migration incomplete : la base sert quand meme, la suivante retente.
        if (!complet) schemasPrets.delete(env.DB);
      });
    schemasPrets.set(env.DB, pret);
    pret.catch(() => schemasPrets.delete(env.DB));
  }
  await pret;
  return env.DB;
}

/** Empreinte SHA-256, en hexadecimal. */
async function hachage(texte) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(texte))));
  return Array.from(h, (o) => o.toString(16).padStart(2, "0")).join("");
}

function aleatoireHex(octets) {
  return Array.from(crypto.getRandomValues(new Uint8Array(octets)), (o) => o.toString(16).padStart(2, "0")).join("");
}

function aleatoireB64url(octets) {
  let bin = "";
  crypto.getRandomValues(new Uint8Array(octets)).forEach((o) => (bin += String.fromCharCode(o)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function nouveauCode() {
  // 256 est un multiple de 32 : chaque caractere est equiprobable.
  return Array.from(crypto.getRandomValues(new Uint8Array(LONGUEUR_CODE)), (o) => ALPHABET_CODE[o % ALPHABET_CODE.length]).join("");
}

/** « k7pm-q4xt » ou « K7PM Q4XT » → « K7PMQ4XT ». */
const normaliserCode = (code) => String(code || "").toUpperCase().replace(/[\s-]/g, "");

/** Comparaison en temps constant de deux chaines de meme forme. */
function egaliteConstante(a, b) {
  const x = String(a);
  const y = String(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}

const jourUtc = (maintenant) => new Date(maintenant).toISOString().slice(0, 10);
const heureUtc = (maintenant) => new Date(maintenant).toISOString().slice(0, 13);
const minute = (maintenant) => Math.floor(maintenant / 60000);

/**
 * Adresse servant aux compteurs par IP (17 novembre 2026). Une IPv6 est
 * ramenee a son prefixe /64 : un abonne en recoit en general tout un /64
 * (2^64 adresses), et compter adresse par adresse le laissait contourner
 * chaque plafond « par IP » a volonte. Une IPv4 (ou IPv4 dans IPv6,
 * ::ffff:a.b.c.d) reste telle quelle. Une valeur illisible est gardee.
 */
function ipPourCompteur(ip) {
  const brut = String(ip || "").trim().toLowerCase();
  if (!brut.includes(":")) return brut || "inconnue";
  const a = brut.split("%")[0];
  const v4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(a);
  if (v4) return v4[1];
  const morceaux = a.split("::");
  if (morceaux.length > 2) return a;
  const tete = morceaux[0] ? morceaux[0].split(":") : [];
  let groupes = tete;
  if (morceaux.length === 2) {
    const queue = morceaux[1] ? morceaux[1].split(":") : [];
    groupes = [...tete, ...Array(Math.max(0, 8 - tete.length - queue.length)).fill("0"), ...queue];
  }
  const quatre = groupes.slice(0, 4);
  if (quatre.length < 4 || quatre.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return a;
  return quatre.map((g) => g.padStart(4, "0")).join(":") + "::/64";
}

/** Incremente un compteur seul et rend sa nouvelle valeur (NaN si illisible). */
async function incrementer(db, cle, dureeMs, maintenant) {
  const r = await db
    .prepare("INSERT INTO compteurs (cle, n, expire_le) VALUES (?1, 1, ?2) ON CONFLICT(cle) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(cle, maintenant + dureeMs)
    .first();
  return Number(r && r.n);
}

/** Rend une unite a un compteur (demande finalement non transmise). */
async function decrementer(db, cle) {
  try {
    await db.prepare("UPDATE compteurs SET n = n - 1 WHERE cle = ?1 AND n > 0").bind(cle).run();
  } catch (e) {
    // Au pire, le compteur surestime d'une unite.
  }
}

/**
 * Incremente des compteurs en une seule transaction et dit si l'un
 * d'eux depasse sa limite. `liste` : [{ cle, limite, dureeMs, raison }].
 * Rend la raison du premier depassement, ou null.
 */
async function depasse(db, liste, maintenant) {
  const sql = "INSERT INTO compteurs (cle, n, expire_le) VALUES (?1, 1, ?2) ON CONFLICT(cle) DO UPDATE SET n = n + 1 RETURNING n";
  const resultats = await db.batch(liste.map((c) => db.prepare(sql).bind(c.cle, maintenant + c.dureeMs)));
  for (let i = 0; i < liste.length; i++) {
    const n = Number(((resultats[i] && resultats[i].results) || [])[0]?.n);
    if (!Number.isFinite(n) || n > liste[i].limite) return liste[i].raison;
  }
  return null;
}

async function nettoyerCompteurs(env, maintenant) {
  const db = await base(env);
  if (db) {
    await db.prepare("DELETE FROM compteurs WHERE expire_le < ?1").bind(maintenant).run();
    await db.prepare("DELETE FROM photos_recherches WHERE expire_le < ?1").bind(maintenant).run();
  }
}

const modeAcces = (env) => (String(env.ACCES_CLIENTS || "").trim() === "transition" ? "transition" : "obligatoire");

/**
 * Qui appelle ? Lit l'en-tete Authorization et cherche l'empreinte du
 * jeton. Rend { client } pour un jeton valide, { client: null } pour une
 * requete anonyme acceptee (mode transition), ou { reponse } pour un refus.
 *
 * Un jeton PRESENT mais inconnu ou revoque est toujours refuse, meme en
 * transition : un client revoque ne doit pas retomber sur l'acces anonyme
 * en gardant son ancien jeton.
 */
async function identifier(route, request, env, cors) {
  let db = null;
  try {
    db = await base(env);
  } catch (e) {
    db = null;
  }
  const entete = request.headers.get("Authorization") || "";

  if (!db) {
    if (modeAcces(env) === "transition" && !entete) return { client: null, db: null };
    return { reponse: refus(route, 503, "acces-non-configure", cors) };
  }
  if (!entete) {
    if (modeAcces(env) === "transition") return { client: null, db };
    return { reponse: refus(route, 401, "acces-requis", cors) };
  }
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(entete);
  if (!m) return { reponse: refus(route, 401, "jeton-invalide", cors) };
  const ligne = await db
    .prepare(
      "SELECT c.id AS id, c.libelle AS libelle, c.formule AS formule, c.appli_jusqu AS appli_jusqu, c.fin_acces AS fin_acces, f.client_id AS feuvert, d.type AS declic_type, d.expire_le AS declic_expire FROM jetons j JOIN clients c ON c.id = j.client_id LEFT JOIN feuvert f ON f.client_id = c.id LEFT JOIN declic d ON d.client_id = c.id WHERE j.empreinte = ?1 AND j.revoque_le IS NULL AND c.revoque_le IS NULL"
    )
    .bind(await hachage(m[1]))
    .first();
  if (!ligne) return { reponse: refus(route, 401, "jeton-invalide", cors) };
  // Carte DÉCLIC : passe sa date de fin (heure du serveur), plus aucune
  // route ne repond. Un client converti (type presentiel / en_ligne) ou
  // sans carte n'est pas concerne.
  const declic = ligne.declic_type === "declic";
  if (declic && !(Number(ligne.declic_expire) > Date.now())) return { reponse: refusExpire(route, cors, ligne) };
  // Formule sans appli (plateforme seulement), hors carte DÉCLIC active : refus explicite, lu à chaque appel.
  if (!declic && !appliAutorisee(ligne.formule, ligne.appli_jusqu)) return { reponse: refus(route, 403, "formule-plateforme", cors, ligne) };
  // Fin d'engagement passée (lendemain de la date de fin) : appli bloquée, compte et données conservés.
  if (!declic && suiviTermine(ligne.fin_acces)) return { reponse: refus(route, 403, "suivi-termine", cors, ligne) };
  // feuVert : client inscrit dans Feu Vert (table feuvert), lu a chaque appel.
  return { client: { id: ligne.id, libelle: ligne.libelle, feuVert: Boolean(ligne.feuvert), declic }, db };
}

/** Lit un corps JSON plafonne ; rend { corps } ou { reponse }. */
async function lireJson(route, request, cors, tailleMax) {
  const longueur = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(longueur) && longueur > tailleMax) return { reponse: refus(route, 413, "requete-trop-grosse", cors) };
  let brut;
  try {
    brut = await request.text();
  } catch (e) {
    return { reponse: refus(route, 400, "json-invalide", cors) };
  }
  if (brut.length > tailleMax) return { reponse: refus(route, 413, "requete-trop-grosse", cors) };
  try {
    const corps = JSON.parse(brut);
    if (!corps || typeof corps !== "object" || Array.isArray(corps)) throw new Error("forme");
    return { corps };
  } catch (e) {
    return { reponse: refus(route, 400, "json-invalide", cors) };
  }
}

/* ------------------------------------------------------------------ */
/* Route /ai : relaie vers Gemini en ajoutant la cle cote serveur       */
/* ------------------------------------------------------------------ */

/**
 * Valide une requete /ai champ par champ. Rend { charge } (ce qui partira
 * chez Gemini) ou { erreur }. Seuls les champs que l'application envoie
 * sont acceptes : model, messages, systemPrompt, maxTokens, et fonction
 * (facultative, voir IA_FONCTIONS).
 */
function validerRequeteIa(corps) {
  const permis = ["model", "messages", "systemPrompt", "maxTokens", "fonction"];
  if (Object.keys(corps).some((k) => !permis.includes(k))) return { erreur: "champ-inconnu" };

  let fonction = null;
  if (corps.fonction !== undefined && corps.fonction !== null) {
    if (typeof corps.fonction !== "string" || !IA_FONCTIONS.includes(corps.fonction)) return { erreur: "fonction-invalide" };
    fonction = corps.fonction;
  }

  const modele = String(corps.model || "");
  if (!MODELES_AUTORISES.includes(modele)) return { erreur: "modele-non-autorise" };

  const messages = corps.messages;
  if (!Array.isArray(messages) || !messages.length) return { erreur: "messages-manquants" };
  if (messages.length > IA_MESSAGES_MAX) return { erreur: "messages-trop-nombreux" };

  let texteTotal = 0;
  let images = 0;
  const contents = [];
  for (const m of messages) {
    if (!m || typeof m !== "object" || (m.role !== "user" && m.role !== "model")) return { erreur: "message-invalide" };
    if (!Array.isArray(m.parts) || !m.parts.length || m.parts.length > IA_PARTIES_MAX) return { erreur: "message-invalide" };
    const parts = [];
    for (const p of m.parts) {
      if (!p || typeof p !== "object") return { erreur: "message-invalide" };
      if (typeof p.text === "string" && Object.keys(p).length === 1) {
        texteTotal += p.text.length;
        parts.push({ text: p.text });
        continue;
      }
      const img = p.inlineData || p.inline_data;
      if (img && Object.keys(p).length === 1) {
        const type = img.mimeType || img.mime_type;
        if (!IA_TYPES_IMAGE.includes(type) && !((fonction && IA_TYPES_DOCUMENT[fonction]) || []).includes(type)) return { erreur: "image-invalide" };
        if (typeof img.data !== "string" || !img.data || img.data.length > IA_IMAGE_MAX || !/^[A-Za-z0-9+/=]+$/.test(img.data)) {
          return { erreur: "image-invalide" };
        }
        if (++images > IA_IMAGES_MAX) return { erreur: "trop-d-images" };
        parts.push({ inlineData: { mimeType: type, data: img.data } });
        continue;
      }
      return { erreur: "message-invalide" };
    }
    contents.push({ role: m.role, parts });
  }

  if (corps.systemPrompt !== undefined && corps.systemPrompt !== null && typeof corps.systemPrompt !== "string") {
    return { erreur: "consigne-invalide" };
  }
  texteTotal += (corps.systemPrompt || "").length;
  if (texteTotal > IA_TEXTE_MAX) return { erreur: "texte-trop-long" };

  let sortie = 1024;
  if (corps.maxTokens !== undefined && corps.maxTokens !== null) {
    const n = Number(corps.maxTokens);
    if (!Number.isInteger(n) || n < 1) return { erreur: "max-tokens-invalide" };
    sortie = Math.min(n, (fonction && IA_JETONS_SORTIE_PAR_FONCTION[fonction]) || IA_JETONS_SORTIE_MAX);
  }

  const charge = {
    contents,
    generationConfig: { maxOutputTokens: sortie, thinkingConfig: { thinkingLevel: "low" } }
  };
  if (corps.systemPrompt) charge.systemInstruction = { parts: [{ text: corps.systemPrompt }] };
  return { charge, modele, fonction };
}

/**
 * Plafonds a appliquer a un appel /ai, selon qu'on sait qui appelle.
 * `propres` : ceux de l'appelant, comptes des l'arrivee. `communs` : partages
 * par tout le monde, comptes en dernier, pour une demande valide et sous ses
 * propres plafonds. Avant le 22/12/2026, 800 demandes vides d'une seule
 * personne coupaient l'assistant de tous les clients jusqu'a minuit.
 */
async function plafondsIa(client, env, ip, maintenant) {
  const jour = jourUtc(maintenant);
  const global = Number(env.PLAFOND_IA_JOUR) > 0 ? Number(env.PLAFOND_IA_JOUR) : PLAFONDS.iaGlobalParJour;
  const propres = client
    ? [
        { cle: `ia:min:${client.id}:${minute(maintenant)}`, limite: PLAFONDS.iaParMinute, dureeMs: 120000, raison: "trop-de-requetes" },
        { cle: `ia:jour:${client.id}:${jour}`, limite: PLAFONDS.iaParJour, dureeMs: 2 * 86400000, raison: "quota-client" }
      ]
    : [
        { cle: `ia:ip:${(await hachage(ip)).slice(0, 16)}:${heureUtc(maintenant)}`, limite: PLAFONDS.iaAnonymeParHeure, dureeMs: 2 * 3600000, raison: "trop-de-requetes" }
      ];
  const communs = [{ cle: `ia:global:${jour}`, limite: global, dureeMs: 2 * 86400000, raison: "plafond-global" }];
  if (!client) communs.unshift({ cle: `ia:anon:${jour}`, limite: PLAFONDS.iaAnonymeParJour, dureeMs: 2 * 86400000, raison: "quota-anonyme" });
  return { propres, communs };
}

async function relaiIa(request, env, cors, ip) {
  const route = "/ai";
  if (!env.GEMINI_API_KEY) return refus(route, 503, "proxy-non-configure", cors);

  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  if (client && client.feuVert) return refusFeuVert(route, cors, client);
  // Carte DÉCLIC : pas d'IA (réservée au suivi).
  if (client && client.declic) return refus(route, 403, "reserve-coaching-individuel", cors, client);
  const maintenant = Date.now();

  const plafonds = db ? await plafondsIa(client, env, ip, maintenant) : null;
  if (db) {
    const raison = await depasse(db, plafonds.propres, maintenant);
    if (raison) return refus(route, 429, raison, cors, client);
  } else if (tropDeRequetes("ai:" + ip, "ai")) {
    // Mode transition sans base : le seul frein est celui d'avant.
    return refus(route, 429, "trop-de-requetes", cors);
  }

  const lu = await lireJson(route, request, cors, TAILLE_MAX_AI);
  if (lu.reponse) return lu.reponse;
  const v = validerRequeteIa(lu.corps);
  if (v.erreur) return refus(route, 400, v.erreur, cors, client);

  // Lecture de programme : un plafond du jour a part, par client (ou par
  // adresse en mode transition), en plus des plafonds generaux ci-dessus.
  if (v.fonction === "programme" && db) {
    const jour = jourUtc(maintenant);
    const qui = client ? client.id : (await hachage(ip)).slice(0, 16);
    const raison = await depasse(db, [{ cle: `ia:programme:${qui}:${jour}`, limite: PLAFONDS.programmeParJour, dureeMs: 2 * 86400000, raison: "quota-client" }], maintenant);
    if (raison) return refus(route, 429, raison, cors, client);
  }

  // Menu sur mesure : 3 par jour et par client (ou par adresse en mode
  // transition), en plus des plafonds generaux.
  if (v.fonction === "planrepas" && db) {
    const jour = jourUtc(maintenant);
    const qui = client ? client.id : (await hachage(ip)).slice(0, 16);
    const raison = await depasse(db, [{ cle: `ia:planrepas:${qui}:${jour}`, limite: PLAFONDS.planRepasParJour, dureeMs: 2 * 86400000, raison: "quota-planrepas" }], maintenant);
    if (raison) return refus(route, 429, raison, cors, client);
  }

  // En dernier : le compteur commun. L'anonyme d'abord, seul : au-dela de sa
  // part, il ne consomme plus rien sur celle des clients.
  for (const plafond of plafonds ? plafonds.communs : []) {
    const raison = await depasse(db, [plafond], maintenant);
    if (raison) return refus(route, 429, raison, cors, client);
  }

  const cible = "https://generativelanguage.googleapis.com/v1beta/models/" + v.modele + ":generateContent";
  let amont;
  try {
    amont = await fetch(cible, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify(v.charge),
      ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout((v.fonction && IA_DELAI_PAR_FONCTION[v.fonction]) || IA_DELAI_MS) } : {})
    });
  } catch (e) {
    return refus(route, 502, "amont-injoignable", cors, client);
  }

  /*
   * Erreurs du fournisseur : un code a nous, jamais le corps de Google
   * (il peut citer le projet, la cle tronquee ou l'adresse du service).
   * 429 reste 429 : l'application l'affiche comme « quota du jour ».
   * 401/403 de Google veut dire que la cle du coach est refusee : 503, et
   * l'application dit au client de prevenir son coach.
   */
  if (!amont.ok) {
    if (amont.status === 429) return refus(route, 429, "quota-fournisseur", cors, client);
    if (amont.status === 401 || amont.status === 403) return refus(route, 503, "fournisseur-refus", cors, client);
    if (amont.status === 400) return refus(route, 502, "requete-refusee-fournisseur", cors, client);
    return refus(route, 502, "fournisseur-indisponible", cors, client);
  }

  let donnees;
  try {
    donnees = await amont.json();
  } catch (e) {
    return refus(route, 502, "fournisseur-indisponible", cors, client);
  }
  journal(route, 200, null, client);
  // Seules les reponses du modele repartent vers le telephone.
  return reponseJson({ candidates: Array.isArray(donnees.candidates) ? donnees.candidates : [] }, 200, cors);
}

/**
 * Revocation complete d'un client (coach par /admin/revoquer, ou fin d'acces
 * d'un client cree par la plateforme) : client et jetons revoques, invitations
 * non utilisees expirees, donnees de defis, communaute, Feu Vert et DÉCLIC
 * effacees.
 */
function requetesRevocation(db, clientId, maintenant) {
  return [
    db.prepare("UPDATE clients SET revoque_le = ?1 WHERE id = ?2 AND revoque_le IS NULL").bind(maintenant, clientId),
    db.prepare("UPDATE jetons SET revoque_le = ?1 WHERE client_id = ?2 AND revoque_le IS NULL").bind(maintenant, clientId),
    // Un client revoque sort de ses defis entre amis : son pseudo et son
    // total disparaissent des classements.
    db.prepare("DELETE FROM defis_participants WHERE client_id = ?1").bind(clientId),
    // ... et de la communaute : profil, scores, transformations, bravos,
    // signalements (requetesEffacementCommunaute, section Communaute).
    ...requetesEffacementCommunaute(db, clientId),
    // ... et de Feu Vert : Passeport et ligne du tableau de regularite.
    db.prepare("DELETE FROM feuvert WHERE client_id = ?1").bind(clientId),
    db.prepare("DELETE FROM feuvert_tableau WHERE client_id = ?1").bind(clientId),
    // ... et de sa carte DÉCLIC.
    db.prepare("DELETE FROM declic WHERE client_id = ?1").bind(clientId),
    db.prepare("DELETE FROM declic_seances WHERE client_id = ?1").bind(clientId),
    db.prepare("UPDATE invitations SET expire_le = ?1 WHERE client_id = ?2 AND utilise_le IS NULL AND expire_le > ?1").bind(maintenant, clientId)
  ];
}

/* ------------------------------------------------------------------ */
/* Plateforme Coach Neiram OS (12/12/2026) : code appli automatique     */
/* ------------------------------------------------------------------ */
/*
 * Joignable SEULEMENT par la liaison de service « APPLI » du Worker
 * coach-neiram-os (entree.js, classe PlateformeEntrypoint) : aucune route
 * publique, aucun secret. Deux operations, limitees aux clients que la
 * plateforme a elle-meme crees (colonne plateforme_ref) : elle ne lit ni ne
 * modifie aucun autre client, jeton, defi, communaute ou bilan.
 *  - plateformeAcces : formule et fin d'acces a jour ; si demande et si la
 *    formule ouvre l'appli (suivi hebdomadaire), nouveau client + code
 *    d'invitation (30 jours, usage unique), rendu une seule fois.
 *  - plateformeRevoquer : revocation complete (comme /admin/revoquer).
 * La coupure ne depend pas de la plateforme : le proxy bloque deja l'appli le
 * lendemain de fin_acces, et la tache planifiee revoque ces clients
 * (revoquerFinsPlateforme).
 */
const REF_PLATEFORME = /^[A-Za-z0-9_-]{1,64}$/;
const FORMULE_PLATEFORME = /^[a-z0-9-]{1,30}$/;
const JOUR_VALIDE = (j) => typeof j === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j) && !Number.isNaN(Date.parse(j + "T00:00:00Z")) && new Date(j + "T00:00:00Z").toISOString().slice(0, 10) === j;

export async function plateformeAcces(env, demande, maintenant = Date.now()) {
  const db = await base(env);
  if (!db) return { ok: false, erreur: "acces-non-configure" };
  const d = demande && typeof demande === "object" ? demande : {};
  const ref = String(d.ref || "");
  const formule = d.formule == null ? "" : String(d.formule);
  const fin = d.fin == null ? "" : String(d.fin);
  if (!REF_PLATEFORME.test(ref)) return { ok: false, erreur: "ref-invalide" };
  if (formule && !FORMULE_PLATEFORME.test(formule)) return { ok: false, erreur: "formule-invalide" };
  if (fin && !JOUR_VALIDE(fin)) return { ok: false, erreur: "date-invalide" };
  const actif = await db.prepare("SELECT id, libelle FROM clients WHERE plateforme_ref = ?1 AND revoque_le IS NULL ORDER BY cree_le DESC").bind(ref).first();
  const mettreAJour = () => db.prepare("UPDATE clients SET formule = ?1, fin_acces = ?2 WHERE plateforme_ref = ?3 AND revoque_le IS NULL").bind(formule || null, fin || null, ref).run();
  if (actif) {
    await mettreAJour(); // toutes les fiches du membre : aucune ne garde un ancien droit
    return { ok: true, client: actif.id, cree: false };
  }
  // Aucun client : rien a mettre a jour. Creation seulement sur demande, pour une formule avec appli, encore en cours.
  if (!d.creer || !FORMULES_APPLI.includes(formule) || suiviTermine(fin || null, maintenant)) return { ok: true, client: null, cree: false };
  const libelle = String(d.libelle || "").trim();
  if (!LIBELLE_VALIDE.test(libelle)) return { ok: false, erreur: "libelle-invalide" };
  const clientId = aleatoireHex(12);
  const code = nouveauCode();
  const expire = maintenant + DUREE_CODE_MS;
  // Deux demandes simultanees : une seule fiche, un seul code (la condition est revue dans l'insertion).
  const [pose] = await db.batch([
    db.prepare("INSERT INTO clients (id, libelle, cree_le, revoque_le, formule, fin_acces, plateforme_ref) SELECT ?1, ?2, ?3, NULL, ?4, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM clients WHERE plateforme_ref = ?6 AND revoque_le IS NULL)").bind(clientId, libelle, maintenant, formule, fin || null, ref),
    db.prepare("INSERT INTO invitations (empreinte, client_id, cree_le, expire_le, utilise_le) SELECT ?1, ?2, ?3, ?4, NULL WHERE EXISTS (SELECT 1 FROM clients WHERE id = ?2)").bind(await hachage("code:" + code), clientId, maintenant, expire)
  ]);
  if (!pose || !pose.meta || pose.meta.changes !== 1) {
    await mettreAJour();
    const autre = await db.prepare("SELECT id FROM clients WHERE plateforme_ref = ?1 AND revoque_le IS NULL").bind(ref).first();
    return { ok: true, client: (autre && autre.id) || null, cree: false };
  }
  return { ok: true, client: clientId, cree: true, code: code.slice(0, 4) + "-" + code.slice(4), expireLe: new Date(expire).toISOString() };
}

export async function plateformeRevoquer(env, demande, maintenant = Date.now()) {
  const db = await base(env);
  if (!db) return { ok: false, erreur: "acces-non-configure" };
  const ref = String((demande && demande.ref) || "");
  if (!REF_PLATEFORME.test(ref)) return { ok: false, erreur: "ref-invalide" };
  const r = await db.prepare("SELECT id FROM clients WHERE plateforme_ref = ?1 AND revoque_le IS NULL").bind(ref).all();
  for (const c of r.results || []) await db.batch(requetesRevocation(db, c.id, maintenant));
  return { ok: true, revoques: (r.results || []).length };
}

/** Tache planifiee : revoque les clients crees par la plateforme dont la fin d'acces est passee. */
export async function revoquerFinsPlateforme(env, maintenant = Date.now()) {
  const db = await base(env);
  if (!db) return 0;
  const r = await db
    .prepare("SELECT id FROM clients WHERE plateforme_ref IS NOT NULL AND revoque_le IS NULL AND fin_acces IS NOT NULL AND fin_acces < ?1 LIMIT 50")
    .bind(jourParis(maintenant))
    .all();
  for (const c of r.results || []) await db.batch(requetesRevocation(db, c.id, maintenant));
  return (r.results || []).length;
}

/* ------------------------------------------------------------------ */
/* Route /auth/activer : code d'invitation → jeton client               */
/* ------------------------------------------------------------------ */

async function activerCode(request, env, cors, ip) {
  const route = "/auth/activer";
  let db;
  try {
    db = await base(env);
  } catch (e) {
    db = null;
  }
  if (!db) return refus(route, 503, "acces-non-configure", cors);

  const maintenant = Date.now();
  const heure = heureUtc(maintenant);
  // Par adresse (prefixe /64 en IPv6) : chaque requete compte, meme illisible.
  const raisonIp = await depasse(
    db,
    [{ cle: `act:ip:${(await hachage(ip)).slice(0, 16)}:${heure}`, limite: PLAFONDS.activationParHeure, dureeMs: 2 * 3600000, raison: "trop-de-tentatives" }],
    maintenant
  );
  if (raisonIp) return refus(route, 429, raisonIp, cors);

  const lu = await lireJson(route, request, cors, TAILLE_MAX_AUTH);
  if (lu.reponse) return lu.reponse;
  const code = normaliserCode(lu.corps.code);
  if (code.length !== LONGUEUR_CODE || [...code].some((c) => !ALPHABET_CODE.includes(c))) {
    return refus(route, 400, "code-invalide", cors);
  }

  const empreinte = await hachage("code:" + code);
  // Usage unique, sans course possible : la mise a jour ne touche la ligne
  // que si elle n'est ni utilisee ni expiree.
  const mise = await db
    .prepare("UPDATE invitations SET utilise_le = ?1 WHERE empreinte = ?2 AND utilise_le IS NULL AND expire_le > ?1")
    .bind(maintenant, empreinte)
    .run();
  if (!mise || !mise.meta || mise.meta.changes !== 1) {
    // Plafond global : seulement les codes bien formes et FAUX (22/12/2026). Un vrai code passe toujours, meme pendant un
    // balayage (32^8 combinaisons, 10 essais par heure et par adresse).
    const raisonGlobale = await depasse(
      db,
      [{ cle: `act:global:${heure}`, limite: PLAFONDS.activationGlobaleParHeure, dureeMs: 2 * 3600000, raison: "trop-de-tentatives" }],
      maintenant
    );
    return refus(route, raisonGlobale ? 429 : 400, raisonGlobale || "code-invalide", cors);
  }

  const client = await db
    .prepare("SELECT c.id AS id, c.libelle AS libelle FROM invitations i JOIN clients c ON c.id = i.client_id WHERE i.empreinte = ?1 AND c.revoque_le IS NULL")
    .bind(empreinte)
    .first();
  if (!client) return refus(route, 400, "code-invalide", cors);
  // Fiche encore sous carte DÉCLIC : un code de suivi n'y donnerait qu'un
  // jeton refusé partout (fin d'accès, routes réservées). Marien convertit
  // d'abord la carte ; l'invitation reste utilisable après.
  const carteDeclic = await db.prepare("SELECT 1 AS x FROM declic WHERE client_id = ?1 AND type = 'declic'").bind(client.id).first();
  if (carteDeclic) {
    await db.prepare("UPDATE invitations SET utilise_le = NULL WHERE empreinte = ?1").bind(empreinte).run();
    return refus(route, 409, "carte-non-convertie", cors, client);
  }

  const jeton = aleatoireB64url(32);
  await db
    .prepare("INSERT INTO jetons (empreinte, client_id, cree_le, revoque_le) VALUES (?1, ?2, ?3, NULL)")
    .bind(await hachage(jeton), client.id, maintenant)
    .run();
  // Feu Vert (25/11/2026) : un membre inscrit par le coach recoit ses
  // reglages (cohorte, parcours, debut), et seulement les siens, pour que
  // l'application se pre-regle. Le code est deja consomme : une lecture
  // qui echoue ne doit pas faire echouer l'activation.
  let feuVert = null;
  try {
    const fiche = await db.prepare("SELECT cohorte, parcours FROM feuvert WHERE client_id = ?1").bind(client.id).first();
    if (fiche) feuVert = reglagesFeuVertServeur(fiche);
  } catch (e) {
    feuVert = null;
  }
  journal(route, 200, null, client);
  return reponseJson({ ok: true, jeton, libelle: client.libelle, ...(feuVert ? { feuVert } : {}) }, 200, cors);
}

/* ------------------------------------------------------------------ */
/* Routes /admin : reservees au coach (ADMIN_SECRET)                    */
/* ------------------------------------------------------------------ */

const LIBELLE_VALIDE = /^[\p{L}\p{N} .'-]{1,40}$/u;

/**
 * Invitations, liste des clients, revocation. Le secret du coach ne vit
 * que dans Cloudflare et sur son ordinateur : jamais dans l'application.
 * Sans ADMIN_SECRET (ou s'il est trop court), ces routes n'existent pas.
 */
async function routeAdmin(chemin, request, env, cors, ip) {
  const route = "/admin";
  // Espaces et retours a la ligne retires des deux cotes : un secret colle
  // dans Cloudflare ou dans l'Espace coach en emporte souvent un, invisible.
  const secret = String(env.ADMIN_SECRET || "").trim();
  if (secret.length < 32) return reponseJson({ ok: false, error: "not-found" }, 404, cors);

  let db;
  try {
    db = await base(env);
  } catch (e) {
    db = null;
  }
  if (!db) return refus(route, 503, "acces-non-configure", cors);

  const maintenant = Date.now();
  const fourni = (request.headers.get("Authorization") || "").replace(/^Bearer /, "").trim();
  if (!egaliteConstante(await hachage(fourni), await hachage(secret))) {
    const raison = await depasse(
      db,
      [{ cle: `admin:echec:${(await hachage(ip)).slice(0, 16)}:${heureUtc(maintenant)}`, limite: PLAFONDS.adminEchecsParHeure, dureeMs: 2 * 3600000, raison: "trop-de-tentatives" }],
      maintenant
    );
    return refus(route, raison ? 429 : 401, raison || "non-autorise", cors);
  }

  const lu = await lireJson(route, request, cors, TAILLE_MAX_AUTH);
  if (lu.reponse) return lu.reponse;
  const corps = lu.corps;

  if (chemin === "/admin/invitations") {
    let clientId = corps.client ? String(corps.client) : null;
    let libelle;
    if (clientId) {
      const c = await db.prepare("SELECT libelle FROM clients WHERE id = ?1 AND revoque_le IS NULL").bind(clientId).first();
      if (!c) return refus(route, 404, "client-inconnu", cors);
      libelle = c.libelle;
    } else {
      libelle = String(corps.libelle || "").trim();
      if (!LIBELLE_VALIDE.test(libelle)) return refus(route, 400, "libelle-invalide", cors);
      clientId = aleatoireHex(12);
      await db.prepare("INSERT INTO clients (id, libelle, cree_le, revoque_le) VALUES (?1, ?2, ?3, NULL)").bind(clientId, libelle, maintenant).run();
    }
    const code = nouveauCode();
    const expire = maintenant + DUREE_CODE_MS;
    // Un nouveau code remplace l'ancien s'il n'a pas servi : un code egare ne s'active plus.
    await db.prepare("UPDATE invitations SET expire_le = ?1 WHERE client_id = ?2 AND utilise_le IS NULL AND expire_le > ?1").bind(maintenant, clientId).run();
    await db
      .prepare("INSERT INTO invitations (empreinte, client_id, cree_le, expire_le, utilise_le) VALUES (?1, ?2, ?3, ?4, NULL)")
      .bind(await hachage("code:" + code), clientId, maintenant, expire)
      .run();
    return reponseJson({ ok: true, client: clientId, libelle, code: code.slice(0, 4) + "-" + code.slice(4), expireLe: new Date(expire).toISOString() }, 200, cors);
  }

  if (chemin === "/admin/clients") {
    const r = await db
      .prepare(
        "SELECT c.id AS id, c.libelle AS libelle, c.cree_le AS cree_le, c.revoque_le AS revoque_le, c.formule AS formule, c.appli_jusqu AS appli_jusqu, c.fin_acces AS fin_acces, (SELECT COUNT(*) FROM jetons j WHERE j.client_id = c.id AND j.revoque_le IS NULL) AS jetons FROM clients c ORDER BY c.cree_le"
      )
      .all();
    return reponseJson({ ok: true, clients: r.results || [] }, 200, cors);
  }

  // Formule et « appli maintenue jusqu'au » d'un client (12/12/2026). formule « » : non renseignée (accès inchangé).
  if (chemin === "/admin/clients/formule") {
    const clientId = String(corps.client || "");
    const formule = corps.formule == null ? "" : String(corps.formule);
    const jusqu = corps.appli_jusqu == null ? "" : String(corps.appli_jusqu);
    const fin = corps.fin_acces == null ? "" : String(corps.fin_acces);
    if (fin && !(/^\d{4}-\d{2}-\d{2}$/.test(fin) && !Number.isNaN(Date.parse(fin + "T00:00:00Z")))) return refus(route, 400, "date-invalide", cors);
    if (formule && !FORMULES.includes(formule)) return refus(route, 400, "formule-invalide", cors);
    if (jusqu && !(/^\d{4}-\d{2}-\d{2}$/.test(jusqu) && !Number.isNaN(Date.parse(jusqu + "T00:00:00Z")))) return refus(route, 400, "date-invalide", cors);
    const r = await db.prepare("UPDATE clients SET formule = ?1, appli_jusqu = ?2, fin_acces = ?3 WHERE id = ?4").bind(formule || null, jusqu || null, fin || null, clientId).run();
    if (!(r && r.meta && r.meta.changes)) return refus(route, 404, "client-inconnu", cors);
    return reponseJson({ ok: true, client: clientId, formule: formule || null, appli_jusqu: jusqu || null, fin_acces: fin || null, appli: appliAutorisee(formule || null, jusqu || null, maintenant) && !suiviTermine(fin || null, maintenant) }, 200, cors);
  }

  if (chemin === "/admin/revoquer") {
    const clientId = String(corps.client || "");
    const c = await db.prepare("SELECT id FROM clients WHERE id = ?1").bind(clientId).first();
    if (!c) return refus(route, 404, "client-inconnu", cors);
    await db.batch(requetesRevocation(db, clientId, maintenant));
    return reponseJson({ ok: true }, 200, cors);
  }

  if (chemin === "/admin/communaute") return reponseJson(await adminCommunaute(db, corps), 200, cors);

  if (chemin === "/admin/presence") return reponseJson({ ok: true, clients: await adminPresence(db, maintenant) }, 200, cors);

  if (chemin.startsWith("/admin/declic/")) {
    const r = await adminDeclic(chemin, db, corps, maintenant);
    if (r.erreur) return refus(route, r.statut || 400, r.erreur, cors);
    return reponseJson({ ok: true, ...r }, 200, cors);
  }

  if (chemin === "/admin/feuvert") {
    const r = await adminFeuVert(db, corps, maintenant);
    if (r.erreur) return refus(route, r.statut || 400, r.erreur, cors);
    return reponseJson({ ok: true, ...r }, 200, cors);
  }

  return reponseJson({ ok: false, error: "not-found" }, 404, cors);
}

/* ------------------------------------------------------------------ */
/* Route /coach-sync : relaie vers Apps Script, signe (HMAC)            */
/* ------------------------------------------------------------------ */

// Types d'evenements que l'application envoie reellement.
//
// alerte_decalages et resume_hebdo manquaient a cette liste : les deux
// etaient donc rejetes en 400 par le proxy, y compris AVANT la migration.
// Le coach n'a jamais recu ni la derive d'horaire, ni le taux de respect
// hebdomadaire.
const TYPES_AUTORISES = [
  "pointage",
  "justification",
  "semaine_difficile",
  "alerte_semaines_difficiles",
  "alerte_seances_manquees",
  "alerte_decalages",
  "resume_hebdo",
  // Sommeil et stress (24 octobre 2026) : le detail tient dans « message ».
  "alerte_sommeil_stress",
  // Autre sport (24 octobre 2026) : sport, duree, RPE et charge dans « message ».
  "activite",
  // Smart Coach (25 octobre 2026). alerte_inactivite est produite ICI (tache
  // planifiee) : un telephone ne peut pas l'envoyer (TYPES_SERVEUR).
  "alerte_inactivite",
  "alerte_poids",
  "alerte_nutrition",
  // Feu Vert (14 novembre 2026) : check-in du lundi. Semaine dans weekKey,
  // resume dans message, victoire dans note, blocage dans motif.
  "checkin_feu_vert",
  // Carte DÉCLIC (4 decembre 2026) : pointage d'une seance du programme
  // (date, dureeMin, rpe, note ; numero de seance dans message) et alerte
  // de fin (8e seance ou J+21), produite ICI seulement (TYPES_SERVEUR).
  "declic",
  "alerte_declic_fin"
];

/** Types que seul le Worker emet : refuses sur /coach-sync. */
const TYPES_SERVEUR = ["alerte_inactivite", "alerte_declic_fin", "vente_declic"];

/** Gravite d'une alerte (app/src/lib/gravite-alertes.js). */
const NIVEAUX_ALERTE = ["info", "attention", "critique"];

const LONGUEUR_MAX_TEXTE = 500;
const MARQUE_NON_VERIFIE = " (non vérifié)";

/**
 * Nombre transmis tel quel, 0 compris ; vide si absent ou illisible.
 * (« Number(x) || "" » effacait les zeros : un resume hebdo a 0 decale
 * arrivait avec une colonne Decales vide dans le classeur du coach.)
 */
function nombreOuVide(valeur) {
  if (valeur === undefined || valeur === null || valeur === "") return "";
  const n = Number(valeur);
  return Number.isFinite(n) ? n : "";
}

function texteCourt(valeur) {
  if (valeur === undefined || valeur === null) return "";
  return String(valeur).slice(0, LONGUEUR_MAX_TEXTE);
}

async function hmacHex(secret, message) {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(message)));
  return Array.from(sig, (o) => o.toString(16).padStart(2, "0")).join("");
}

/**
 * Enveloppe signee pour Apps Script (v2).
 *
 * Le secret ne voyage plus : seule la signature HMAC-SHA256 de
 * « v2.<horodatage>.<nonce>.<charge> » part avec l'evenement. Le script
 * refuse une signature fausse, un horodatage de plus de 5 minutes, et un
 * nonce deja vu (rejeu). Apps Script ne donne pas acces aux en-tetes HTTP :
 * tout est donc dans le corps.
 */
async function signerEvenement(propre, secret, maintenant = Date.now(), nonce = aleatoireHex(16)) {
  const charge = JSON.stringify(propre);
  const sig = await hmacHex(secret, "v2." + maintenant + "." + nonce + "." + charge);
  return JSON.stringify({ v: 2, ts: maintenant, nonce, charge, sig });
}

/**
 * L'evenement tel qu'il part vers Apps Script : reconstruit champ par champ,
 * chaque texte plafonne. Sert au relais /coach-sync et a la tache planifiee
 * d'inactivite, pour que le script recoive toujours la meme forme.
 */
function evenementPropre(evenement, libelle) {
  const propre = {
    type: texteCourt(evenement.type),
    client: libelle,
    date: texteCourt(evenement.date),
    creneau: texteCourt(evenement.creneau),
    lieu: texteCourt(evenement.lieu),
    heureReelle: texteCourt(evenement.heureReelle),
    retard: !!evenement.retard,
    maintien: !!evenement.maintien,
    dureeMin: nombreOuVide(evenement.dureeMin),
    rpe: nombreOuVide(evenement.rpe),
    ecartMin: nombreOuVide(evenement.ecartMin),
    motif: texteCourt(evenement.motif),
    message: texteCourt(evenement.message),
    note: texteCourt(evenement.note),
    weekKey: texteCourt(evenement.weekKey),
    nbManquees: nombreOuVide(evenement.nbManquees),
    // Champs des deux alertes ajoutees tardivement. Sans eux, le type
    // passait la liste blanche mais arrivait vide de chiffres en aval : le
    // proxy reconstruit l'evenement champ par champ, donc tout champ non
    // nomme ici est silencieusement perdu.
    nbDecalages: nombreOuVide(evenement.nbDecalages),
    honored: nombreOuVide(evenement.honored),
    resolved: nombreOuVide(evenement.resolved),
    missed: nombreOuVide(evenement.missed),
    shifted: nombreOuVide(evenement.shifted),
    pct: Number.isFinite(Number(evenement.pct)) ? Number(evenement.pct) : "",
    // Smart Coach (25 octobre 2026) : gravite de l'alerte et jours
    // d'inactivite. Un niveau inconnu est vide : le script prend alors
    // celui de sa table (niveauParDefaut).
    niveau: NIVEAUX_ALERTE.includes(evenement.niveau) ? evenement.niveau : "",
    nbJours: nombreOuVide(evenement.nbJours),
    envoyeLe: texteCourt(evenement.envoyeLe)
  };

  const creneauxPlafonnes = (liste) =>
    liste.slice(0, 20).map((m) => ({
      jour: texteCourt(m && m.jour),
      heure: texteCourt(m && m.heure),
      date: texteCourt(m && m.date),
      lieu: texteCourt(m && m.lieu)
    }));

  if (Array.isArray(evenement.creneauxManques)) {
    propre.creneauxManques = creneauxPlafonnes(evenement.creneauxManques);
  }
  if (Array.isArray(evenement.creneauxDecales)) {
    propre.creneauxDecales = creneauxPlafonnes(evenement.creneauxDecales);
  }

  return propre;
}

async function relaiCoachSync(request, env, cors, ip) {
  const route = "/coach-sync";
  if (!env.COACH_SYNC_URL || !env.COACH_SYNC_SECRET) return refus(route, 503, "proxy-non-configure", cors);

  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  const maintenant = Date.now();

  if (db) {
    const liste = client
      ? [
          { cle: `sync:min:${client.id}:${minute(maintenant)}`, limite: PLAFONDS.syncParMinute, dureeMs: 120000, raison: "trop-de-requetes" },
          { cle: `sync:jour:${client.id}:${jourUtc(maintenant)}`, limite: PLAFONDS.syncParJour, dureeMs: 2 * 86400000, raison: "trop-de-requetes" }
        ]
      : [{ cle: `sync:ip:${(await hachage(ip)).slice(0, 16)}:${heureUtc(maintenant)}`, limite: PLAFONDS.syncAnonymeParHeure, dureeMs: 2 * 3600000, raison: "trop-de-requetes" }];
    // L'un apres l'autre : un refus « par minute » n'entame pas le quota du jour.
    for (const plafond of liste) {
      const raison = await depasse(db, [plafond], maintenant);
      if (raison) return refus(route, 429, raison, cors, client);
    }
  } else if (tropDeRequetes("sync:" + ip, "sync")) {
    return refus(route, 429, "trop-de-requetes", cors);
  }

  const lu = await lireJson(route, request, cors, TAILLE_MAX_SYNC);
  if (lu.reponse) return lu.reponse;
  const evenement = lu.corps;

  if (!TYPES_AUTORISES.includes(String(evenement.type || ""))) {
    return refus(route, 400, "type-inconnu", cors, client);
  }
  // Une alerte d'inactivite ne peut venir que de la tache planifiee : un
  // client ne doit pas pouvoir en fabriquer une, ni en effacer une vraie.
  if (TYPES_SERVEUR.includes(String(evenement.type))) {
    return refus(route, 400, "type-reserve", cors, client);
  }
  // Membre Feu Vert : seulement le pointage et le check-in de son ecran.
  if (client && client.feuVert && !TYPES_FEU_VERT.includes(String(evenement.type))) {
    return refusFeuVert(route, cors, client);
  }
  // Carte DÉCLIC : seulement le pointage de son programme ; et ce type-la
  // n'est accepte que d'un client DÉCLIC identifie (jamais anonyme).
  if (client && client.declic && !TYPES_DECLIC.includes(String(evenement.type))) {
    return refus(route, 403, "reserve-coaching-individuel", cors, client);
  }
  if (String(evenement.type) === "declic" && !(client && client.declic)) {
    return refus(route, 403, "reserve-declic", cors, client);
  }

  // On reconstruit l'evenement champ par champ : rien d'inattendu ne passe,
  // et chaque texte est plafonne avant d'atteindre le Google Sheets / les mails.
  //
  // LE PRENOM VIENT DE LA FICHE CLIENT, jamais de la requete : un jeton
  // valide dit qui ecrit. Sans jeton (mode transition), le prenom annonce
  // est garde mais marque « (non vérifié) » dans le classeur du coach.
  const propre = evenementPropre(
    evenement,
    client
      ? texteCourt(client.libelle)
      : texteCourt(evenement.client).slice(0, LONGUEUR_MAX_TEXTE - MARQUE_NON_VERIFIE.length) + MARQUE_NON_VERIFIE
  );

  let amont;
  try {
    amont = await fetch(env.COACH_SYNC_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: await signerEvenement(propre, env.COACH_SYNC_SECRET, maintenant),
      ...signalScript()
    });
  } catch (e) {
    return refus(route, 502, "amont-injoignable", cors, client);
  }

  // Apps Script repond 200 avec { ok: true } ou { ok: false, error }.
  // On transmet la reponse pour que l'application sache si l'evenement est
  // reellement arrive — c'est ce qui evite de perdre un pointage en silence.
  const ok = await reponseScriptOk(amont);
  journal(route, ok ? 200 : 502, ok ? null : "destination-refus", client);
  // Carte DÉCLIC : le compteur de seances est tenu ICI, pas sur le telephone.
  if (ok && client && client.declic && String(evenement.type) === "declic" && db) {
    await compterSeanceDeclic(env, db, client, propre.date, maintenant).catch(() => null);
  }
  return reponseJson({ ok, verifie: Boolean(client) }, ok ? 200 : 502, cors);
}

/* ------------------------------------------------------------------ */
/* Presence et inactivite (Smart Coach, 25 octobre 2026)                */
/* ------------------------------------------------------------------ */
/*
 * L'application ne peut pas signaler un client qui ne l'ouvre plus. Elle
 * envoie donc, au plus une fois par jour et a l'ouverture (coaching en
 * ligne seulement), POST /presence { derniereSaisie: "AAAA-MM-JJ" } : la
 * date de sa derniere saisie reelle (repas, seance, pesee, journal).
 *
 * Table presence, une ligne par client :
 *   vu_le            derniere presence recue (ms) ;
 *   derniere_saisie  la plus recente date de saisie annoncee ;
 *   niveau           dernier niveau d'alerte envoye au coach (NULL : aucun) ;
 *   alerte_le        quand (ms).
 * Seule une SAISIE remet niveau et alerte_le a zero : une presence dont la
 * date de derniere saisie avance (decision du coach du 25/10/2026 : ouvrir
 * l'appli sans rien noter ne compte pas comme un retour).
 *
 * Tache planifiee, une fois par jour entre 8 h et 9 h (heure de Paris) et
 * seulement si la precedente date de plus de 20 h : pour chaque client non
 * revoque QUI A DEJA ENVOYE UNE PRESENCE AVEC UNE DATE DE SAISIE, jours =
 * jours (dates de Paris) depuis derniere_saisie. vu_le ne compte pas.
 *   4 a 6 jours : « attention » ; 7 jours et plus : « critique ».
 * Une seule alerte par niveau tant que le client n'a rien saisi de neuf.
 * Un client qui n'a jamais active son code n'a pas de ligne, et un client
 * sans aucune saisie connue n'a pas de date : ni l'un ni l'autre n'est alerte.
 *
 * L'alerte part vers Apps Script comme /coach-sync : meme adresse
 * (COACH_SYNC_URL), meme enveloppe signee (signerEvenement), type
 * « alerte_inactivite ». Rien d'autre que le libelle du client, le nombre
 * de jours et le niveau.
 */

const INACTIVITE_ATTENTION_JOURS = 4;
const INACTIVITE_CRITIQUE_JOURS = 7;
const RANG_NIVEAU = { info: 1, attention: 2, critique: 3 };
const HEURE_INACTIVITE = 8; // de 8 h a 9 h, heure de Paris
const INACTIVITE_ECART_MIN_MS = 20 * 3600000;
// Derniere execution : une ligne de la table compteurs (n = horodatage).
const CLE_TACHE_INACTIVITE = "tache:inactivite";
const TAILLE_MAX_PRESENCE = 1024;
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const MS_JOUR = 86400000;

/** Date (AAAA-MM-JJ) a Paris pour un instant donne. */
function dateParis(maintenant) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(maintenant));
}

const ecartJours = (plusTard, plusTot) => Math.round((Date.parse(plusTard + "T00:00:00Z") - Date.parse(plusTot + "T00:00:00Z")) / MS_JOUR);

/** Date ISO plausible : bien formee, reelle, pas apres demain. */
function dateSaisieValide(d, maintenant) {
  if (typeof d !== "string" || !DATE_ISO.test(d)) return false;
  const t = Date.parse(d + "T00:00:00Z");
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== d) return false;
  return d >= "2020-01-01" && ecartJours(d, dateParis(maintenant)) <= 1;
}

/** Jours depuis la derniere saisie, a Paris ; null sans saisie connue. */
function joursInactivite(ligne, maintenant) {
  if (!ligne || !ligne.derniere_saisie) return null;
  return Math.max(0, ecartJours(dateParis(maintenant), ligne.derniere_saisie));
}

function niveauInactivite(jours) {
  if (jours == null) return null;
  if (jours >= INACTIVITE_CRITIQUE_JOURS) return "critique";
  if (jours >= INACTIVITE_ATTENTION_JOURS) return "attention";
  return null;
}

const messageInactivite = (jours) => "Aucune saisie depuis " + jours + " jours";

async function routePresence(request, env, cors) {
  const route = "/presence";
  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  // Mode transition : identifier accepte une requete sans jeton. Pas ici.
  if (!client) return refus(route, 401, "acces-requis", cors);
  if (!db) return refus(route, 503, "acces-non-configure", cors);
  // Carte DÉCLIC : pas de suivi d'inactivité (il a ses propres rappels).
  if (client.declic) return refus(route, 403, "reserve-coaching-individuel", cors, client);

  const maintenant = Date.now();
  const raison = await depasse(
    db,
    [{ cle: `presence:jour:${client.id}:${jourUtc(maintenant)}`, limite: PLAFONDS.presenceParJour, dureeMs: 2 * MS_JOUR, raison: "trop-de-requetes" }],
    maintenant
  );
  if (raison) return refus(route, 429, raison, cors, client);

  const lu = await lireJson(route, request, cors, TAILLE_MAX_PRESENCE);
  if (lu.reponse) return lu.reponse;
  const brute = lu.corps.derniereSaisie;
  let derniere = null;
  if (brute !== undefined && brute !== null && brute !== "") {
    if (!dateSaisieValide(brute, maintenant)) return refus(route, 400, "date-invalide", cors, client);
    derniere = brute;
  }

  // La date de saisie ne recule pas (une reinstallation sans sauvegarde
  // n'efface pas ce que le Worker sait deja). L'alerte ne se remet a zero
  // que si elle AVANCE : une simple ouverture garde le niveau deja signale.
  // (SQLite evalue chaque SET sur l'ancienne ligne : « presence.* » est
  // l'etat d'avant la mise a jour.)
  const avance =
    "excluded.derniere_saisie IS NOT NULL AND (presence.derniere_saisie IS NULL OR excluded.derniere_saisie > presence.derniere_saisie)";
  await db
    .prepare(
      "INSERT INTO presence (client_id, vu_le, derniere_saisie, alerte_le, niveau) VALUES (?1, ?2, ?3, NULL, NULL) " +
        "ON CONFLICT(client_id) DO UPDATE SET vu_le = excluded.vu_le, " +
        `alerte_le = CASE WHEN ${avance} THEN NULL ELSE presence.alerte_le END, ` +
        `niveau = CASE WHEN ${avance} THEN NULL ELSE presence.niveau END, ` +
        "derniere_saisie = CASE WHEN excluded.derniere_saisie IS NULL THEN presence.derniere_saisie " +
        "WHEN presence.derniere_saisie IS NULL OR excluded.derniere_saisie > presence.derniere_saisie THEN excluded.derniere_saisie " +
        "ELSE presence.derniere_saisie END"
    )
    .bind(client.id, maintenant, derniere)
    .run();
  journal(route, 200, null, client);
  return reponseJson({ ok: true }, 200, cors);
}

/** Pour l'Espace coach : tous les clients non revoques, avec ou sans presence. */
async function adminPresence(db, maintenant) {
  const r = await db
    .prepare(
      "SELECT c.id AS id, c.libelle AS libelle, p.vu_le AS vu_le, p.derniere_saisie AS derniere_saisie, p.niveau AS alerte " +
        "FROM clients c LEFT JOIN presence p ON p.client_id = c.id WHERE c.revoque_le IS NULL ORDER BY c.cree_le"
    )
    .all();
  return (r.results || []).map((l) => {
    const jours = joursInactivite(l, maintenant);
    return {
      id: l.id,
      libelle: l.libelle,
      vuLe: l.vu_le || null,
      derniereSaisie: l.derniere_saisie || null,
      jours,
      niveau: niveauInactivite(jours),
      alerteEnvoyee: l.alerte || null
    };
  });
}

/** Delai maximal accorde au script Google (17/11/2026). */
const DELAI_SCRIPT_MS = 15000;

/** Option `signal` de fetch : abandon apres DELAI_SCRIPT_MS, si disponible. */
function signalScript() {
  return typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(DELAI_SCRIPT_MS) } : {};
}

/**
 * Le script Google a-t-il VRAIMENT accepte ? (17 novembre 2026)
 *
 * Seul un JSON dont `ok` vaut exactement true compte. Une page HTML servie
 * en 200 (connexion Google, « script introuvable », quota, deploiement
 * retire) etait prise pour un succes : la reservation ou le pointage etait
 * perdu en silence, et la page ne basculait pas sur son repli.
 */
async function reponseScriptOk(amont) {
  if (!amont || !amont.ok) return false;
  try {
    const d = JSON.parse(await amont.text());
    return Boolean(d) && typeof d === "object" && d.ok === true;
  } catch (e) {
    return false;
  }
}

/** Envoie un evenement au script Google, signe. Rend true si accepte. */
async function remettreAuScript(env, propre, maintenant) {
  try {
    const amont = await fetch(env.COACH_SYNC_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: await signerEvenement(propre, env.COACH_SYNC_SECRET, maintenant),
      ...signalScript()
    });
    return await reponseScriptOk(amont);
  } catch (e) {
    // Reseau coupe ou delai depasse (AbortSignal.timeout).
    return false;
  }
}

/**
 * Tache planifiee : alertes d'inactivite. Rend un bilan pour les tests :
 * { raison } si elle ne tourne pas, sinon { envoyees, echecs, remises }.
 */
async function alerterInactivite(env, maintenant) {
  if (!env.COACH_SYNC_URL || !env.COACH_SYNC_SECRET) return { raison: "non-configure" };
  if (heureParis(maintenant) !== HEURE_INACTIVITE) return { raison: "hors-horaire" };
  const db = await base(env);
  if (!db) return { raison: "sans-base" };

  // Reservation atomique de l'execution du jour : la ligne n'est ecrite que
  // si la precedente date de plus de 20 h (le Cron passe 4 fois entre 8 h
  // et 9 h ; un seul passage travaille).
  const prise = await db
    .prepare(
      "INSERT INTO compteurs (cle, n, expire_le) VALUES (?1, ?2, ?3) ON CONFLICT(cle) DO UPDATE SET n = excluded.n, expire_le = excluded.expire_le WHERE compteurs.n <= ?4 RETURNING n"
    )
    .bind(CLE_TACHE_INACTIVITE, maintenant, maintenant + 7 * MS_JOUR, maintenant - INACTIVITE_ECART_MIN_MS)
    .first();
  if (!prise) return { raison: "deja-faite" };

  const bilan = { envoyees: 0, echecs: 0, remises: 0 };
  const r = await db
    .prepare(
      "SELECT p.client_id AS id, c.libelle AS libelle, p.vu_le AS vu_le, p.derniere_saisie AS derniere_saisie, p.niveau AS niveau, c.formule AS formule, c.appli_jusqu AS appli_jusqu, c.fin_acces AS fin_acces " +
        "FROM presence p JOIN clients c ON c.id = p.client_id WHERE c.revoque_le IS NULL"
    )
    .all();
  for (const l of r.results || []) {
    // Suivi termine ou formule sans l'appli : son silence est normal
    if (suiviTermine(l.fin_acces, maintenant) || !appliAutorisee(l.formule, l.appli_jusqu, maintenant)) continue;
    const jours = joursInactivite(l, maintenant);
    const cible = niveauInactivite(jours);
    if (!cible) {
      // Revenu sans que la presence ait remis a zero (cas limite) : on oublie.
      if (l.niveau) {
        await db.prepare("UPDATE presence SET niveau = NULL, alerte_le = NULL WHERE client_id = ?1 AND derniere_saisie IS ?2").bind(l.id, l.derniere_saisie).run();
        bilan.remises++;
      }
      continue;
    }
    if ((RANG_NIVEAU[cible] || 0) <= (RANG_NIVEAU[l.niveau] || 0)) continue;
    const propre = evenementPropre(
      { type: "alerte_inactivite", niveau: cible, nbJours: jours, message: messageInactivite(jours), envoyeLe: new Date(maintenant).toISOString() },
      texteCourt(l.libelle)
    );
    if (await remettreAuScript(env, propre, maintenant)) {
      // Saisie inchangee : une saisie arrivee entre-temps garde sa remise a zero.
      await db.prepare("UPDATE presence SET niveau = ?1, alerte_le = ?2 WHERE client_id = ?3 AND derniere_saisie = ?4").bind(cible, maintenant, l.id, l.derniere_saisie).run();
      bilan.envoyees++;
    } else {
      bilan.echecs++;
    }
  }
  journal("/cron/inactivite", 200, null, null);
  return bilan;
}

/* ------------------------------------------------------------------ */
/* Notifications push (7 octobre 2026)                                  */
/* ------------------------------------------------------------------ */
/*
 * Les rappels de l'application ne partent que quand elle est ouverte : un
 * telephone met une application web en pause des qu'on la quitte. Pour
 * qu'un rappel de creneau arrive application fermee, il faut qu'un serveur
 * l'envoie a l'heure dite. C'est ce que fait cette partie.
 *
 * Ce qui est stocke, par telephone (cle « ab: » + empreinte de l'adresse) :
 *   - l'adresse de notification fournie par Apple ou Google (anonyme) ;
 *   - les rappels des 7 prochains jours : heure, titre, texte.
 * Aucun nom, aucune donnee de suivi : l'application calcule les rappels
 * sur le telephone et n'envoie que leur texte.
 *
 * Les cles VAPID (qui prouvent aux services d'Apple et Google que les
 * notifications viennent bien de nous) sont creees par le Worker lui-meme
 * a la premiere demande et gardees dans le KV : personne n'a de secret a
 * copier.
 */

const PUSH_RAPPELS_MAX = 60;
const PUSH_HORIZON_MS = 8 * 24 * 3600 * 1000;
const PUSH_TAILLE_MAX = 32 * 1024;
const PUSH_TEXTE_MAX = 200;
const PUSH_SUJET_VAPID = "https://coachneiram.github.io/coach-neiram-app/";

// Seuls les services de notification des navigateurs sont joignables :
// sans cette liste, le proxy pourrait etre utilise pour appeler n'importe
// quelle adresse a intervalle regulier.
const PUSH_HOTES_AUTORISES = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^web\.push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9.-]+\.notify\.windows\.com$/
];

function b64url(octets) {
  let bin = "";
  const t = new Uint8Array(octets);
  for (let i = 0; i < t.length; i++) bin += String.fromCharCode(t[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deB64url(texte) {
  const norme = String(texte).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(norme + "===".slice((norme.length + 3) % 4));
  const t = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) t[i] = bin.charCodeAt(i);
  return t;
}

function concat(...parties) {
  const total = parties.reduce((n, p) => n + p.length, 0);
  const t = new Uint8Array(total);
  let i = 0;
  for (const p of parties) {
    t.set(p, i);
    i += p.length;
  }
  return t;
}

const texteEnOctets = (t) => new TextEncoder().encode(t);

async function hkdf(sel, ikm, info, longueur) {
  const cle = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info }, cle, longueur * 8);
  return new Uint8Array(bits);
}

/** Cle privee P-256 a partir de d (32 octets) et du point public (65 octets). */
function jwkPrive(d, publique) {
  return { kty: "EC", crv: "P-256", d: b64url(d), x: b64url(publique.slice(1, 33)), y: b64url(publique.slice(33, 65)), ext: true };
}

/**
 * Chiffrement d'une notification, RFC 8291 (aes128gcm, un seul bloc).
 * `ephemere` et `sel` ne sont fournis que par les tests (vecteurs du RFC) ;
 * en usage normal ils sont tires au hasard a chaque envoi.
 */
async function chiffrerWebPush({ texte, p256dh, auth, ephemere = null, sel = null }) {
  const cleClient = deB64url(p256dh);
  const secretAuth = deB64url(auth);
  const salt = sel || crypto.getRandomValues(new Uint8Array(16));

  let privee;
  let publique;
  if (ephemere) {
    publique = deB64url(ephemere.publique);
    privee = await crypto.subtle.importKey("jwk", jwkPrive(deB64url(ephemere.privee), publique), { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  } else {
    const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    privee = paire.privateKey;
    publique = new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey));
  }

  const publiqueClient = await crypto.subtle.importKey("raw", cleClient, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secretEcdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: publiqueClient }, privee, 256));

  const ikm = await hkdf(secretAuth, secretEcdh, concat(texteEnOctets("WebPush: info\0"), cleClient, publique), 32);
  const cek = await hkdf(salt, ikm, texteEnOctets("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, texteEnOctets("Content-Encoding: nonce\0"), 12);

  const cleAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const clair = concat(texteEnOctets(texte), new Uint8Array([2]));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cleAes, clair));

  const taille = new Uint8Array([0, 0, 16, 0]); // rs = 4096
  return concat(salt, taille, new Uint8Array([publique.length]), publique, chiffre);
}

/** Cles VAPID du Worker : creees une fois, puis relues dans le KV. */
async function clesVapid(env) {
  const stockees = await env.PUSH_KV.get("vapid", "json");
  if (stockees && stockees.jwk && stockees.publique) return stockees;
  const paire = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", paire.privateKey);
  const publique = b64url(await crypto.subtle.exportKey("raw", paire.publicKey));
  await env.PUSH_KV.put("vapid", JSON.stringify({ jwk, publique }));
  // Relecture : si deux demandes ont cree une paire au meme moment, tout le
  // monde utilise celle qui est restee dans le KV.
  return (await env.PUSH_KV.get("vapid", "json")) || { jwk, publique };
}

async function enTeteVapid(adresse, vapid, maintenant) {
  const aud = new URL(adresse).origin;
  const entete = b64url(texteEnOctets(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const contenu = b64url(texteEnOctets(JSON.stringify({ aud, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: PUSH_SUJET_VAPID })));
  const cle = await crypto.subtle.importKey("jwk", vapid.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, texteEnOctets(entete + "." + contenu));
  return `vapid t=${entete}.${contenu}.${b64url(signature)}, k=${vapid.publique}`;
}

/** Envoie une notification ; rend le statut HTTP du service (0 si injoignable). */
async function envoyerPush(abonnement, message, vapid, maintenant) {
  let corps;
  try {
    corps = await chiffrerWebPush({ texte: JSON.stringify(message), p256dh: abonnement.keys.p256dh, auth: abonnement.keys.auth });
  } catch (e) {
    return 410; // cles inutilisables : aucun envoi n'aboutira jamais, l'abonnement est oublie
  }
  try {
    const r = await fetch(abonnement.endpoint, {
      method: "POST",
      headers: {
        Authorization: await enTeteVapid(abonnement.endpoint, vapid, maintenant),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "3600",
        Urgency: "high"
      },
      body: corps
    });
    return r.status;
  } catch (e) {
    return 0;
  }
}

function adresseAutorisee(adresse) {
  try {
    const u = new URL(adresse);
    return u.protocol === "https:" && PUSH_HOTES_AUTORISES.some((m) => m.test(u.hostname));
  } catch (e) {
    return false;
  }
}

async function empreinte(texte) {
  const h = await crypto.subtle.digest("SHA-256", texteEnOctets(texte));
  return b64url(h).slice(0, 32);
}

/** Abonnement et rappels nettoyes ; null si quelque chose ne va pas. */
function abonnementPropre(brut, maintenant) {
  const ab = brut && brut.abonnement;
  if (!ab || typeof ab.endpoint !== "string" || !adresseAutorisee(ab.endpoint)) return null;
  const cles = ab.keys || {};
  if (typeof cles.p256dh !== "string" || typeof cles.auth !== "string") return null;
  if (cles.p256dh.length > 120 || cles.auth.length > 40) return null;
  // Point P-256 non compresse (65 octets) et secret de 16 octets : la seule forme que donne un navigateur.
  if (!/^B[A-Za-z0-9_-]{86}=?$/.test(cles.p256dh) || !/^[A-Za-z0-9_-]{22}={0,2}$/.test(cles.auth)) return null;
  const rappels = (Array.isArray(brut.rappels) ? brut.rappels : [])
    .map((r) => ({
      quand: Number(r && r.quand),
      titre: String((r && r.titre) || "").slice(0, PUSH_TEXTE_MAX),
      texte: String((r && r.texte) || "").slice(0, PUSH_TEXTE_MAX),
      tag: String((r && r.tag) || "").slice(0, 60)
    }))
    .filter((r) => Number.isFinite(r.quand) && r.quand > maintenant - 15 * 60 * 1000 && r.quand < maintenant + PUSH_HORIZON_MS && r.titre)
    .sort((a, b) => a.quand - b.quand)
    .slice(0, PUSH_RAPPELS_MAX);
  return { abonnement: { endpoint: ab.endpoint, keys: { p256dh: cles.p256dh, auth: cles.auth } }, rappels, majLe: maintenant };
}

async function routePush(chemin, request, env, cors, ip) {
  if (!env.PUSH_KV) return reponseJson({ ok: false, error: "push-non-configure" }, 503, cors);
  if (tropDeRequetes("push:" + ip, "push")) return reponseJson({ ok: false, error: "trop-de-requetes" }, 429, cors);

  let corps = {};
  try {
    const brut = await request.text();
    if (brut.length > PUSH_TAILLE_MAX) return reponseJson({ ok: false, error: "requete-trop-grosse" }, 413, cors);
    corps = brut ? JSON.parse(brut) : {};
  } catch (e) {
    return reponseJson({ ok: false, error: "json-invalide" }, 400, cors);
  }

  if (chemin === "/push/cle") {
    const vapid = await clesVapid(env);
    return reponseJson({ ok: true, cle: vapid.publique }, 200, cors);
  }

  if (chemin === "/push/abonner") {
    const propre = abonnementPropre(corps, Date.now());
    if (!propre) return reponseJson({ ok: false, error: "abonnement-invalide" }, 400, cors);
    await env.PUSH_KV.put("ab:" + (await empreinte(propre.abonnement.endpoint)), JSON.stringify(propre));
    return reponseJson({ ok: true, rappels: propre.rappels.length }, 200, cors);
  }

  if (chemin === "/push/desabonner") {
    if (typeof corps.endpoint !== "string") return reponseJson({ ok: false, error: "abonnement-invalide" }, 400, cors);
    await env.PUSH_KV.delete("ab:" + (await empreinte(corps.endpoint)));
    return reponseJson({ ok: true }, 200, cors);
  }

  return reponseJson({ ok: false, error: "not-found" }, 404, cors);
}

/**
 * Tache planifiee. Pour chaque telephone : envoie les rappels dont l'heure
 * est passee, les retire, et oublie le telephone si le service repond que
 * l'abonnement n'existe plus (404 ou 410 : application desinstallee,
 * notifications coupees). Un rappel en retard de plus d'une heure n'est
 * pas envoye : « ton creneau commence dans 1 h » deux heures apres n'aide
 * personne.
 */
async function envoyerRappelsDus(env, maintenant) {
  const bilan = { envoyes: 0, perimes: 0, oublies: 0, echecs: 0 };
  let vapid = null;
  let curseur;
  do {
    const page = await env.PUSH_KV.list({ prefix: "ab:", cursor: curseur });
    for (const { name } of page.keys) try {
      const fiche = await env.PUSH_KV.get(name, "json");
      if (!fiche || !Array.isArray(fiche.rappels)) continue;
      const dus = fiche.rappels.filter((r) => r.quand <= maintenant);
      if (!dus.length) continue;
      const restants = fiche.rappels.filter((r) => r.quand > maintenant);
      let oublier = false;
      for (const r of dus) {
        if (maintenant - r.quand > 3600 * 1000) {
          bilan.perimes++;
          continue;
        }
        vapid = vapid || (await clesVapid(env));
        const statut = await envoyerPush(fiche.abonnement, { titre: r.titre, texte: r.texte, tag: r.tag }, vapid, maintenant);
        if (statut === 404 || statut === 410) {
          oublier = true;
          break;
        }
        if (statut >= 200 && statut < 300) bilan.envoyes++;
      }
      if (oublier) {
        await env.PUSH_KV.delete(name);
        bilan.oublies++;
      } else {
        await env.PUSH_KV.put(name, JSON.stringify({ ...fiche, rappels: restants }));
      }
    } catch (e) {
      bilan.echecs++; // un telephone en erreur n'arrete jamais les rappels des autres (22/12/2026)
    }
    curseur = page.list_complete ? undefined : page.cursor;
  } while (curseur);
  return bilan;
}

/**
 * Annonces a tous les telephones abonnes aux notifications (24 octobre
 * 2026, demande du coach : prevenir les clients des nouveautes).
 *
 * Chaque annonce part UNE fois par telephone, entre `debut` et `fin`, et
 * seulement entre 9 h et 20 h (heure de Paris) : jamais de notification la
 * nuit. Le « deja envoye » est garde a part (cle « annonce:<id>:<telephone> »)
 * parce que la fiche du telephone est reecrite a chaque mise a jour de ses
 * rappels. Pour une nouvelle annonce : ajouter une entree, redeployer.
 */
// Annonce des reprises de Neiram (24 octobre 2026), une seule fois par
// telephone, entre 9 h et 20 h (heure de Paris), jusqu'au 1er novembre.
const ANNONCES = [
  {
    id: "2026-10-24-reprises-neiram",
    debut: Date.parse("2026-10-24T07:00:00Z"),
    fin: Date.parse("2026-11-01T19:00:00Z"),
    titre: "Coach Neiram — du nouveau 💪",
    texte: "Ton menu de la semaine, tous tes sports et tes performances, tes habitudes, le sommeil d'après les études, et un « ? » sur chaque carte. Ouvre l'appli pour découvrir.",
    tag: "nouveautes-2026-10-24"
  }
];
const HEURE_ANNONCE_MIN = 9;
const HEURE_ANNONCE_MAX = 20;

/** Heure (0 a 23) a Paris pour un instant donne. */
function heureParis(maintenant) {
  const h = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", hour12: false }).format(new Date(maintenant));
  return Number.parseInt(h, 10) % 24;
}

async function envoyerAnnonces(env, maintenant, annonces = ANNONCES) {
  const bilan = { envoyees: 0, oublies: 0 };
  const actives = annonces.filter((a) => maintenant >= a.debut && maintenant <= a.fin);
  if (!actives.length) return bilan;
  const h = heureParis(maintenant);
  if (h < HEURE_ANNONCE_MIN || h >= HEURE_ANNONCE_MAX) return bilan;
  let vapid = null;
  let curseur;
  do {
    const page = await env.PUSH_KV.list({ prefix: "ab:", cursor: curseur });
    for (const { name } of page.keys) try {
      const fiche = await env.PUSH_KV.get(name, "json");
      if (!fiche || !fiche.abonnement) continue;
      for (const a of actives) {
        const marque = "annonce:" + a.id + ":" + name;
        if (await env.PUSH_KV.get(marque)) continue;
        vapid = vapid || (await clesVapid(env));
        const statut = await envoyerPush(fiche.abonnement, { titre: a.titre, texte: a.texte, tag: a.tag }, vapid, maintenant);
        if (statut === 404 || statut === 410) {
          await env.PUSH_KV.delete(name);
          bilan.oublies++;
          break;
        }
        if (statut >= 200 && statut < 300) {
          // Garde la marque un peu au-dela de la fin de l'annonce, puis elle s'efface seule.
          await env.PUSH_KV.put(marque, "1", { expirationTtl: 30 * 24 * 3600 });
          bilan.envoyees++;
        }
      }
    } catch (e) {
      // un telephone en erreur n'arrete pas l'annonce pour les autres
    }
    curseur = page.list_complete ? undefined : page.cursor;
  } while (curseur);
  return bilan;
}

/* ------------------------------------------------------------------ */
/* Défis entre amis (24 octobre 2026)                                   */
/* ------------------------------------------------------------------ */
/*
 * Repris de l'app publique Neiram (worker/defis.js), accord du coach du
 * 24/10/2026, et RESERVE AUX CLIENTS DU COACH (Team Neiram) :
 *   - chaque route exige un jeton client valide (identifier), y compris en
 *     mode « transition » : pas d'anonyme dans les defis ;
 *   - un participant = client.id (jamais l'adresse IP ni un identifiant de
 *     telephone) ; un client revoque ne voit plus rien (jeton refuse) et
 *     sort de ses defis (/admin/revoquer efface ses participations).
 *
 * Un client lance un defi de 7 jours (le plus de pas, de seances ou de
 * minutes de sport) et partage un code a 6 caracteres. Ce qui est publie
 * aux autres participants du defi : un pseudo (filtre) et un total, borne
 * ici. Rien d'autre : ni le libelle du client, ni poids, ni sante.
 *
 * Plafonds (fonction depasse) : 5 defis crees par jour et par client,
 * 30 appels par minute et par client ; 20 participants par defi ; 3 defis
 * en cours au plus par client. Les defis sont effaces 60 jours apres leur
 * fin, par la tache planifiee.
 */

const DEFIS_TYPES = {
  pas: { max: 7 * 70000 },
  seances: { max: 21 },
  minutes: { max: 7 * 600 }
};
const DEFIS_DUREE_JOURS = 7;
const DEFIS_PARTICIPANTS_MAX = 20;
const DEFIS_PAR_JOUR = 5;
const DEFIS_ACTIFS_MAX = 3;
const DEFIS_APPELS_PAR_MINUTE = 30;
const DEFIS_CONSERVATION_JOURS = 60;
const DEFIS_PROGRES_MAX = 20;
const TAILLE_MAX_DEFIS = 4 * 1024;
// Sans 0/O, 1/I/L : un code se dicte et se recopie sans erreur.
const ALPHABET_DEFI = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LONGUEUR_CODE_DEFI = 6;

const PSEUDO_MIN = 3;
const PSEUDO_MAX = 20;

/**
 * Mots refuses dans un pseudo (insultes, haine, sexe, drogue, usurpation),
 * repris de l'app publique (worker/communaute.js) : liste courte et
 * volontairement large.
 */
const MOTS_INTERDITS = [
  "connard", "connasse", "salope", "salaud", "pute", "putain", "encule", "enculé", "batard", "bâtard", "pd", "pédé", "pede",
  "negre", "nègre", "bougnoul", "youpin", "nazi", "hitler", "fdp", "ntm", "nique", "niquer", "bite", "chatte", "couille",
  "porn", "porno", "sexe", "xxx", "fuck", "shit", "bitch", "dick", "cock", "pussy", "nigger", "nigga", "faggot", "whore",
  "cocaine", "coke", "heroine", "weed", "admin", "neiram", "coachneiram", "moderateur", "modérateur"
];

const normaliserPseudo = (t) =>
  String(t || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s");

function contientMotInterdit(texte) {
  const n = normaliserPseudo(texte);
  return MOTS_INTERDITS.some((m) => {
    const mn = normaliserPseudo(m);
    // Mots tres courts (pd, fdp...) : seulement s'ils sont le pseudo entier
    // ou un mot isole, pour ne pas refuser « Lepdg » ou « Sandpiper ».
    if (mn.length <= 3) return n === mn || new RegExp(`(^|[^a-z0-9])${m}([^a-z0-9]|$)`, "i").test(String(texte || ""));
    return n.includes(mn);
  });
}

/** Pseudo propre, ou { erreur } : longueur, caracteres, mots interdits. */
function validerPseudo(brut) {
  const pseudo = String(brut || "").trim().replace(/\s+/g, " ");
  if (pseudo.length < PSEUDO_MIN || pseudo.length > PSEUDO_MAX) return { erreur: "pseudo-longueur" };
  if (!/^[\p{L}\p{N} _.\-]+$/u.test(pseudo)) return { erreur: "pseudo-caracteres" };
  if (contientMotInterdit(pseudo)) return { erreur: "pseudo-refuse" };
  return { pseudo, norme: normaliserPseudo(pseudo) };
}

/** Pseudo par defaut : le prenom du libelle (« Sabine P. » → « Sabine »). */
function prenomDuLibelle(libelle) {
  return String(libelle || "").trim().split(/\s+/)[0] || "";
}

function genererCodeDefi(aleatoire = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  let c = "";
  for (let i = 0; i < LONGUEUR_CODE_DEFI; i++) c += ALPHABET_DEFI[aleatoire() % ALPHABET_DEFI.length];
  return c;
}

const codeDefiPropre = (v) =>
  String(v || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, LONGUEUR_CODE_DEFI);

const plusJours = (iso, n) => jourUtc(Date.parse(iso + "T12:00:00Z") + n * 86400000);

/** Total borne et arrondi, ou null s'il est impossible pour ce type. */
function valeurDefiBornee(type, brut) {
  const regle = DEFIS_TYPES[type];
  const v = Number(brut);
  if (!regle || brut === null || brut === undefined || brut === "" || !Number.isFinite(v) || v < 0 || v > regle.max) return null;
  return Math.round(v);
}

/**
 * Etat d'un defi vu par un client : seuls pseudo, total, rang et « moi »
 * sortent. Les participants d'un client revoque sont ecartes (ceinture et
 * bretelles : /admin/revoquer les efface deja).
 */
async function etatDefi(db, code, clientId, maintenant) {
  const d = await db.prepare("SELECT code, type, debut, fin FROM defis WHERE code = ?1").bind(code).first();
  if (!d) return null;
  const { results } = await db
    .prepare(
      "SELECT p.client_id AS client_id, p.pseudo AS pseudo, p.valeur AS valeur FROM defis_participants p JOIN clients c ON c.id = p.client_id WHERE p.code = ?1 AND c.revoque_le IS NULL ORDER BY p.valeur DESC, p.pseudo ASC"
    )
    .bind(code)
    .all();
  const participants = (results || []).map((p, i) => ({ rang: i + 1, pseudo: p.pseudo, valeur: Number(p.valeur), moi: p.client_id === clientId }));
  return { code: d.code, type: d.type, debut: d.debut, fin: d.fin, termine: jourUtc(maintenant) > d.fin, participants };
}

/** Defis encore en cours (pas finis) auxquels le client participe. */
async function defisActifs(db, clientId, maintenant) {
  const r = await db
    .prepare("SELECT COUNT(*) AS n FROM defis_participants p JOIN defis d ON d.code = p.code WHERE p.client_id = ?1 AND d.fin >= ?2")
    .bind(clientId, jourUtc(maintenant))
    .first();
  return Number((r && r.n) || 0);
}

async function routeDefis(chemin, request, env, cors) {
  const route = "/defis";
  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  // Mode transition : identifier accepte une requete sans jeton. Pas ici.
  if (!client) return refus(route, 401, "acces-requis", cors);
  if (!db) return refus(route, 503, "acces-non-configure", cors);
  if (client.feuVert) return refusFeuVert(route, cors, client);
  if (client.declic) return refus(route, 403, "reserve-coaching-individuel", cors, client);

  const maintenant = Date.now();
  const lent = await depasse(
    db,
    [{ cle: `defis:min:${client.id}:${minute(maintenant)}`, limite: DEFIS_APPELS_PAR_MINUTE, dureeMs: 120000, raison: "trop-de-requetes" }],
    maintenant
  );
  if (lent) return refus(route, 429, lent, cors, client);

  const lu = await lireJson(route, request, cors, TAILLE_MAX_DEFIS);
  if (lu.reponse) return lu.reponse;
  const corps = lu.corps;
  const pseudoDemande = (brut) => validerPseudo(brut === undefined || brut === null || brut === "" ? prenomDuLibelle(client.libelle) : brut);

  if (chemin === "/defis/creer") {
    const type = String(corps.type || "");
    if (!DEFIS_TYPES[type]) return refus(route, 400, "type-inconnu", cors, client);
    const v = pseudoDemande(corps.pseudo);
    if (v.erreur) return refus(route, 400, v.erreur, cors, client);
    if ((await defisActifs(db, client.id, maintenant)) >= DEFIS_ACTIFS_MAX) return refus(route, 400, "trop-de-defis-actifs", cors, client);
    const trop = await depasse(
      db,
      [{ cle: `defis:creer:${client.id}:${jourUtc(maintenant)}`, limite: DEFIS_PAR_JOUR, dureeMs: 2 * 86400000, raison: "trop-de-defis" }],
      maintenant
    );
    if (trop) return refus(route, 429, trop, cors, client);
    const debut = jourUtc(maintenant);
    const fin = plusJours(debut, DEFIS_DUREE_JOURS - 1);
    let code = genererCodeDefi();
    for (let i = 0; i < 5 && (await db.prepare("SELECT 1 AS x FROM defis WHERE code = ?1").bind(code).first()); i++) code = genererCodeDefi();
    await db.batch([
      db.prepare("INSERT INTO defis (code, type, debut, fin, createur, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6)").bind(code, type, debut, fin, client.id, maintenant),
      db.prepare("INSERT INTO defis_participants (code, client_id, pseudo, valeur, maj_le) VALUES (?1, ?2, ?3, 0, ?4)").bind(code, client.id, v.pseudo, maintenant)
    ]);
    journal(route, 200, null, client);
    return reponseJson({ ok: true, defi: await etatDefi(db, code, client.id, maintenant) }, 200, cors);
  }

  if (chemin === "/defis/rejoindre") {
    const code = codeDefiPropre(corps.code);
    if (code.length !== LONGUEUR_CODE_DEFI) return refus(route, 404, "defi-inconnu", cors, client);
    const v = pseudoDemande(corps.pseudo);
    if (v.erreur) return refus(route, 400, v.erreur, cors, client);
    const d = await etatDefi(db, code, client.id, maintenant);
    if (!d) return refus(route, 404, "defi-inconnu", cors, client);
    if (d.termine) return refus(route, 400, "defi-termine", cors, client);
    if (!d.participants.some((p) => p.moi)) {
      if (d.participants.length >= DEFIS_PARTICIPANTS_MAX) return refus(route, 400, "defi-complet", cors, client);
      if ((await defisActifs(db, client.id, maintenant)) >= DEFIS_ACTIFS_MAX) return refus(route, 400, "trop-de-defis-actifs", cors, client);
    }
    if (d.participants.some((p) => !p.moi && normaliserPseudo(p.pseudo) === v.norme)) return refus(route, 409, "pseudo-pris", cors, client);
    await db
      .prepare(
        "INSERT INTO defis_participants (code, client_id, pseudo, valeur, maj_le) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT(code, client_id) DO UPDATE SET pseudo = ?3, maj_le = ?4"
      )
      .bind(code, client.id, v.pseudo, maintenant)
      .run();
    journal(route, 200, null, client);
    return reponseJson({ ok: true, defi: await etatDefi(db, code, client.id, maintenant) }, 200, cors);
  }

  if (chemin === "/defis/progres") {
    // Plusieurs defis d'un coup : [{ code, valeur }] ; sans valeur, on lit
    // seulement l'etat (premier passage : le telephone ne connait pas
    // encore les dates du defi).
    const liste = Array.isArray(corps.defis) ? corps.defis.slice(0, DEFIS_PROGRES_MAX) : [];
    const sortie = [];
    const vus = new Set();
    for (const x of liste) {
      const code = codeDefiPropre(x && x.code);
      if (code.length !== LONGUEUR_CODE_DEFI || vus.has(code)) continue;
      vus.add(code);
      const d = await db.prepare("SELECT type, fin FROM defis WHERE code = ?1").bind(code).first();
      if (!d) continue;
      const valeur = valeurDefiBornee(d.type, x.valeur);
      // Un defi termine ne bouge plus (un jour de grace pour les pas de la veille).
      if (valeur !== null && jourUtc(maintenant) <= plusJours(d.fin, 1)) {
        await db
          .prepare("UPDATE defis_participants SET valeur = ?3, maj_le = ?4 WHERE code = ?1 AND client_id = ?2")
          .bind(code, client.id, valeur, maintenant)
          .run();
      }
      const etat = await etatDefi(db, code, client.id, maintenant);
      if (etat && etat.participants.some((p) => p.moi)) sortie.push(etat);
    }
    return reponseJson({ ok: true, defis: sortie }, 200, cors);
  }

  if (chemin === "/defis/quitter") {
    // Quitter efface la participation (pseudo et total) ; un defi sans
    // plus personne est efface aussi.
    const code = codeDefiPropre(corps.code);
    await db.batch([
      db.prepare("DELETE FROM defis_participants WHERE code = ?1 AND client_id = ?2").bind(code, client.id),
      db.prepare("DELETE FROM defis WHERE code = ?1 AND NOT EXISTS (SELECT 1 FROM defis_participants WHERE code = ?1)").bind(code)
    ]);
    journal(route, 200, null, client);
    return reponseJson({ ok: true }, 200, cors);
  }

  return reponseJson({ ok: false, error: "not-found" }, 404, cors);
}

/** Tache planifiee : efface les defis finis depuis plus de 60 jours. */
async function nettoyerDefis(env, maintenant) {
  const db = await base(env);
  if (!db) return;
  const limite = plusJours(jourUtc(maintenant), -DEFIS_CONSERVATION_JOURS);
  await db.batch([
    db.prepare("DELETE FROM defis_participants WHERE code IN (SELECT code FROM defis WHERE fin < ?1)").bind(limite),
    db.prepare("DELETE FROM defis WHERE fin < ?1").bind(limite)
  ]);
}

/* ------------------------------------------------------------------ */
/* Communauté Team Neiram (24 octobre 2026)                             */
/* ------------------------------------------------------------------ */
/*
 * Reprise de l'app publique Neiram (worker/communaute.js et
 * worker/transformations.js), accord du coach du 24/10/2026, RESERVEE AUX
 * CLIENTS DU COACH :
 *   - chaque route exige un jeton client valide (identifier), y compris en
 *     mode « transition » ; identite = client.id ;
 *   - un client revoque ne voit plus rien (jeton refuse), disparait de tous
 *     les classements (jointure sur clients) et /admin/revoquer efface ses
 *     donnees (requetesEffacementCommunaute).
 *
 * TROIS ACCORDS DISTINCTS, donnes dans l'app et retirables a tout moment :
 *   - profil : pseudo (filtre par validerPseudo) et classements de
 *     regularite (seances du mois, regularite sur 30 jours) ;
 *   - disciplines (accord_disc) : performances par discipline, sexe et
 *     categorie de poids (jamais le poids exact), athlete du mois ;
 *   - transformation (accord_transfo) : gras perdu (% du poids de depart)
 *     et muscle pris (kg), mur des transformations.
 * Retirer un accord efface cote serveur les donnees correspondantes ;
 * /communaute/supprimer efface tout.
 *
 * RIEN DE SANTE : ni poids, ni mesure, ni masse grasse. Les exclusions du
 * classement de perte (moins de 18 ans, grossesse, allaitement, antecedent
 * de trouble alimentaire, IMC sous 18,5, masse grasse tres basse) se
 * calculent sur le telephone : le serveur recoit « perte_eligible » (1 ou
 * 0), jamais la raison, et ecarte la perte de gras sans ce 1.
 *
 * MODERATION : pseudos et messages filtres (mots interdits, liens, e-mails,
 * numeros), signalement par les autres clients, masquage automatique a 2
 * signalements de clients differents (le groupe est petit), masquage par le
 * coach (/admin/communaute, ADMIN_SECRET) ou a la main dans D1 (requetes
 * dans worker/README.md).
 *
 * Plafonds (depasse) : 30 appels par minute et par client, 100 ecritures
 * (profil, chiffres, accords) par jour, 10 signalements et 100 « Bravo » par
 * jour, une transformation publiee par semaine.
 */

/**
 * Categories de classement : borne haute (et basse pour les temps), accord
 * requis, filtres permis. Memes bornes que l'app publique.
 */
const COMMUNAUTE_CATEGORIES = {
  seances_mois: { max: 62, mensuel: true, accord: "profil" },
  regularite_30: { max: 30, frais: true, accord: "profil" },
  // Force athletique : total des trois maxis et points IPF GL.
  pl_total: { max: 1300, accord: "disc", filtres: ["sexe", "cat_pl"] },
  pl_gl: { max: 140, accord: "disc", filtres: ["sexe"] },
  // Halterophilie : total olympique et points Sinclair.
  halt_total: { max: 500, accord: "disc", filtres: ["sexe", "cat_halt"] },
  halt_sinclair: { max: 560, accord: "disc", filtres: ["sexe"] },
  // Course et natation : secondes, le plus petit gagne ; le minimum refuse
  // un temps plus rapide que le record du monde.
  course_5k: { min: 750, max: 7200, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  course_10k: { min: 1560, max: 14400, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  course_semi: { min: 3360, max: 21600, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  course_marathon: { min: 7140, max: 43200, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_50nl_25: { min: 19, max: 300, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_100nl_25: { min: 44, max: 600, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_400nl_25: { min: 210, max: 1800, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_50nl_50: { min: 20, max: 300, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_100nl_50: { min: 46, max: 600, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  nat_400nl_50: { min: 218, max: 1800, ordre: "asc", accord: "disc", filtres: ["sexe"] },
  // Transformation : plafonds du telephone (1 % du poids par semaine,
  // 0,25 kg de muscle par semaine, lib/transformation.js).
  gras_90: { max: 13, accord: "transfo", perte: true, filtres: ["sexe"] },
  muscle_90: { max: 3.3, accord: "transfo", filtres: ["sexe"] },
  gras_an: { max: 52, accord: "transfo", perte: true, filtres: ["sexe"] },
  muscle_an: { max: 13, accord: "transfo", filtres: ["sexe"] }
};

/** Valeurs permises des filtres (categories IPF et IWF du 01/08/2026). */
const COMMUNAUTE_FILTRES = {
  sexe: ["h", "f"],
  cat_pl: ["43", "47", "52", "57", "63", "69", "76", "84", "84+", "53", "59", "66", "74", "83", "93", "105", "120", "120+"],
  cat_halt: ["45", "49", "53", "57", "61", "69", "77", "77+", "86", "86+", "55", "60", "65", "70", "75", "85", "95", "95+", "110", "110+"]
};
/** Accord qui permet de publier chaque filtre. */
const ACCORD_FILTRE = { sexe: ["disc", "transfo"], cat_pl: ["disc"], cat_halt: ["disc"] };

/**
 * Athlete du mois : un score comparable entre hommes et femmes et entre
 * categories, calcule sur le telephone (lib/stats-disciplines.js) pour une
 * performance notee dans le mois. Chaque publication garde le meilleur
 * score du mois ; l'annee retient le meilleur score mensuel.
 */
const COMMUNAUTE_SCORES_MOIS = {
  force: { cle: "score_force", max: 140 },
  halterophilie: { cle: "score_halt", max: 560 },
  course: { cle: "score_course", max: 100 },
  natation: { cle: "score_natation", max: 1100 }
};

const COMMUNAUTE_PERIODES = { "90": { gras: 13, muscle: 3.3, jours: 90 }, an: { gras: 52, muscle: 13, jours: 366 } };
const SIGNALEMENTS_POUR_MASQUER = 2;
const COMMUNAUTE_TAILLE_CLASSEMENT = 50;
const COMMUNAUTE_TAILLE_PODIUM = 3;
const COMMUNAUTE_FRAIS_MS = 3 * 86400000;
const COMMUNAUTE_APPELS_PAR_MINUTE = 30;
const COMMUNAUTE_ECRITURES_PAR_JOUR = 100;
const COMMUNAUTE_SIGNALEMENTS_PAR_JOUR = 10;
const COMMUNAUTE_BRAVOS_PAR_JOUR = 100;
const DELAI_TRANSFORMATION_MS = 7 * 86400000;
const TEXTE_TRANSFORMATION_MAX = 280;
const MUR_TAILLE = 50;
const TAILLE_MAX_COMMUNAUTE = 8 * 1024;
// Menage (tache planifiee) : scores de plus de deux ans civils,
// signalements traites et transformations masquees de plus de 180 jours.
const COMMUNAUTE_CONSERVATION_MS = 180 * 86400000;

/** Liens, e-mails, numeros de telephone : refuses dans les messages. */
function contientCoordonnees(texte) {
  const t = String(texte || "");
  if (/(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|fr|net|org|io|be|ch|ca|ly|gg|me)\b)/i.test(t)) return true;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) return true;
  if (/(\+?\d[\s.-]?){9,}/.test(t)) return true;
  return false;
}

const moisUtc = (maintenant) => new Date(maintenant).toISOString().slice(0, 7);
const moisAvant = (mois) => {
  const [a, m] = mois.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};

/**
 * Chiffres envoyes par l'app : seuls les champs connus, bornes, ET permis
 * par les accords enregistres ici (jamais ceux que l'app pretend avoir).
 * `accords` : { disc, transfo } (booleens). La perte de gras exige
 * perte_eligible === 1 (calcule sur le telephone) ; ce drapeau n'est pas
 * garde.
 */
function nettoyerStatsCommunaute(brut, maintenant, accords = {}) {
  const s = brut && typeof brut === "object" && !Array.isArray(brut) ? brut : {};
  const permis = { profil: true, disc: !!accords.disc, transfo: !!accords.transfo };
  const sortie = {};
  for (const [cle, regle] of Object.entries(COMMUNAUTE_CATEGORIES)) {
    if (!permis[regle.accord]) continue;
    if (regle.perte && Number(s.perte_eligible) !== 1) continue;
    const v = Number(s[cle]);
    if (s[cle] !== null && s[cle] !== "" && Number.isFinite(v) && v > 0 && v >= (regle.min || 0) && v <= regle.max) sortie[cle] = Math.round(v * 10) / 10;
  }
  for (const [cle, valeurs] of Object.entries(COMMUNAUTE_FILTRES)) {
    if (ACCORD_FILTRE[cle].some((a) => permis[a]) && valeurs.includes(s[cle])) sortie[cle] = s[cle];
  }
  if (permis.disc) {
    for (const { cle, max } of Object.values(COMMUNAUTE_SCORES_MOIS)) {
      const v = Number(s[cle]);
      if (Number.isFinite(v) && v > 0 && v <= max) sortie[cle] = Math.round(v * 10) / 10;
    }
  }
  // Le mois des chiffres : le mois en cours, ou le precedent (fuseau du
  // telephone en debut de mois). Rien dans le futur ni dans le passe lointain.
  const courant = moisUtc(maintenant);
  sortie.mois = s.mois === courant || s.mois === moisAvant(courant) ? s.mois : courant;
  return sortie;
}

/** Publication du mur verifiee, ou { erreur }. */
function validerTransformationCommunaute(corps) {
  const periode = String((corps && corps.periode) || "");
  const regle = COMMUNAUTE_PERIODES[periode];
  if (!regle) return { erreur: "periode-inconnue" };
  const jours = Math.round(Number(corps.jours));
  if (!(jours >= 21 && jours <= regle.jours)) return { erreur: "periode-inconnue" };
  const lire = (v, max) => {
    const n = Number(v);
    return v !== null && v !== "" && Number.isFinite(n) && n > 0 && n <= max ? Math.round(n * 10) / 10 : null;
  };
  // Perte de gras : seulement si le telephone l'a jugee eligible.
  const gras = Number(corps.perte_eligible) === 1 ? lire(corps.gras, regle.gras) : null;
  const muscle = lire(corps.muscle, regle.muscle);
  if (gras == null && muscle == null) return { erreur: "transformation-vide" };
  const texte = String(corps.texte == null ? "" : corps.texte)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TEXTE_TRANSFORMATION_MAX);
  if (texte.length < 3) return { erreur: "message-vide" };
  if (contientMotInterdit(texte) || contientCoordonnees(texte)) return { erreur: "message-refuse" };
  return { periode, jours, gras, muscle, texte };
}

/**
 * Tout ce que la communaute garde d'un client, a effacer (suppression du
 * profil, revocation). Une liste d'instructions pour db.batch.
 */
function requetesEffacementCommunaute(db, clientId) {
  return [
    db.prepare("UPDATE clients SET communaute_masque = 1 WHERE id = ?1 AND EXISTS (SELECT 1 FROM communaute_profils WHERE client_id = ?1 AND masque = 1)").bind(clientId),
    db.prepare("DELETE FROM communaute_bravos WHERE client_id = ?1 OR transformation IN (SELECT id FROM communaute_transformations WHERE client_id = ?1)").bind(clientId),
    db.prepare("DELETE FROM communaute_signalements WHERE auteur = ?1 OR (cible_type = 'profil' AND cible = ?1) OR (cible_type = 'transformation' AND cible IN (SELECT CAST(id AS TEXT) FROM communaute_transformations WHERE client_id = ?1))").bind(clientId),
    db.prepare("DELETE FROM communaute_transformations WHERE client_id = ?1").bind(clientId),
    db.prepare("DELETE FROM communaute_scores_mois WHERE client_id = ?1").bind(clientId),
    db.prepare("DELETE FROM communaute_profils WHERE client_id = ?1").bind(clientId)
  ];
}

/** Garde le meilleur score du mois par discipline (accord « disciplines »). */
async function retenirScoresCommunaute(db, clientId, stats, maintenant) {
  const requetes = [];
  for (const [discipline, { cle }] of Object.entries(COMMUNAUTE_SCORES_MOIS)) {
    if (!(stats[cle] > 0)) continue;
    requetes.push(
      db
        .prepare(
          "INSERT INTO communaute_scores_mois (mois, discipline, client_id, score, maj_le) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(mois, discipline, client_id) DO UPDATE SET score = MAX(score, excluded.score), maj_le = excluded.maj_le"
        )
        .bind(stats.mois, discipline, clientId, stats[cle], maintenant)
    );
  }
  if (requetes.length) await db.batch(requetes);
}

// Profils d'un client non revoque (alias p). PROFILS_VISIBLES pour un FROM ;
// joindreProfils(colonne) pour rattacher une table a son profil visible.
const PROFILS_VISIBLES = "communaute_profils p JOIN clients c ON c.id = p.client_id AND c.revoque_le IS NULL";
const joindreProfils = (colonne, { masques = false } = {}) =>
  `JOIN communaute_profils p ON p.client_id = ${colonne}${masques ? "" : " AND p.masque = 0"} JOIN clients c ON c.id = p.client_id AND c.revoque_le IS NULL`;

async function profilCommunaute(db, clientId) {
  const p = await db
    .prepare("SELECT pseudo, stats, accord_disc, accord_transfo, masque FROM communaute_profils WHERE client_id = ?1")
    .bind(clientId)
    .first();
  if (!p) return null;
  return { pseudo: p.pseudo, masque: Number(p.masque) === 1, disciplines: Number(p.accord_disc) === 1, transformation: Number(p.accord_transfo) === 1, stats: p.stats };
}
const profilPublic = (p) => (p ? { pseudo: p.pseudo, masque: p.masque, disciplines: p.disciplines, transformation: p.transformation } : null);

/** Classement d'une categorie : { lignes: [{ rang, pseudo, valeur, moi }], moi, total }. */
async function classementCommunaute(db, categorie, { clientId, maintenant, filtres = {} }) {
  const regle = COMMUNAUTE_CATEGORIES[categorie];
  // La categorie entre dans le SQL : seules les cles connues passent.
  if (!regle || !Object.prototype.hasOwnProperty.call(COMMUNAUTE_CATEGORIES, categorie)) throw new Error("categorie-inconnue");
  const valeurs = [];
  const param = (v) => {
    valeurs.push(v);
    return `?${valeurs.length}`;
  };
  const conditions = ["p.masque = 0", `json_extract(p.stats, '$.${categorie}') > 0`];
  for (const cle of regle.filtres || []) {
    const v = filtres[cle];
    if (v != null && COMMUNAUTE_FILTRES[cle].includes(v)) conditions.push(`json_extract(p.stats, '$.${cle}') = ${param(v)}`);
  }
  if (regle.mensuel) conditions.push(`json_extract(p.stats, '$.mois') = ${param(moisUtc(maintenant))}`);
  if (regle.frais) conditions.push(`p.maj_le >= ${param(maintenant - COMMUNAUTE_FRAIS_MS)}`);
  const { results } = await db
    .prepare(
      `SELECT p.client_id AS client_id, p.pseudo AS pseudo, json_extract(p.stats, '$.${categorie}') AS valeur FROM ${PROFILS_VISIBLES} WHERE ${conditions.join(" AND ")} ORDER BY valeur ${regle.ordre === "asc" ? "ASC" : "DESC"}, p.pseudo ASC`
    )
    .bind(...valeurs)
    .all();
  const toutes = (results || []).map((r, i) => ({ rang: i + 1, pseudo: r.pseudo, valeur: Number(r.valeur), moi: r.client_id === clientId }));
  const moi = toutes.find((l) => l.moi) || null;
  return { lignes: toutes.slice(0, COMMUNAUTE_TAILLE_CLASSEMENT), moi: moi ? { rang: moi.rang, valeur: moi.valeur } : null, total: toutes.length };
}

/** Podiums par discipline d'un mois (« AAAA-MM ») ou d'une annee (« AAAA »). */
async function podiumsCommunaute(db, periode, clientId) {
  const annee = periode.length === 4;
  const { results } = await db
    .prepare(
      `SELECT s.discipline AS discipline, MAX(s.score) AS score, s.client_id AS client_id, p.pseudo AS pseudo
       FROM communaute_scores_mois s ${joindreProfils("s.client_id")}
       WHERE ${annee ? "substr(s.mois, 1, 4)" : "s.mois"} = ?1
       GROUP BY s.discipline, s.client_id ORDER BY s.discipline, score DESC, p.pseudo ASC`
    )
    .bind(periode)
    .all();
  const par = {};
  for (const r of results || []) {
    const l = (par[r.discipline] = par[r.discipline] || []);
    if (l.length < COMMUNAUTE_TAILLE_PODIUM) l.push({ rang: l.length + 1, pseudo: r.pseudo, score: Number(r.score), moi: r.client_id === clientId });
  }
  return Object.keys(COMMUNAUTE_SCORES_MOIS).map((d) => ({ discipline: d, lignes: par[d] || [] }));
}

/**
 * Titres du client sur les periodes TERMINEES (rang 1 a 3) : mois
 * (« Podiums du mois », « Athlète du mois ») ou annees (« Athlète de
 * l'année »).
 */
async function titresCommunaute(db, clientId, { annee, avant }) {
  const colonne = annee ? "substr(s.mois, 1, 4)" : "s.mois";
  const { results } = await db
    .prepare(
      `SELECT periode, discipline, rang FROM (
         SELECT periode, discipline, client_id, ROW_NUMBER() OVER (PARTITION BY periode, discipline ORDER BY score DESC, pseudo ASC) AS rang
         FROM (SELECT ${colonne} AS periode, s.discipline AS discipline, s.client_id AS client_id, MAX(s.score) AS score, p.pseudo AS pseudo
               FROM communaute_scores_mois s ${joindreProfils("s.client_id")}
               WHERE ${colonne} < ?2 GROUP BY periode, s.discipline, s.client_id)
       ) WHERE client_id = ?1 AND rang <= ${COMMUNAUTE_TAILLE_PODIUM} ORDER BY periode, discipline`
    )
    .bind(clientId, avant)
    .all();
  return (results || []).map((r) => (annee ? { annee: r.periode, discipline: r.discipline, rang: Number(r.rang) } : { mois: r.periode, discipline: r.discipline, rang: Number(r.rang) }));
}

/** Masque la cible a partir de SIGNALEMENTS_POUR_MASQUER clients differents. */
async function masquerSiSignale(db, type, cible) {
  const n = await db
    .prepare(
      "SELECT COUNT(DISTINCT s.auteur) AS n FROM communaute_signalements s JOIN clients c ON c.id = s.auteur AND c.revoque_le IS NULL WHERE s.cible_type = ?1 AND s.cible = ?2 AND s.traite = 0"
    )
    .bind(type, cible)
    .first();
  if (Number((n && n.n) || 0) < SIGNALEMENTS_POUR_MASQUER) return false;
  if (type === "profil") await db.prepare("UPDATE communaute_profils SET masque = 1 WHERE client_id = ?1").bind(cible).run();
  else await db.prepare("UPDATE communaute_transformations SET masque = 1 WHERE id = ?1").bind(Number(cible)).run();
  return true;
}

async function routeCommunaute(chemin, request, env, cors) {
  const route = "/communaute";
  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  // Mode transition : identifier accepte une requete sans jeton. Pas ici.
  if (!client) return refus(route, 401, "acces-requis", cors);
  if (!db) return refus(route, 503, "acces-non-configure", cors);
  if (client.feuVert) return refusFeuVert(route, cors, client);
  if (client.declic) return refus(route, 403, "reserve-coaching-individuel", cors, client);

  const maintenant = Date.now();
  const lent = await depasse(
    db,
    [{ cle: `communaute:min:${client.id}:${minute(maintenant)}`, limite: COMMUNAUTE_APPELS_PAR_MINUTE, dureeMs: 120000, raison: "trop-de-requetes" }],
    maintenant
  );
  if (lent) return refus(route, 429, lent, cors, client);

  const lu = await lireJson(route, request, cors, TAILLE_MAX_COMMUNAUTE);
  if (lu.reponse) return lu.reponse;
  const corps = lu.corps;
  const ok = (donnees) => reponseJson({ ok: true, ...donnees }, 200, cors);
  const plafond = async (type, limite) =>
    depasse(db, [{ cle: `communaute:${type}:${client.id}:${jourUtc(maintenant)}`, limite, dureeMs: 2 * 86400000, raison: "trop-de-requetes" }], maintenant);

  const profil = await profilCommunaute(db, client.id);

  if (chemin === "/communaute/etat") return ok({ profil: profilPublic(profil) });

  if (chemin === "/communaute/supprimer") {
    // Suppression totale : profil, chiffres, scores, transformations,
    // bravos, signalements faits ou recus.
    await db.batch(requetesEffacementCommunaute(db, client.id));
    journal(route, 200, null, client);
    return ok({ profil: null });
  }

  if (chemin === "/communaute/profil") {
    // Accord « profil » : creation, ou changement de pseudo.
    if (corps.accord !== true) return refus(route, 400, "accord-requis", cors, client);
    const v = validerPseudo(corps.pseudo);
    if (v.erreur) return refus(route, 400, v.erreur, cors, client);
    if (await plafond("ecritures", COMMUNAUTE_ECRITURES_PAR_JOUR)) return refus(route, 429, "trop-de-requetes", cors, client);
    const pris = await db.prepare("SELECT client_id FROM communaute_profils WHERE pseudo_norme = ?1").bind(v.norme).first();
    if (pris && pris.client_id !== client.id) return refus(route, 409, "pseudo-pris", cors, client);
    const accords = { disc: profil && profil.disciplines, transfo: profil && profil.transformation };
    const stats = nettoyerStatsCommunaute(corps.stats, maintenant, accords);
    await db
      .prepare(
        "INSERT INTO communaute_profils (client_id, pseudo, pseudo_norme, stats, maj_le, cree_le, masque) VALUES (?1, ?2, ?3, ?4, ?5, ?5, COALESCE((SELECT communaute_masque FROM clients WHERE id = ?1), 0)) ON CONFLICT(client_id) DO UPDATE SET pseudo = ?2, pseudo_norme = ?3, stats = ?4, maj_le = ?5"
      )
      .bind(client.id, v.pseudo, v.norme, JSON.stringify(stats), maintenant)
      .run();
    if (accords.disc) await retenirScoresCommunaute(db, client.id, stats, maintenant);
    journal(route, 200, null, client);
    return ok({ profil: profilPublic(await profilCommunaute(db, client.id)) });
  }

  // Toutes les autres routes demandent un profil (accord « profil »).
  if (!profil) return refus(route, 403, "profil-requis", cors, client);

  if (chemin === "/communaute/stats") {
    if (await plafond("ecritures", COMMUNAUTE_ECRITURES_PAR_JOUR)) return refus(route, 429, "trop-de-requetes", cors, client);
    const stats = nettoyerStatsCommunaute(corps.stats, maintenant, { disc: profil.disciplines, transfo: profil.transformation });
    await db.prepare("UPDATE communaute_profils SET stats = ?2, maj_le = ?3 WHERE client_id = ?1").bind(client.id, JSON.stringify(stats), maintenant).run();
    if (profil.disciplines) await retenirScoresCommunaute(db, client.id, stats, maintenant);
    return ok({ profil: profilPublic(profil) });
  }

  if (chemin === "/communaute/accord") {
    // Accords « disciplines » et « transformation » : donner ou retirer.
    // Retirer efface les donnees correspondantes.
    const type = String(corps.type || "");
    if (type !== "disciplines" && type !== "transformation") return refus(route, 400, "accord-inconnu", cors, client);
    if (await plafond("ecritures", COMMUNAUTE_ECRITURES_PAR_JOUR)) return refus(route, 429, "trop-de-requetes", cors, client);
    const oui = corps.oui === true;
    const accords = { disc: type === "disciplines" ? oui : profil.disciplines, transfo: type === "transformation" ? oui : profil.transformation };
    let anciennes = {};
    try {
      anciennes = JSON.parse(profil.stats || "{}");
    } catch (e) {
      anciennes = {};
    }
    // Les chiffres gardes repassent par le filtre des nouveaux accords.
    const stats = nettoyerStatsCommunaute({ ...anciennes, perte_eligible: 1 }, maintenant, accords);
    const requetes = [
      db
        .prepare("UPDATE communaute_profils SET accord_disc = ?2, accord_transfo = ?3, stats = ?4, maj_le = ?5 WHERE client_id = ?1")
        .bind(client.id, accords.disc ? 1 : 0, accords.transfo ? 1 : 0, JSON.stringify(stats), maintenant)
    ];
    if (!accords.disc) requetes.push(db.prepare("DELETE FROM communaute_scores_mois WHERE client_id = ?1").bind(client.id));
    if (!accords.transfo) {
      requetes.push(db.prepare("DELETE FROM communaute_bravos WHERE transformation IN (SELECT id FROM communaute_transformations WHERE client_id = ?1)").bind(client.id));
      requetes.push(db.prepare("DELETE FROM communaute_transformations WHERE client_id = ?1").bind(client.id));
    }
    await db.batch(requetes);
    journal(route, 200, null, client);
    return ok({ profil: profilPublic(await profilCommunaute(db, client.id)) });
  }

  if (chemin === "/communaute/classement") {
    const categorie = String(corps.categorie || "");
    const regle = Object.prototype.hasOwnProperty.call(COMMUNAUTE_CATEGORIES, categorie) ? COMMUNAUTE_CATEGORIES[categorie] : null;
    if (!regle) return refus(route, 400, "categorie-inconnue", cors, client);
    // Reciprocite : on voit un classement par discipline ou de
    // transformation seulement en y participant soi-meme.
    if (regle.accord === "disc" && !profil.disciplines) return refus(route, 403, "accord-disciplines-requis", cors, client);
    if (regle.accord === "transfo" && !profil.transformation) return refus(route, 403, "accord-transformation-requis", cors, client);
    const filtres = corps.filtres && typeof corps.filtres === "object" ? corps.filtres : {};
    return ok(await classementCommunaute(db, categorie, { clientId: client.id, maintenant, filtres }));
  }

  if (chemin === "/communaute/athletes-du-mois") {
    if (!profil.disciplines) return refus(route, 403, "accord-disciplines-requis", cors, client);
    const mois = moisUtc(maintenant);
    const annee = mois.slice(0, 4);
    return ok({
      mois,
      moisPrecedent: moisAvant(mois),
      enCours: await podiumsCommunaute(db, mois, client.id),
      precedent: await podiumsCommunaute(db, moisAvant(mois), client.id),
      titres: await titresCommunaute(db, client.id, { annee: false, avant: mois }),
      annee,
      anneeEnCours: await podiumsCommunaute(db, annee, client.id),
      anneePrecedente: await podiumsCommunaute(db, String(Number(annee) - 1), client.id),
      titresAnnee: await titresCommunaute(db, client.id, { annee: true, avant: annee })
    });
  }

  if (chemin === "/communaute/signaler") {
    const type = String(corps.type || "");
    if (type !== "profil" && type !== "transformation") return refus(route, 400, "signalement-invalide", cors, client);
    if (await plafond("signalements", COMMUNAUTE_SIGNALEMENTS_PAR_JOUR)) return refus(route, 429, "trop-de-requetes", cors, client);
    // La cible est resolue ici : un profil par son pseudo (gardé en
    // client_id, jamais renvoye), une transformation par son numero.
    let cible = null;
    if (type === "profil") {
      const p = await db.prepare("SELECT client_id FROM communaute_profils WHERE pseudo = ?1").bind(String(corps.cible || "").slice(0, 40)).first();
      cible = p && p.client_id !== client.id ? p.client_id : null;
    } else {
      const t = await db.prepare("SELECT id, client_id FROM communaute_transformations WHERE id = ?1").bind(Number(corps.cible) || 0).first();
      cible = t && t.client_id !== client.id ? String(t.id) : null;
    }
    // Inconnu ou soi-meme : refuse.
    if (!cible) return refus(route, 400, "signalement-invalide", cors, client);
    const motif = String(corps.motif || "").replace(/[\u0000-\u001F\u007F]/g, " ").slice(0, 200) || null;
    await db
      .prepare("INSERT INTO communaute_signalements (cible_type, cible, motif, auteur, cree_le) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT DO NOTHING")
      .bind(type, cible, motif, client.id, maintenant)
      .run();
    await masquerSiSignale(db, type, cible);
    journal(route, 200, null, client);
    return ok({});
  }

  if (chemin === "/communaute/transformations/liste") {
    const { results } = await db
      .prepare(
        `SELECT t.id AS id, t.client_id AS client_id, p.pseudo AS pseudo, t.periode AS periode, t.jours AS jours, t.gras AS gras, t.muscle AS muscle, t.texte AS texte, t.cree_le AS cree_le,
                (SELECT COUNT(*) FROM communaute_bravos b JOIN clients cb ON cb.id = b.client_id AND cb.revoque_le IS NULL WHERE b.transformation = t.id) AS bravos,
                (SELECT COUNT(*) FROM communaute_bravos b WHERE b.transformation = t.id AND b.client_id = ?1) AS mon_bravo
         FROM communaute_transformations t ${joindreProfils("t.client_id", { masques: true })}
         WHERE t.masque = 0 AND (p.masque = 0 OR p.client_id = ?1) ORDER BY t.cree_le DESC LIMIT ${MUR_TAILLE}`
      )
      .bind(client.id)
      .all();
    const transformations = (results || []).map((t) => ({
      id: Number(t.id),
      pseudo: t.pseudo,
      periode: t.periode,
      jours: Number(t.jours),
      gras: t.gras == null ? null : Number(t.gras),
      muscle: t.muscle == null ? null : Number(t.muscle),
      texte: t.texte,
      le: Number(t.cree_le),
      bravos: Number(t.bravos || 0),
      monBravo: Number(t.mon_bravo || 0) > 0,
      moi: t.client_id === client.id
    }));
    return ok({ transformations });
  }

  if (chemin === "/communaute/transformations/publier") {
    if (!profil.transformation) return refus(route, 403, "accord-transformation-requis", cors, client);
    if (profil.masque) return refus(route, 403, "profil-masque", cors, client);
    const v = validerTransformationCommunaute(corps);
    if (v.erreur) return refus(route, 400, v.erreur, cors, client);
    const derniere = await db.prepare("SELECT MAX(cree_le) AS le FROM communaute_transformations WHERE client_id = ?1").bind(client.id).first();
    if (derniere && derniere.le && maintenant - Number(derniere.le) < DELAI_TRANSFORMATION_MS) return refus(route, 429, "une-par-semaine", cors, client);
    await db
      .prepare("INSERT INTO communaute_transformations (client_id, periode, jours, gras, muscle, texte, cree_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
      .bind(client.id, v.periode, v.jours, v.gras, v.muscle, v.texte, maintenant)
      .run();
    journal(route, 200, null, client);
    return ok({});
  }

  if (chemin === "/communaute/transformations/bravo") {
    const idT = Number(corps.id) || 0;
    const t = await db.prepare("SELECT id, client_id FROM communaute_transformations WHERE id = ?1 AND masque = 0").bind(idT).first();
    if (!t) return refus(route, 404, "introuvable", cors, client);
    if (t.client_id === client.id) return refus(route, 400, "pas-a-soi-meme", cors, client);
    if (await plafond("bravos", COMMUNAUTE_BRAVOS_PAR_JOUR)) return refus(route, 429, "trop-de-requetes", cors, client);
    const deja = await db.prepare("SELECT 1 AS x FROM communaute_bravos WHERE transformation = ?1 AND client_id = ?2").bind(idT, client.id).first();
    if (deja) await db.prepare("DELETE FROM communaute_bravos WHERE transformation = ?1 AND client_id = ?2").bind(idT, client.id).run();
    else await db.prepare("INSERT INTO communaute_bravos (transformation, client_id, le) VALUES (?1, ?2, ?3)").bind(idT, client.id, maintenant).run();
    return ok({ bravo: !deja });
  }

  if (chemin === "/communaute/transformations/supprimer") {
    // Sa propre publication seulement, effacee (avec ses bravos).
    const idT = Number(corps.id) || 0;
    await db.batch([
      db.prepare("DELETE FROM communaute_bravos WHERE transformation = (SELECT id FROM communaute_transformations WHERE id = ?1 AND client_id = ?2)").bind(idT, client.id),
      db.prepare("DELETE FROM communaute_transformations WHERE id = ?1 AND client_id = ?2").bind(idT, client.id)
    ]);
    return ok({});
  }

  return reponseJson({ ok: false, error: "not-found" }, 404, cors);
}

/**
 * Moderation par le coach (POST /admin/communaute, ADMIN_SECRET), corps.action :
 *  - « signalements » : signalements a traiter (avec pseudo et apercu) et profils masques ;
 *  - « masquer » / « afficher » un profil (cible : pseudo) ;
 *  - « masquer-transformation » / « afficher-transformation » (cible : numero) ;
 *  - « supprimer-profil » (cible : pseudo) : tout ce que la communaute en garde ;
 *  - « supprimer-transformation » (cible : numero).
 * « afficher » vaut aussi « signalements traites » pour cette cible.
 */
async function adminCommunaute(db, corps) {
  const action = String(corps.action || "");
  const cible = String(corps.cible || "");
  if (action === "signalements") {
    const { results } = await db
      .prepare(
        `SELECT s.cible_type AS type, s.cible AS cible, COUNT(*) AS nombre, MAX(s.cree_le) AS dernier, GROUP_CONCAT(COALESCE(s.motif, ''), ' | ') AS motifs,
                COALESCE((SELECT p.pseudo FROM communaute_profils p WHERE s.cible_type = 'profil' AND p.client_id = s.cible),
                         (SELECT p.pseudo || ' : ' || t.texte FROM communaute_transformations t JOIN communaute_profils p ON p.client_id = t.client_id WHERE s.cible_type = 'transformation' AND t.id = CAST(s.cible AS INTEGER))) AS apercu
         FROM communaute_signalements s WHERE s.traite = 0 GROUP BY s.cible_type, s.cible ORDER BY nombre DESC, dernier DESC LIMIT 200`
      )
      .all();
    const { results: masques } = await db.prepare("SELECT pseudo FROM communaute_profils WHERE masque = 1 ORDER BY pseudo").all();
    // L'identifiant interne d'un profil ne sort pas : le coach agit par pseudo.
    const signalements = (results || []).map((r) => ({ ...r, cible: r.type === "profil" ? null : r.cible }));
    return { ok: true, signalements, masques: (masques || []).map((m) => m.pseudo) };
  }
  if (action === "masquer" || action === "afficher") {
    const p = await db.prepare("SELECT client_id FROM communaute_profils WHERE pseudo = ?1").bind(cible).first();
    if (!p) return { ok: false, error: "introuvable" };
    await db.batch([
      db.prepare("UPDATE communaute_profils SET masque = ?2 WHERE client_id = ?1").bind(p.client_id, action === "masquer" ? 1 : 0),
      db.prepare("UPDATE clients SET communaute_masque = ?2 WHERE id = ?1").bind(p.client_id, action === "masquer" ? 1 : 0),
      db.prepare("UPDATE communaute_signalements SET traite = 1 WHERE cible_type = 'profil' AND cible = ?1").bind(p.client_id)
    ]);
    return { ok: true };
  }
  if (action === "masquer-transformation" || action === "afficher-transformation") {
    await db.batch([
      db.prepare("UPDATE communaute_transformations SET masque = ?2 WHERE id = ?1").bind(Number(cible) || 0, action === "masquer-transformation" ? 1 : 0),
      db.prepare("UPDATE communaute_signalements SET traite = 1 WHERE cible_type = 'transformation' AND cible = ?1").bind(String(Number(cible) || 0))
    ]);
    return { ok: true };
  }
  if (action === "supprimer-profil") {
    const p = await db.prepare("SELECT client_id FROM communaute_profils WHERE pseudo = ?1").bind(cible).first();
    if (!p) return { ok: false, error: "introuvable" };
    await db.batch(requetesEffacementCommunaute(db, p.client_id));
    return { ok: true };
  }
  if (action === "supprimer-transformation") {
    const n = Number(cible) || 0;
    await db.batch([
      db.prepare("DELETE FROM communaute_bravos WHERE transformation = ?1").bind(n),
      db.prepare("DELETE FROM communaute_transformations WHERE id = ?1").bind(n),
      db.prepare("DELETE FROM communaute_signalements WHERE cible_type = 'transformation' AND cible = ?1").bind(String(n))
    ]);
    return { ok: true };
  }
  return { ok: false, error: "action-inconnue" };
}

/**
 * Tache planifiee : scores mensuels de plus de deux annees civiles (l'annee
 * passee reste pour l'athlete de l'annee), signalements traites et
 * transformations masquees de plus de 180 jours, bravos orphelins.
 */
async function nettoyerCommunaute(env, maintenant) {
  const db = await base(env);
  if (!db) return;
  const anneeLimite = String(Number(new Date(maintenant).toISOString().slice(0, 4)) - 1);
  const limite = maintenant - COMMUNAUTE_CONSERVATION_MS;
  await db.batch([
    db.prepare("DELETE FROM communaute_scores_mois WHERE substr(mois, 1, 4) < ?1").bind(anneeLimite),
    db.prepare("DELETE FROM communaute_signalements WHERE traite = 1 AND cree_le < ?1").bind(limite),
    db.prepare("DELETE FROM communaute_transformations WHERE masque = 1 AND cree_le < ?1").bind(limite),
    db.prepare("DELETE FROM communaute_bravos WHERE transformation NOT IN (SELECT id FROM communaute_transformations)")
  ]);
}

/* ------------------------------------------------------------------ */
/* Feu Vert : coaching collectif debutants (14 novembre 2026)          */
/* ------------------------------------------------------------------ */
/*
 * Cohortes de 12, cycles de 6 semaines. Trois choses vivent ici, dans la
 * base D1 deja liee (aucune nouvelle liaison, aucun nouveau secret) :
 *
 * 1. LE PASSEPORT (table feuvert), fixe par le coach seul, depuis l'Espace
 *    coach (POST /admin/feuvert, ADMIN_SECRET). Pour chacun des 8 gestes :
 *    rouge / orange / vert et la date de la derniere correction. Plus les
 *    missions validees ({ "1": { semaine: 2 } }) et le numero de cohorte.
 *    Le membre ne peut que LIRE le sien (POST /feuvert/etat) : aucune
 *    route client n'ecrit dans cette table.
 *
 * 2. LE TABLEAU DE REGULARITE (table feuvert_tableau), sur ACCORD seulement
 *    (case « tableau » du questionnaire, reprise dans l'application). La
 *    membre publie son pseudo et, par semaine, ses seances faites,
 *    sa seance bonus et son check-in envoye (declaratif, comme le check-in).
 *    Retirer l'accord efface la ligne. La cohorte est celle fixee par le
 *    coach, jamais celle annoncee par le telephone.
 *
 * 3. La lecture du tableau (POST /feuvert/tableau) ne rend, pour chaque
 *    membre de la MEME cohorte ayant donne son accord : que le pseudo, les
 *    compteurs par semaine et les numeros de missions validees. Ni libelle,
 *    ni identifiant, ni charge, ni poids, ni photo. Les points (1 par
 *    seance, max 2 ; 1 bonus S4-S6 ; 1 check-in ; 2 par mission validee)
 *    se calculent dans l'application (app/src/lib/feu-vert.js).
 *
 * 4. LA SEANCE DE LA SEMAINE (table feuvert_videos) : chaque semaine, le
 *    coach filme sa propre seance A et colle le lien de la video dans
 *    l'Espace coach, par cohorte et par semaine. Seul un lien https est
 *    garde. /feuvert/etat le rend avec le Passeport.
 *
 * Le check-in du lundi, lui, part par /coach-sync (type checkin_feu_vert),
 * comme les pointages : il arrive dans le classeur du coach.
 */

const FV_GESTES = ["squat", "rdl", "rowing", "developpe", "fente", "gainage", "tirage", "presse"];
/* Anciens identifiants acceptes en entree et ramenes au nouveau : le hip
 * thrust (geste 8) est devenu la presse a cuisses le 18/11/2026. Les
 * Passeports deja en base et une application pas encore a jour peuvent
 * encore envoyer « hipthrust ». */
const FV_ALIAS_GESTES = { hipthrust: "presse" };
const FV_ETATS = ["rouge", "orange", "vert"];
const FV_SEMAINES = 6;
const FV_MISSIONS = 4;
const FV_COHORTE = /^[A-Za-z0-9-]{1,12}$/;
const FV_APPELS_PAR_JOUR = 60;
const TAILLE_MAX_FEUVERT = 2 * 1024;
const FV_URL_MAX = 300;
/* Parcours (25/11/2026), fixe par le coach. NULL en base : pas encore fixe. */
const FV_PARCOURS = ["reprise", "basesplus"];
/* Date de debut (lundi de la semaine 1) de chaque cohorte. Cohorte absente :
 * pas de date envoyee, l'application garde la sienne (DEBUT_COHORTE_1).
 * Nouvelle cohorte : ajouter sa ligne ici, puis redeployer le Worker. */
const FV_DEBUT_COHORTES = new Map([["1", "2027-01-18"]]);

/**
 * Reglages qui pre-reglent l'application d'un membre (reponses de
 * /auth/activer et de /feuvert/etat) : { cohorte, parcours | null,
 * debut | null }. Lus dans SA ligne de la table feuvert, rien d'autre.
 */
function reglagesFeuVertServeur(fiche) {
  const cohorte = String(fiche.cohorte);
  return {
    cohorte,
    parcours: FV_PARCOURS.includes(fiche.parcours) ? fiche.parcours : null,
    debut: FV_DEBUT_COHORTES.get(cohorte) || null
  };
}

/** Lien de video : https seulement (jamais javascript: ni data:), 300 caracteres au plus. */
function urlVideoPropre(brut) {
  const u = String(brut || "").trim();
  if (!u || u.length > FV_URL_MAX) return "";
  try {
    const x = new URL(u);
    return x.protocol === "https:" && !x.username && !x.password ? x.toString() : "";
  } catch (e) {
    return "";
  }
}

async function videosCohorte(db, cohorte) {
  const r = await db.prepare("SELECT semaine, url FROM feuvert_videos WHERE cohorte = ?1").bind(cohorte).all();
  const sortie = {};
  for (const l of r.results || []) {
    const url = urlVideoPropre(l.url);
    if (url && l.semaine >= 1 && l.semaine <= FV_SEMAINES) sortie[String(l.semaine)] = url;
  }
  return sortie;
}

const jsonOu = (texte, repli) => {
  try {
    const v = JSON.parse(texte);
    return v && typeof v === "object" && !Array.isArray(v) ? v : repli;
  } catch (e) {
    return repli;
  }
};

/** Passeport propre : seuls les 8 gestes connus, etat connu, date AAAA-MM-JJ ou vide.
 *  Un ancien identifiant (FV_ALIAS_GESTES) sert si le nouveau manque ou est invalide. */
function passeportPropre(brut) {
  const sortie = {};
  if (!brut || typeof brut !== "object") return sortie;
  const ancienDe = {};
  for (const [ancien, nouveau] of Object.entries(FV_ALIAS_GESTES)) ancienDe[nouveau] = ancien;
  for (const id of FV_GESTES) {
    let g = brut[id];
    if ((!g || !FV_ETATS.includes(g.etat)) && ancienDe[id]) g = brut[ancienDe[id]];
    if (!g || !FV_ETATS.includes(g.etat)) continue;
    sortie[id] = { etat: g.etat, date: DATE_ISO.test(String(g.date || "")) ? String(g.date) : "" };
  }
  return sortie;
}

/** Missions validees : { "1".."4": { semaine: 1..6 } }. */
function missionsPropres(brut) {
  const sortie = {};
  if (!brut || typeof brut !== "object") return sortie;
  for (let n = 1; n <= FV_MISSIONS; n++) {
    const m = brut[String(n)];
    const semaine = Number(m && m.semaine);
    if (Number.isInteger(semaine) && semaine >= 1 && semaine <= FV_SEMAINES) sortie[String(n)] = { semaine };
  }
  return sortie;
}

/** Compteurs d'un membre : { "1".."6": { seances 0-2, bonus 0-1, checkin 0-1 } }. */
function semainesPropres(brut) {
  const sortie = {};
  if (!brut || typeof brut !== "object") return sortie;
  const borne = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  for (let n = 1; n <= FV_SEMAINES; n++) {
    const s = brut[String(n)];
    if (!s || typeof s !== "object") continue;
    sortie[String(n)] = { seances: borne(s.seances, 2), bonus: n >= 4 ? borne(s.bonus, 1) : 0, checkin: borne(s.checkin, 1) };
  }
  return sortie;
}

async function tableauCohorte(db, cohorte) {
  const r = await db
    .prepare("SELECT t.pseudo AS pseudo, t.semaines AS semaines, f.missions AS missions FROM feuvert_tableau t JOIN feuvert f ON f.client_id = t.client_id WHERE t.cohorte = ?1 AND f.cohorte = ?1")
    .bind(cohorte)
    .all();
  return (r.results || [])
    .map((l) => ({ pseudo: l.pseudo, semaines: semainesPropres(jsonOu(l.semaines, {})), missions: missionsPropres(jsonOu(l.missions, {})) }))
    .sort((a, b) => a.pseudo.localeCompare(b.pseudo, "fr", { sensitivity: "base" }));
}

async function routeFeuVert(chemin, request, env, cors) {
  const route = "/feuvert";
  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  // Jeton obligatoire, meme en mode transition : le Passeport est personnel.
  if (!client) return refus(route, 401, "acces-requis", cors);
  if (!db) return refus(route, 503, "acces-non-configure", cors);
  const maintenant = Date.now();
  const lent = await depasse(db, [{ cle: `feuvert:${client.id}:${jourUtc(maintenant)}`, limite: FV_APPELS_PAR_JOUR, dureeMs: 2 * MS_JOUR, raison: "trop-de-requetes" }], maintenant);
  if (lent) return refus(route, 429, lent, cors, client);
  const lu = await lireJson(route, request, cors, TAILLE_MAX_FEUVERT);
  if (lu.reponse) return lu.reponse;
  const corps = lu.corps;

  const fiche = await db.prepare("SELECT cohorte, parcours, passeport, missions, maj_le FROM feuvert WHERE client_id = ?1").bind(client.id).first();

  if (chemin === "/feuvert/etat") {
    journal(route, 200, null, client);
    if (!fiche) return reponseJson({ ok: true, inscrit: false }, 200, cors);
    return reponseJson(
      {
        ok: true,
        inscrit: true,
        cohorte: fiche.cohorte,
        passeport: passeportPropre(jsonOu(fiche.passeport, {})),
        missions: missionsPropres(jsonOu(fiche.missions, {})),
        videos: await videosCohorte(db, fiche.cohorte),
        majLe: Number(fiche.maj_le),
        // Cohorte, parcours et debut : l'application suit le coach (25/11/2026).
        feuVert: reglagesFeuVertServeur(fiche)
      },
      200,
      cors
    );
  }

  if (chemin === "/feuvert/tableau") {
    if (!fiche) return refus(route, 404, "non-inscrit", cors, client);
    if (corps.accord === false) {
      await db.prepare("DELETE FROM feuvert_tableau WHERE client_id = ?1").bind(client.id).run();
    } else if (corps.accord === true) {
      const v = validerPseudo(corps.pseudo);
      if (v.erreur) return refus(route, 400, v.erreur, cors, client);
      const pris = await db
        .prepare("SELECT client_id FROM feuvert_tableau WHERE cohorte = ?1 AND pseudo_norme = ?2 AND client_id != ?3")
        .bind(fiche.cohorte, v.norme, client.id)
        .first();
      if (pris) return refus(route, 409, "pseudo-pris", cors, client);
      await db
        .prepare(
          "INSERT INTO feuvert_tableau (client_id, cohorte, pseudo, pseudo_norme, semaines, maj_le) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(client_id) DO UPDATE SET cohorte = ?2, pseudo = ?3, pseudo_norme = ?4, semaines = ?5, maj_le = ?6"
        )
        .bind(client.id, fiche.cohorte, v.pseudo, v.norme, JSON.stringify(semainesPropres(corps.semaines)), maintenant)
        .run();
    }
    const moi = await db.prepare("SELECT pseudo FROM feuvert_tableau WHERE client_id = ?1").bind(client.id).first();
    journal(route, 200, null, client);
    return reponseJson({ ok: true, accord: Boolean(moi), pseudo: moi ? moi.pseudo : null, tableau: await tableauCohorte(db, fiche.cohorte) }, 200, cors);
  }

  return reponseJson({ ok: false, error: "not-found" }, 404, cors);
}

/**
 * Espace coach : { action: "liste" } (tous les membres inscrits, ou ceux
 * d'une cohorte), { action: "enregistrer", client, cohorte, passeport,
 * missions, parcours? }, { action: "retirer", client }, { action: "video",
 * cohorte, semaine, url } (url vide : lien retire).
 *
 * parcours (25/11/2026) : absent, inchange ; null ou "", retire (le membre
 * le choisira une fois dans l'application) ; sinon "reprise" ou
 * "basesplus", rien d'autre (400 parcours-invalide).
 */
async function adminFeuVert(db, corps, maintenant) {
  const action = String(corps.action || "");
  if (action === "liste") {
    const cohorte = corps.cohorte ? String(corps.cohorte) : null;
    const r = await db
      .prepare(
        "SELECT c.id AS id, c.libelle AS libelle, f.cohorte AS cohorte, f.parcours AS parcours, f.passeport AS passeport, f.missions AS missions, f.maj_le AS maj_le, t.pseudo AS pseudo FROM feuvert f JOIN clients c ON c.id = f.client_id LEFT JOIN feuvert_tableau t ON t.client_id = f.client_id WHERE c.revoque_le IS NULL ORDER BY c.libelle"
      )
      .all();
    const membres = (r.results || [])
      .filter((l) => !cohorte || l.cohorte === cohorte)
      .map((l) => ({ id: l.id, libelle: l.libelle, cohorte: l.cohorte, parcours: FV_PARCOURS.includes(l.parcours) ? l.parcours : null, passeport: passeportPropre(jsonOu(l.passeport, {})), missions: missionsPropres(jsonOu(l.missions, {})), majLe: Number(l.maj_le), pseudo: l.pseudo || null }));
    // Videos de la seance de la semaine, par cohorte (celles des membres listees).
    const videos = {};
    for (const c of new Set(membres.map((m) => m.cohorte).concat(cohorte ? [cohorte] : []))) videos[c] = await videosCohorte(db, c);
    return { membres, videos };
  }
  if (action === "video") {
    const cohorteVideo = String(corps.cohorte || "").trim();
    const semaine = Number(corps.semaine);
    if (!FV_COHORTE.test(cohorteVideo)) return { erreur: "cohorte-invalide" };
    if (!Number.isInteger(semaine) || semaine < 1 || semaine > FV_SEMAINES) return { erreur: "semaine-invalide" };
    const url = urlVideoPropre(corps.url);
    if (String(corps.url || "").trim() && !url) return { erreur: "lien-invalide" };
    if (url) {
      await db
        .prepare("INSERT INTO feuvert_videos (cohorte, semaine, url, maj_le) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(cohorte, semaine) DO UPDATE SET url = ?3, maj_le = ?4")
        .bind(cohorteVideo, semaine, url, maintenant)
        .run();
    } else {
      await db.prepare("DELETE FROM feuvert_videos WHERE cohorte = ?1 AND semaine = ?2").bind(cohorteVideo, semaine).run();
    }
    return { videos: await videosCohorte(db, cohorteVideo) };
  }
  const clientId = String(corps.client || "");
  const c = await db.prepare("SELECT id FROM clients WHERE id = ?1 AND revoque_le IS NULL").bind(clientId).first();
  if (!c) return { erreur: "client-inconnu", statut: 404 };
  if (action === "retirer") {
    await db.batch([
      db.prepare("DELETE FROM feuvert WHERE client_id = ?1").bind(clientId),
      db.prepare("DELETE FROM feuvert_tableau WHERE client_id = ?1").bind(clientId)
    ]);
    return {};
  }
  if (action === "enregistrer") {
    const cohorte = String(corps.cohorte || "").trim();
    if (!FV_COHORTE.test(cohorte)) return { erreur: "cohorte-invalide" };
    // Cohorte sans date de debut (FV_DEBUT_COHORTES) : l'application du membre
    // ne saurait pas quand commence son cycle. A ajouter d'abord ici.
    if (!FV_DEBUT_COHORTES.has(cohorte)) return { erreur: "cohorte-sans-date" };
    // Parcours : absent = inchange (changer = 0) ; null ou "" = retire ; sinon une valeur connue.
    const changer = Object.prototype.hasOwnProperty.call(corps, "parcours") && corps.parcours !== undefined ? 1 : 0;
    const parcours = changer && corps.parcours !== null && corps.parcours !== "" ? corps.parcours : null;
    if (parcours !== null && !FV_PARCOURS.includes(parcours)) return { erreur: "parcours-invalide" };
    const passeport = passeportPropre(corps.passeport);
    const missions = missionsPropres(corps.missions);
    await db.batch([
      db
        .prepare(
          "INSERT INTO feuvert (client_id, cohorte, passeport, missions, maj_le, parcours) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(client_id) DO UPDATE SET cohorte = ?2, passeport = ?3, missions = ?4, maj_le = ?5, parcours = CASE WHEN ?7 = 1 THEN ?6 ELSE parcours END"
        )
        .bind(clientId, cohorte, JSON.stringify(passeport), JSON.stringify(missions), maintenant, parcours, changer),
      // Changement de cohorte : la ligne du tableau suit (ou disparait si le pseudo y est deja pris).
      db.prepare("UPDATE OR IGNORE feuvert_tableau SET cohorte = ?2 WHERE client_id = ?1").bind(clientId, cohorte),
      db.prepare("DELETE FROM feuvert_tableau WHERE client_id = ?1 AND cohorte != ?2").bind(clientId, cohorte)
    ]);
    const apres = await db.prepare("SELECT parcours FROM feuvert WHERE client_id = ?1").bind(clientId).first();
    return { passeport, missions, cohorte, parcours: apres && FV_PARCOURS.includes(apres.parcours) ? apres.parcours : null };
  }
  return { erreur: "action-inconnue" };
}

/* ------------------------------------------------------------------ */
/* Reservation Feu Vert : questionnaire d'admission (15 novembre 2026) */
/* ------------------------------------------------------------------ */
/*
 * Remplace FormSubmit (editeur sans localisation ni garanties de transfert
 * publiees), alors que le questionnaire contient une donnee de sante
 * (question 7, contre-indication medicale : oui / non).
 *
 * Chemin : page coachneiram.github.io/feu-vert.html -> ce Worker (Cloudflare)
 * -> script Google (coach-sync.gs, meme adresse COACH_SYNC_URL, meme
 * enveloppe signee HMAC) -> onglet « Feu Vert – Réservations » du classeur
 * + mail de notification au coach SANS donnee de sante ni coordonnees.
 *
 * Aucune nouvelle variable, aucun nouveau secret, aucune nouvelle liaison.
 * Le Worker NE GARDE RIEN des reponses : la base D1 ne sert qu'aux
 * compteurs anti-abus (empreinte tronquee de l'adresse IP, effacee par la
 * tache planifiee). Le classeur est le seul lieu de conservation, purge a
 * 12 mois par le script (politique de confidentialite, point 2.1).
 *
 * Anti-spam, sans captcha tiers :
 *   - origine exacte https://coachneiram.github.io (un navigateur ailleurs
 *     est refuse ; un script peut mentir sur l'origine, d'ou la suite) ;
 *   - corps de 8 Ko au plus, champs connus seulement, valeurs des choix
 *     dans les listes de la page, textes plafonnes ;
 *   - champ piege « site_web » (invisible pour un humain) et duree de
 *     remplissage : un robot recoit { ok: true } mais rien n'est transmis ;
 *   - 5 envois par heure et par adresse IP (prefixe /64 en IPv6) ;
 *   - plafond global du jour (17/11/2026) : seules les reservations
 *     VALIDES transmises au script comptent, plafond releve a 500, alerte
 *     dans le journal du Worker a 60. Avant, 60 requetes invalides suffisaient
 *     a bloquer toutes les vraies reservations jusqu'a minuit (UTC).
 */

const ROUTE_RESERVATION_FV = "/reservation-feu-vert";
const ORIGINE_RESERVATION_FV = "https://coachneiram.github.io";
const TAILLE_MAX_RESERVATION = 8 * 1024;
const RESA_PAR_IP_PAR_HEURE = 5;
const RESA_PAR_JOUR = 500; // reservations valides transmises, toutes adresses
const RESA_ALERTE_JOUR = 60; // au-dela : ligne « alerte-volume » dans le journal
const RESA_DUREE_MIN_MS = 3000; // moins de 3 s pour 9 questions : un robot

const RESA_CHOIX = {
  niveau: ["Je n'ai jamais pratiqué", "J'ai arrêté depuis plus d'un an", "Je pratique depuis moins de 6 mois", "Je pratique depuis plus de 6 mois"],
  blocage: ["Je ne sais pas quoi faire", "J'ai peur de mal faire un mouvement", "Le regard des autres", "Je ne sais pas utiliser les machines ou les haltères", "Je manque de régularité", "Mes horaires", "Autre"],
  objectif: ["Apprendre les bons gestes", "Me sentir à l'aise en salle", "Reprendre une routine", "Me renforcer", "Autre"],
  creneaux: ["Tôt le matin (avant 9 h)", "Midi (11 h 30-14 h)", "Après-midi (14 h-17 h)", "Soir (17 h-20 h)", "Tard le soir (après 20 h)", "Week-end", "Je ne suis pas sûr de pouvoir bloquer 2 séances"],
  lieu: ["En salle, abonnement en cours", "En salle, abonnement prévu avant janvier", "À la maison uniquement"],
  contreIndication: ["Oui", "Non"]
};

// Textes libres : longueur maximale de chacun.
const RESA_TEXTES = { prenom: 60, email: 254, telephone: 30, instagram: 60, blocageAutre: 200, objectifAutre: 200, salle: 200, pseudo: 40 };
const RESA_BOOLEENS = ["presentiel", "consentement", "tableau", "binome"];
const RESA_CHAMPS = new Set([...Object.keys(RESA_TEXTES), ...RESA_BOOLEENS, "niveau", "blocage", "objectif", "creneaux", "lieu", "contreIndication", "site_web", "dureeMs", "idDemande"]);
// Identifiant de demande (17/11/2026), genere par la page a l'ouverture du
// formulaire : facultatif. Sert au script a reconnaitre un renvoi de la meme
// demande ; il part au classeur, jamais au CRM.
const RESA_ID_DEMANDE = /^[A-Za-z0-9-]{8,64}$/;

const RESA_EMAIL = /^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:]{2,}$/;
const RESA_TELEPHONE = /^[0-9+ ().-]{6,30}$/;

/** Parcours indique au coach, d'apres la question 2 (le coach decide). */
function parcoursIndicatif(niveau) {
  if (niveau === RESA_CHOIX.niveau[0] || niveau === RESA_CHOIX.niveau[1]) return "Reprise";
  if (niveau === RESA_CHOIX.niveau[2]) return "Bases+";
  return "À étudier (plus de 6 mois de pratique)";
}

/** Texte d'une ligne : sans caracteres de controle, espaces resserres. */
function texteLigne(v) {
  return String(v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Valide le questionnaire champ par champ. Rend { reponse } (pret a partir
 * vers le script) ou { erreur }. Rien d'autre que ces champs ne passe.
 */
function validerReservation(corps) {
  for (const cle of Object.keys(corps)) if (!RESA_CHAMPS.has(cle)) return { erreur: "champ-inconnu" };

  const r = { type: "reservation_feu_vert" };
  for (const [cle, max] of Object.entries(RESA_TEXTES)) {
    const v = corps[cle];
    if (v !== undefined && v !== null && typeof v !== "string") return { erreur: "champ-invalide" };
    const t = texteLigne(v || "");
    if (t.length > max) return { erreur: "texte-trop-long" };
    r[cle] = t;
  }
  if (!r.prenom) return { erreur: "prenom-requis" };
  if (!RESA_EMAIL.test(r.email)) return { erreur: "email-invalide" };
  if (r.telephone && !RESA_TELEPHONE.test(r.telephone)) return { erreur: "telephone-invalide" };
  if (corps.idDemande !== undefined && corps.idDemande !== null) {
    if (typeof corps.idDemande !== "string" || !RESA_ID_DEMANDE.test(corps.idDemande)) return { erreur: "champ-invalide" };
    r.idDemande = corps.idDemande;
  }

  for (const cle of ["niveau", "objectif", "lieu", "contreIndication"]) {
    if (!RESA_CHOIX[cle].includes(corps[cle])) return { erreur: "choix-invalide" };
    r[cle] = corps[cle];
  }
  for (const cle of ["blocage", "creneaux"]) {
    const v = corps[cle] === undefined ? [] : corps[cle];
    if (!Array.isArray(v) || v.length > RESA_CHOIX[cle].length) return { erreur: "choix-invalide" };
    if (!v.every((x) => RESA_CHOIX[cle].includes(x)) || new Set(v).size !== v.length) return { erreur: "choix-invalide" };
    r[cle] = v.slice();
  }
  if (r.blocage.length > 3) return { erreur: "choix-invalide" };

  for (const cle of RESA_BOOLEENS) {
    if (corps[cle] !== undefined && typeof corps[cle] !== "boolean") return { erreur: "champ-invalide" };
    r[cle] = corps[cle] === true;
  }
  // Consentement obligatoire (art. 9.2.a RGPD pour la question 7) : sans lui, rien ne part.
  if (!r.consentement) return { erreur: "consentement-requis" };
  // Textes « Autre » et pseudo : seulement si la case correspondante est cochee.
  if (!r.blocage.includes("Autre")) r.blocageAutre = "";
  if (r.objectif !== "Autre") r.objectifAutre = "";
  if (!r.tableau) r.pseudo = "";

  r.parcoursIndicatif = parcoursIndicatif(r.niveau);
  return { reponse: r };
}

function corsReservation() {
  return {
    "Access-Control-Allow-Origin": ORIGINE_RESERVATION_FV,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

async function routeReservationFeuVert(request, env, ctx) {
  const route = ROUTE_RESERVATION_FV;
  const cors = corsReservation();

  // Origine OBLIGATOIRE et exacte : la page publique, rien d'autre.
  if (request.headers.get("Origin") !== ORIGINE_RESERVATION_FV) return refus(route, 403, "origine-refusee", cors);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reponseJson({ ok: false, error: "method-not-allowed" }, 405, cors);
  if (!env.COACH_SYNC_URL || !env.COACH_SYNC_SECRET) return refus(route, 503, "proxy-non-configure", cors);

  const maintenant = Date.now();
  const ip = ipPourCompteur(request.headers.get("CF-Connecting-IP"));
  let db = null;
  try {
    db = await base(env);
  } catch (e) {
    db = null;
  }
  if (db) {
    // Par adresse : chaque requete compte, meme invalide (c'est le frein du robot).
    const raison = await depasse(
      db,
      [{ cle: `resa:ip:${(await hachage(ip)).slice(0, 16)}:${heureUtc(maintenant)}`, limite: RESA_PAR_IP_PAR_HEURE, dureeMs: 2 * 3600000, raison: "trop-de-requetes" }],
      maintenant
    );
    if (raison) return refus(route, 429, raison, cors);
  } else if (tropDeRequetes("resa:" + ip, "sync")) {
    return refus(route, 429, "trop-de-requetes", cors);
  }

  const lu = await lireJson(route, request, cors, TAILLE_MAX_RESERVATION);
  if (lu.reponse) return lu.reponse;
  const corps = lu.corps;

  // Pieges : reponse normale, mais rien ne part (le robot n'apprend rien).
  const duree = Number(corps.dureeMs);
  if ((corps.site_web !== undefined && corps.site_web !== "") || !Number.isFinite(duree) || duree < RESA_DUREE_MIN_MS) {
    journal(route, 200, "piege", null);
    return reponseJson({ ok: true }, 200, cors);
  }

  const v = validerReservation(corps);
  if (v.erreur) return refus(route, 400, v.erreur, cors);

  // Plafond global : compte seulement ce qui part reellement vers le script
  // (requetes invalides, pieges et echecs du script exclus).
  const cleJour = `resa:jour:${jourUtc(maintenant)}`;
  if (db) {
    const n = await incrementer(db, cleJour, 2 * MS_JOUR, maintenant);
    if (!Number.isFinite(n) || n > RESA_PAR_JOUR) {
      await decrementer(db, cleJour);
      return refus(route, 429, "trop-de-requetes", cors);
    }
    if (n === RESA_ALERTE_JOUR) journal(route, 200, "alerte-volume", null);
  }

  const remise = await remettreAuScript(env, v.reponse, maintenant);
  if (!remise && db) await decrementer(db, cleJour);
  journal(route, remise ? 200 : 502, remise ? null : "destination-refus", null);
  // Copie au CRM (16/11/2026) seulement quand le classeur a bien recu la demande.
  // En tâche de fond quand c'est possible : la page n'attend pas le CRM.
  if (remise) {
    const copie = transmettreAuCrm(env, v.reponse);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(copie);
    else await copie;
  }
  return reponseJson({ ok: remise }, remise ? 200 : 502, cors);
}

/**
 * Copie d'une reservation au CRM de l'equipe commerciale (16 novembre 2026),
 * pour que la setteuse ou la closeuse recontacte la personne.
 *
 * JAMAIS la reponse sante (question 7, contreIndication), ni les choix de
 * binome / tableau / pseudo : seulement le contact et les reponses utiles a
 * la prise de contact. Le classeur reste le seul lieu de la reponse sante
 * (politique de confidentialite, CGV Feu Vert 1.1).
 *
 * Variables (Settings > Variables and Secrets) :
 *   CRM_LEAD_URL    (variable) adresse /api/hooks/lead du CRM
 *   CRM_LEAD_TOKEN  (secret)   jeton d'entree du CRM (Reglages > Integrations)
 *   CRM             (liaison de service vers coach-neiram-crm) : obligatoire en pratique,
 *                   un Worker ne peut pas appeler un autre Worker du compte par son URL
 * Sans l'une des deux : rien n'est envoye. Un echec ne change pas la reponse
 * faite a la page (la demande est deja dans le classeur).
 */
function chargeCrm(r) {
  return {
    first_name: r.prenom,
    email: r.email,
    phone: r.telephone || undefined,
    instagram: r.instagram || undefined,
    source: "feu-vert",
    tags: "Feu Vert",
    niveau: r.niveau,
    parcours: r.parcoursIndicatif,
    // Textes libres (« Autre », salle / matériel) : jamais au CRM (ils peuvent contenir de la sante), seulement dans le classeur.
    objectif: r.objectif,
    blocages: r.blocage.join(", "),
    creneaux: r.creneaux.join(", "),
    lieu: r.lieu,
    // idDemande : jamais au CRM (cle anti-doublon du classeur seulement).
    // « Salle / matériel » (texte libre) : jamais au CRM non plus (17/11/2026),
    // il peut contenir une donnee de sante (« kiné », « genou opéré »...).
    interesse_presentiel: r.presentiel ? "Oui" : "Non"
  };
}

async function transmettreAuCrm(env, reponse) {
  const url = String(env.CRM_LEAD_URL || "").trim();
  let jeton = String(env.CRM_LEAD_TOKEN || "").trim();
  // Le bouton « Copier » du CRM copie l'URL entiere (…/api/hooks/lead?token=…) : on en extrait le jeton.
  const dansUrl = /[?&]token=([^&#\s]+)/.exec(jeton);
  if (dansUrl) jeton = decodeURIComponent(dansUrl[1]);
  if (!url || !jeton || !/^https:\/\//.test(url)) return false;
  try {
    // Liaison de service CRM si elle existe : l'URL *.workers.dev d'un autre Worker du compte renvoie l'erreur 1042.
    const envoi = env.CRM && typeof env.CRM.fetch === "function" ? (u, o) => env.CRM.fetch(u, o) : fetch;
    const r = await envoi(url, {
      method: "POST",
      // Meme personne, meme jour : un seul lead (le CRM ignore les doublons de cle).
      headers: { "Content-Type": "application/json", "x-crm-token": jeton, "Idempotency-Key": "fv-" + (await hachage(String(reponse.email).toLowerCase() + ":" + jourUtc(Date.now()))).slice(0, 32) },
      body: JSON.stringify(chargeCrm(reponse)),
      ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(8000) } : {})
    });
    journal(ROUTE_RESERVATION_FV + ":crm", r.status, r.ok ? null : "crm-refus", null);
    return r.ok;
  } catch (e) {
    journal(ROUTE_RESERVATION_FV + ":crm", 502, "crm-injoignable", null);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Photos des recettes (Menu de la semaine), 20 novembre 2026          */
/* ------------------------------------------------------------------ */

/*
 * Reprise de l'app Neiram (worker/photos.js, PR #76), dans ce fichier
 * unique puisque ce Worker se colle a la main dans l'editeur Cloudflare.
 *
 * GET /photo?q=chicken+curry[&fr=1] -> { ok, photo: { id, ext, auteur } | null }
 * GET /photo/img/<id>.<jpeg|png>    -> l'image (640 x 400), mise en cache
 *
 * Sans jeton client : une balise <img> n'envoie pas d'en-tete, et seuls
 * quelques mots decrivant un plat partent chez Pexels (jamais qui
 * regarde). Les recherches sont gardees 30 jours dans D1 (le cache de
 * Cloudflare ne garde rien sur une adresse workers.dev), les images dans
 * le cache HTTP. Plafonds : 60 recherches par adresse IP et par jour,
 * 800 par jour au total, pour proteger le quota Pexels. Sans D1 (mode
 * transition sans base), aucune recherche ne part : 503.
 */
const PHOTOS_PAR_JOUR = 800;
const PHOTOS_PAR_IP_JOUR = 60;
/** Images relayees par adresse IP et par jour : le Worker n'est pas un relais Pexels illimite. */
const IMAGES_PAR_IP_JOUR = 400;
const PHOTOS_TYPES_IMAGE = ["image/jpeg", "image/png", "image/webp"];
const PHOTOS_DUREE_CACHE_S = 30 * 86400;
const PHOTOS_FORMAT_IMAGE = /^\/photo\/img\/(\d{1,12})\.(jpeg|jpg|png)$/;

/** Quelques mots en minuscules, sans accents ni ponctuation ; null si inutilisable. */
function normaliserRequetePhoto(texte) {
  const q = String(texte || "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
  return q.length >= 3 ? q : null;
}

/** Adresse de l'image chez Pexels, recadree pour une carte de recette. */
function adresseImagePexels(id, ext) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.${ext}?auto=compress&cs=tinysrgb&w=640&h=400&fit=crop`;
}

/** Compte une recherche dans les plafonds du jour ; rend la raison du refus, ou null. */
async function plafondPhotos(db, request, maintenant) {
  if (!db) return "service-sature";
  // Une IPv6 regroupee par /64 : changer d'adresse dans son bloc ne
  // contourne pas le plafond (meme regle que les autres compteurs).
  const ip = (await hachage("photo:" + ipPourCompteur(request.headers.get("CF-Connecting-IP") || "inconnue"))).slice(0, 32);
  const jour = jourUtc(maintenant);
  // L'adresse d'abord, seule : au-dela de sa part, elle n'entame plus le plafond commun.
  return (
    (await depasse(db, [{ cle: `photo:ip:${ip}:${jour}`, limite: PHOTOS_PAR_IP_JOUR, dureeMs: 2 * 86400000, raison: "trop-de-requetes" }], maintenant)) ||
    depasse(db, [{ cle: `photo:global:${jour}`, limite: PHOTOS_PAR_JOUR, dureeMs: 2 * 86400000, raison: "service-sature" }], maintenant)
  );
}

/**
 * Routes GET /photo et /photo/img/… La cle de cache est normalisee :
 * varier la casse ou ajouter des parametres ne contourne ni le cache ni
 * les plafonds.
 */
async function routePhotos(request, url, env, cors, maintenant) {
  const route = url.pathname === "/photo" ? "/photo" : "/photo/img";
  const img = url.pathname.match(PHOTOS_FORMAT_IMAGE);
  const q = url.pathname === "/photo" ? normaliserRequetePhoto(url.searchParams.get("q")) : null;
  const fr = url.searchParams.get("fr") === "1";
  if (!img && url.pathname !== "/photo") return refus(route, 404, "not-found", cors);
  if (url.pathname === "/photo" && !q) return refus(route, 400, "requete-invalide", cors);
  const ext = img ? (img[2] === "jpg" ? "jpeg" : img[2]) : null;
  const canonique = img ? `${url.origin}/photo/img/${img[1]}.${ext}` : `${url.origin}/photo?q=${encodeURIComponent(q)}${fr ? "&fr=1" : ""}`;
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cle = new Request(canonique, { method: "GET" });
  if (cache) {
    const garde = await cache.match(cle).catch(() => null);
    if (garde) {
      const r = new Response(garde.body, garde);
      for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
      return r;
    }
  }

  let resultat;
  if (img) {
    let dbImages = null;
    try {
      dbImages = await base(env);
    } catch (e) {
      dbImages = null;
    }
    if (dbImages) {
      const ip = (await hachage("img:" + ipPourCompteur(request.headers.get("CF-Connecting-IP") || "inconnue"))).slice(0, 32);
      const raison = await depasse(dbImages, [{ cle: `photo:img:${ip}:${jourUtc(maintenant)}`, limite: IMAGES_PAR_IP_JOUR, dureeMs: 2 * 86400000, raison: "trop-de-requetes" }], maintenant);
      if (raison) return refus(route, 429, raison, cors);
    }
    let amont;
    try {
      amont = await fetch(adresseImagePexels(img[1], ext));
    } catch (e) {
      return refus(route, 503, "photos-indisponibles", cors);
    }
    const type = (amont.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    // Jamais de SVG ni de HTML servi depuis le domaine du Worker.
    if (!amont.ok || !PHOTOS_TYPES_IMAGE.includes(type)) return refus(route, 404, "image-introuvable", cors);
    resultat = new Response(amont.body, {
      status: 200,
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": `public, max-age=${PHOTOS_DUREE_CACHE_S}`, ...cors }
    });
  } else {
    const cleBase = (fr ? "fr:" : "en:") + q;
    const enTetesOk = { "Cache-Control": `public, max-age=${PHOTOS_DUREE_CACHE_S}`, ...cors };
    let db = null;
    try {
      db = await base(env);
    } catch (e) {
      db = null;
    }
    if (db) {
      const ligne = await db
        .prepare("SELECT photo FROM photos_recherches WHERE cle = ?1 AND expire_le > ?2")
        .bind(cleBase, maintenant)
        .first()
        .catch(() => null);
      if (ligne) {
        let photo = null;
        try {
          photo = ligne.photo ? JSON.parse(ligne.photo) : null;
        } catch (e) {
          photo = null;
        }
        return reponseJson({ ok: true, photo }, 200, enTetesOk);
      }
    }
    if (!env.PEXELS_API_KEY) return refus(route, 503, "photos-non-configurees", cors);
    const depassement = await plafondPhotos(db, request, maintenant);
    if (depassement) return refus(route, depassement === "trop-de-requetes" ? 429 : 503, depassement, cors);
    const recherche = new URL("https://api.pexels.com/v1/search");
    recherche.searchParams.set("query", q);
    recherche.searchParams.set("per_page", "1");
    recherche.searchParams.set("orientation", "landscape");
    if (fr) recherche.searchParams.set("locale", "fr-FR");
    let amont;
    try {
      amont = await fetch(recherche.toString(), { headers: { Authorization: env.PEXELS_API_KEY } });
    } catch (e) {
      return refus(route, 503, "photos-indisponibles", cors);
    }
    if (!amont.ok) return refus(route, 503, "photos-indisponibles", cors);
    const donnees = await amont.json().catch(() => null);
    const p = donnees && Array.isArray(donnees.photos) ? donnees.photos[0] : null;
    const src = String((p && p.src && (p.src.medium || p.src.original)) || "");
    const extTrouvee = (src.split("?")[0].match(/\.(jpeg|jpg|png)$/i) || [])[1];
    const photo =
      p && Number.isInteger(p.id) && extTrouvee
        ? { id: p.id, ext: extTrouvee.toLowerCase() === "jpg" ? "jpeg" : extTrouvee.toLowerCase(), auteur: String(p.photographer || "").slice(0, 60) }
        : null;
    await db
      .prepare("INSERT INTO photos_recherches (cle, photo, expire_le) VALUES (?1, ?2, ?3) ON CONFLICT(cle) DO UPDATE SET photo = ?2, expire_le = ?3")
      .bind(cleBase, photo ? JSON.stringify(photo) : null, maintenant + PHOTOS_DUREE_CACHE_S * 1000)
      .run()
      .catch(() => null);
    resultat = reponseJson({ ok: true, photo }, 200, enTetesOk);
  }

  if (cache) await cache.put(cle, resultat.clone()).catch(() => null);
  return resultat;
}

/* ------------------------------------------------------------------ */
/* Carte cadeau DÉCLIC (4 decembre 2026)                                */
/* ------------------------------------------------------------------ */

/*
 * La carte DÉCLIC (99 €) donne 30 jours d'application, programme en
 * autonomie compris, a partir de la PREMIERE activation de son code
 * (DECLIC-XXXXXX), puis plus jamais. Tout se decide ici, a l'heure du
 * serveur : changer la date du telephone, effacer ses donnees ou
 * reinstaller l'application ne rallonge rien.
 *
 * Table declic, une ligne par carte (client_id = fiche de la table
 * clients, celle des jetons) :
 *   code_empreinte  SHA-256 de « declic:<code> » (le code n'est jamais garde) ;
 *   type            « declic », ou « presentiel » / « en_ligne » une fois
 *                   la carte convertie par le coach (acces normal, meme
 *                   fiche donc meme historique) ;
 *   statut          actif | expire | converti (pour la liste du coach) ;
 *   active_le       1re activation (ms) ; expire_le = active_le + 30 jours,
 *                   fixe une fois pour toutes (aucune prolongation : 30 jours stricts) ;
 *   appareil        identifiant du dernier telephone active : activer le
 *                   code sur un autre telephone revoque les jetons des
 *                   precedents (un seul appareil a la fois) ;
 *   seances         seances pointees (une par date au plus), compteur du
 *                   serveur ; derniere_seance = date de la derniere ;
 *   fin_8_le, fin_j21_le  alertes « alerte_declic_fin » envoyees au coach.
 *
 * Seuls les clients qui ont une ligne de type « declic » sont concernes :
 * aucune autre route ni aucun autre client ne change de comportement.
 */
const DECLIC_DUREE_MS = 30 * 86400000;
const DECLIC_J21_MS = 21 * 86400000;
const DECLIC_SEANCES = 8;
const DECLIC_LONGUEUR = 6;
const DECLIC_TYPES_CONVERSION = ["presentiel", "en_ligne"];
const DECLIC_APPAREIL = /^[A-Za-z0-9_-]{8,64}$/;
const MS_JOUR_DECLIC = 86400000;
// Colonnes que signalerFinDeclic peut ecrire : jamais une valeur venue d'ailleurs.
const DECLIC_COLONNES_FIN = ["fin_8_le", "fin_j21_le"];
/** Activations d'un même code (1re + changements de téléphone). */
const DECLIC_ACTIVATIONS_MAX = 5;

function nouveauCodeDeclic() {
  return "DECLIC-" + Array.from(crypto.getRandomValues(new Uint8Array(DECLIC_LONGUEUR)), (o) => ALPHABET_CODE[o % ALPHABET_CODE.length]).join("");
}

/** « declic-k7pm q4 » → « K7PMQ4 » ; null si ce n'est pas un code DÉCLIC bien forme. */
function normaliserCodeDeclic(brut) {
  const c = String(brut || "").toUpperCase().replace(/[\s-]/g, "").replace(/^DECLIC/, "");
  return c.length === DECLIC_LONGUEUR && [...c].every((x) => ALPHABET_CODE.includes(x)) ? c : null;
}

const empreinteDeclic = (code) => hachage("declic:" + code);
const joursRestantsDeclic = (expire, maintenant) => Math.max(0, Math.ceil((Number(expire) - maintenant) / MS_JOUR_DECLIC));

function refusExpire(route, cors, ligne) {
  journal(route, 403, "acces_expire", ligne);
  return reponseJson({ ok: false, error: "acces_expire", erreur: "acces_expire", valide: false }, 403, cors);
}

/** Etat d'une carte pour l'application (heure du serveur). */
function etatDeclic(ligne, maintenant) {
  if (ligne.type !== "declic") return { valide: true, type: ligne.type, expires_at: null, jours_restants: null, seances: Number(ligne.seances) || 0 };
  const valide = Number(ligne.expire_le) > maintenant;
  return {
    valide,
    type: "declic",
    expires_at: ligne.expire_le ? new Date(Number(ligne.expire_le)).toISOString() : null,
    active_le: ligne.active_le ? new Date(Number(ligne.active_le)).toISOString() : null,
    jours_restants: valide ? joursRestantsDeclic(ligne.expire_le, maintenant) : 0,
    // Heure du serveur : l'application en déduit l'écart avec son horloge et
    // ne garde pas le programme ouvert, hors ligne, au-delà de la date de fin.
    maintenant: new Date(maintenant).toISOString(),
    seances: Number(ligne.seances) || 0
  };
}

/**
 * POST /acces/declic { code, appareil } → { ok, jeton, libelle, ...etat }.
 * Memes plafonds que /auth/activer (par adresse, puis global pour les
 * codes bien formes). La 1re activation fixe active_le et expire_le de
 * facon atomique ; les suivantes (autre telephone, donnees effacees) ne
 * les touchent jamais. Apres la date de fin : 403 acces_expire. Une carte
 * convertie par le coach s'active encore (acces normal, sans date de fin).
 */
async function activerDeclic(request, env, cors, ip) {
  const route = "/acces/declic";
  let db;
  try {
    db = await base(env);
  } catch (e) {
    db = null;
  }
  if (!db) return refus(route, 503, "acces-non-configure", cors);
  const maintenant = Date.now();
  const heure = heureUtc(maintenant);
  const raisonIp = await depasse(
    db,
    [{ cle: `act:ip:declic:${(await hachage(ip)).slice(0, 16)}:${heure}`, limite: PLAFONDS.activationParHeure, dureeMs: 2 * 3600000, raison: "trop-de-tentatives" }],
    maintenant
  );
  if (raisonIp) return refus(route, 429, raisonIp, cors);

  const lu = await lireJson(route, request, cors, TAILLE_MAX_AUTH);
  if (lu.reponse) return lu.reponse;
  const code = normaliserCodeDeclic(lu.corps.code);
  const appareil = String(lu.corps.appareil || "");
  if (!code) return refus(route, 400, "code-invalide", cors);
  if (!DECLIC_APPAREIL.test(appareil)) return refus(route, 400, "appareil-invalide", cors);

  const raisonGlobale = await depasse(
    db,
    // Plafond global PROPRE aux cartes : un balayage des codes DÉCLIC ne
    // bloque pas les invitations des clients (et inversement).
    [{ cle: `act:global:declic:${heure}`, limite: PLAFONDS.activationGlobaleParHeure, dureeMs: 2 * 3600000, raison: "trop-de-tentatives" }],
    maintenant
  );
  if (raisonGlobale) return refus(route, 429, raisonGlobale, cors);

  const empreinte = await empreinteDeclic(code);
  const carte = await db
    .prepare("SELECT d.client_id AS client_id, d.activations AS activations, c.libelle AS libelle FROM declic d JOIN clients c ON c.id = d.client_id WHERE d.code_empreinte = ?1 AND d.type = 'declic' AND c.revoque_le IS NULL")
    .bind(empreinte)
    .first();
  if (!carte) return refus(route, 400, "code-invalide", cors);
  // Le code est une carte, pas un abonnement partageable : au-delà de
  // DECLIC_ACTIVATIONS_MAX activations (changement de téléphone, données
  // effacées), il faut écrire à Marien (qui peut recréer une carte).
  if (Number(carte.activations) >= DECLIC_ACTIVATIONS_MAX) return refus(route, 429, "activations-epuisees", cors);
  // Réservation atomique de l'activation (deux requêtes simultanées ne
  // dépassent pas le plafond).
  const place = await db
    .prepare("UPDATE declic SET activations = activations + 1 WHERE client_id = ?1 AND activations < ?2")
    .bind(carte.client_id, DECLIC_ACTIVATIONS_MAX)
    .run();
  if (!place || !place.meta || place.meta.changes !== 1) return refus(route, 429, "activations-epuisees", cors);

  // 1re activation : les dates se fixent une seule fois (course impossible :
  // la mise a jour ne touche la ligne que si active_le est encore vide).
  await db
    .prepare("UPDATE declic SET active_le = ?1, expire_le = ?2 WHERE client_id = ?3 AND active_le IS NULL AND type = 'declic'")
    .bind(maintenant, maintenant + DECLIC_DUREE_MS, carte.client_id)
    .run();
  const ligne = await db.prepare("SELECT * FROM declic WHERE client_id = ?1").bind(carte.client_id).first();
  if (ligne.type === "declic" && !(Number(ligne.expire_le) > maintenant)) {
    await db.prepare("UPDATE declic SET statut = 'expire' WHERE client_id = ?1 AND type = 'declic'").bind(carte.client_id).run();
    return refusExpire(route, cors, { id: carte.client_id });
  }

  // Un seul appareil a la fois : les jetons precedents sont revoques, le
  // telephone d'avant est deconnecte a sa prochaine verification.
  const jeton = aleatoireB64url(32);
  await db.batch([
    db.prepare("UPDATE jetons SET revoque_le = ?1 WHERE client_id = ?2 AND revoque_le IS NULL").bind(maintenant, carte.client_id),
    db.prepare("INSERT INTO jetons (empreinte, client_id, cree_le, revoque_le) VALUES (?1, ?2, ?3, NULL)").bind(await hachage(jeton), carte.client_id, maintenant),
    db.prepare("UPDATE declic SET appareil = ?1 WHERE client_id = ?2").bind(appareil, carte.client_id)
  ]);
  journal(route, 200, null, { id: carte.client_id });
  return reponseJson({ ok: true, jeton, libelle: carte.libelle, ...etatDeclic(ligne, maintenant) }, 200, cors);
}

/**
 * GET /acces/verifier?device=… (jeton en en-tete Authorization) →
 * { ok, valide, type, expires_at, jours_restants, seances }. Le code
 * n'est jamais mis dans l'adresse (elle finit dans les journaux).
 *   401 jeton-invalide : jeton revoque (autre telephone active) ou inconnu ;
 *   403 acces_expire   : date de fin passee ;
 *   409 appareil_remplace : ce telephone n'est plus le dernier active ;
 *   404 pas-declic     : client sans carte (l'application ne demande pas).
 */
async function verifierDeclic(request, url, env, cors) {
  const route = "/acces/verifier";
  const id = await identifier(route, request, env, cors);
  if (id.reponse) return id.reponse;
  const { client, db } = id;
  if (!client || !db) return refus(route, 401, "acces-requis", cors);
  const maintenant = Date.now();
  const ligne = await db.prepare("SELECT * FROM declic WHERE client_id = ?1").bind(client.id).first();
  if (!ligne) return refus(route, 404, "pas-declic", cors, client);
  const appareil = url.searchParams.get("device") || "";
  if (ligne.type === "declic" && ligne.appareil && appareil !== ligne.appareil) {
    return reponseJson({ ok: false, error: "appareil_remplace", valide: false }, 409, cors);
  }
  return reponseJson({ ok: true, ...etatDeclic(ligne, maintenant) }, 200, cors);
}

/** Evenement « alerte_declic_fin » pour le classeur du coach (et son mail). */
function alerteFinDeclic(libelle, ligne, raison, maintenant) {
  const seances = Number(ligne.seances) || 0;
  return evenementPropre(
    {
      type: "alerte_declic_fin",
      niveau: "attention",
      nbJours: Math.floor((maintenant - Number(ligne.active_le)) / MS_JOUR_DECLIC),
      message:
        raison === "8"
          ? `DÉCLIC : programme terminé (${seances}/${DECLIC_SEANCES} séances). Propose-lui un suivi.`
          : `DÉCLIC : J+21 (${seances}/${DECLIC_SEANCES} séances). Fin d'accès dans ${joursRestantsDeclic(ligne.expire_le, maintenant)} jours : propose-lui un suivi.`,
      envoyeLe: new Date(maintenant).toISOString()
    },
    texteCourt(libelle)
  );
}

/**
 * Envoie une alerte de fin une seule fois : la colonne est reservee avant
 * l'envoi, et liberee si le script ne repond pas (la tache planifiee
 * retentera). Rend true si l'alerte est partie maintenant.
 */
async function signalerFinDeclic(env, db, clientId, colonne, raison, maintenant) {
  if (!DECLIC_COLONNES_FIN.includes(colonne)) return false;
  if (!env.COACH_SYNC_URL || !env.COACH_SYNC_SECRET) return false;
  const reserve = await db.prepare(`UPDATE declic SET ${colonne} = ?1 WHERE client_id = ?2 AND ${colonne} IS NULL`).bind(maintenant, clientId).run();
  if (!reserve || !reserve.meta || reserve.meta.changes !== 1) return false;
  const ligne = await db.prepare("SELECT d.*, c.libelle AS libelle FROM declic d JOIN clients c ON c.id = d.client_id WHERE d.client_id = ?1").bind(clientId).first();
  const ok = ligne ? await remettreAuScript(env, alerteFinDeclic(ligne.libelle, ligne, raison, maintenant), maintenant) : false;
  if (!ok) await db.prepare(`UPDATE declic SET ${colonne} = NULL WHERE client_id = ?1`).bind(clientId).run();
  return ok;
}

/** Une seance pointee : au plus une par date ; a la 8e, l'alerte part. */
async function compterSeanceDeclic(env, db, client, date, maintenant) {
  const carte = await db.prepare("SELECT active_le, expire_le, type FROM declic WHERE client_id = ?1").bind(client.id).first();
  if (!carte || carte.type !== "declic" || !carte.active_le) return;
  // Date bornée à la période de la carte (veille de l'activation → demain) :
  // une date inventée ne compte pas.
  const aujourdhui = dateParis(maintenant);
  const debut = dateParis(Number(carte.active_le) - MS_JOUR_DECLIC);
  const demain = dateParis(maintenant + MS_JOUR_DECLIC);
  const jour = DATE_ISO.test(String(date || "")) ? String(date) : aujourdhui;
  if (jour < debut || jour > demain || jour > dateParis(Number(carte.expire_le))) return;
  const deja = await db.prepare("SELECT COUNT(*) AS n FROM declic_seances WHERE client_id = ?1").bind(client.id).first();
  if (Number(deja && deja.n) < DECLIC_SEANCES) {
    await db.prepare("INSERT OR IGNORE INTO declic_seances (client_id, date) VALUES (?1, ?2)").bind(client.id, jour).run();
  }
  const n = await db.prepare("SELECT COUNT(*) AS n FROM declic_seances WHERE client_id = ?1").bind(client.id).first();
  await db.prepare("UPDATE declic SET seances = ?1, derniere_seance = ?2 WHERE client_id = ?3").bind(Math.min(DECLIC_SEANCES, Number(n.n) || 0), jour, client.id).run();
  const ligne = await db.prepare("SELECT seances FROM declic WHERE client_id = ?1").bind(client.id).first();
  if (ligne && Number(ligne.seances) >= DECLIC_SEANCES) await signalerFinDeclic(env, db, client.id, "fin_8_le", "8", maintenant);
}

/**
 * Tache planifiee (toutes les 15 min) : statut « expire » des cartes
 * passees, alerte de fin a J+21, et rattrapage d'une alerte de 8e seance
 * que le script n'aurait pas recue.
 */
async function tacheDeclic(env, maintenant) {
  const db = await base(env);
  if (!db) return { raison: "sans-base" };
  await db.prepare("UPDATE declic SET statut = 'expire' WHERE type = 'declic' AND statut = 'actif' AND expire_le IS NOT NULL AND expire_le <= ?1").bind(maintenant).run();
  const r = await db
    .prepare(
      "SELECT d.client_id AS client_id, d.active_le AS active_le, d.expire_le AS expire_le, d.seances AS seances, d.fin_8_le AS fin_8_le, d.fin_j21_le AS fin_j21_le FROM declic d JOIN clients c ON c.id = d.client_id WHERE d.type = 'declic' AND d.active_le IS NOT NULL AND c.revoque_le IS NULL AND ((d.fin_j21_le IS NULL AND d.active_le <= ?1 AND d.expire_le > ?3) OR (d.fin_8_le IS NULL AND d.seances >= ?2)) LIMIT 50"
    )
    .bind(maintenant - DECLIC_J21_MS, DECLIC_SEANCES, maintenant)
    .all();
  const bilan = { j21: 0, huit: 0 };
  for (const l of r.results || []) {
    // J+21 : seulement si la carte court encore (pas terminée par le coach).
    if (l.fin_j21_le == null && !(Number(l.expire_le) > maintenant)) l.fin_j21_le = -1;
    if (l.fin_8_le == null && Number(l.seances) >= DECLIC_SEANCES && (await signalerFinDeclic(env, db, l.client_id, "fin_8_le", "8", maintenant))) bilan.huit++;
    if (l.fin_j21_le == null && Number(l.active_le) <= maintenant - DECLIC_J21_MS && (await signalerFinDeclic(env, db, l.client_id, "fin_j21_le", "21", maintenant))) bilan.j21++;
  }
  return bilan;
}

/** Routes /admin/declic/* (secret du coach deja verifie). */
async function adminDeclic(chemin, db, corps, maintenant) {
  if (chemin === "/admin/declic/creer") {
    const libelle = String(corps.libelle || "").trim();
    if (!LIBELLE_VALIDE.test(libelle)) return { erreur: "libelle-invalide" };
    const clientId = aleatoireHex(12);
    // Collision d'empreinte improbable (32^6) : on retente quelques fois.
    for (let essai = 0; essai < 5; essai++) {
      const code = nouveauCodeDeclic();
      const empreinte = await empreinteDeclic(normaliserCodeDeclic(code));
      const deja = await db.prepare("SELECT 1 AS x FROM declic WHERE code_empreinte = ?1").bind(empreinte).first();
      if (deja) continue;
      await db.batch([
        db.prepare("INSERT INTO clients (id, libelle, cree_le, revoque_le) VALUES (?1, ?2, ?3, NULL)").bind(clientId, libelle, maintenant),
        db.prepare("INSERT INTO declic (client_id, code_empreinte, type, statut, cree_le) VALUES (?1, ?2, 'declic', 'actif', ?3)").bind(clientId, empreinte, maintenant)
      ]);
      return { client: clientId, libelle, code };
    }
    return { erreur: "code-indisponible", statut: 503 };
  }

  if (chemin === "/admin/declic/liste") {
    const r = await db
      .prepare(
        "SELECT d.client_id AS client, c.libelle AS libelle, d.type AS type, d.cree_le AS cree_le, d.active_le AS active_le, d.expire_le AS expire_le, d.seances AS seances, d.fin_8_le AS fin_8_le, d.fin_j21_le AS fin_j21_le FROM declic d JOIN clients c ON c.id = d.client_id WHERE c.revoque_le IS NULL ORDER BY d.cree_le DESC"
      )
      .all();
    const cartes = (r.results || []).map((l) => ({
      ...l,
      statut: l.type !== "declic" ? "converti" : !l.active_le ? "non-active" : Number(l.expire_le) > maintenant ? "actif" : "expire",
      jours_restants: l.type === "declic" && l.active_le ? joursRestantsDeclic(l.expire_le, maintenant) : null
    }));
    // Ventes Stripe payées dont l'e-mail n'est pas (encore) parti : code
    // visible ici pour que Marien puisse le transmettre lui-même.
    let enAttente = [];
    try {
      // Plus une réservation restée sans carte depuis 10 min (Stripe n'a pas
      // abouti à la renvoyer) : paiement reçu, carte à créer à la main.
      const v = await db
        .prepare(
          "SELECT COALESCE(libelle, 'Paiement reçu, carte non créée') AS libelle, COALESCE(code, 'voir Stripe') AS code, cree_le, essais FROM declic_ventes WHERE remis_le IS NULL AND (code IS NOT NULL OR (client_id IS NULL AND (cree_le < ?1 OR libelle IS NOT NULL))) ORDER BY cree_le"
        )
        .bind(maintenant - 600000)
        .all();
      enAttente = v.results || [];
    } catch (e) {
      enAttente = [];
    }
    return { cartes, ventesEnAttente: enAttente };
  }

  const clientId = String(corps.client || "");
  const ligne = await db.prepare("SELECT d.* FROM declic d JOIN clients c ON c.id = d.client_id WHERE d.client_id = ?1 AND c.revoque_le IS NULL").bind(clientId).first();
  if (!ligne) return { erreur: "carte-inconnue", statut: 404 };

  if (chemin === "/admin/declic/fin") {
    if (ligne.type !== "declic") return { erreur: "deja-convertie" };
    await db.prepare("UPDATE declic SET expire_le = ?1, active_le = COALESCE(active_le, ?1), statut = 'expire' WHERE client_id = ?2").bind(maintenant, clientId).run();
    return { client: clientId, expires_at: new Date(maintenant).toISOString() };
  }

  if (chemin === "/admin/declic/convertir") {
    const type = String(corps.type || "");
    if (!DECLIC_TYPES_CONVERSION.includes(type)) return { erreur: "type-invalide" };
    // Le code de la carte ne sert plus : le client garde son jeton, et
    // personne d'autre (l'acheteur de la carte…) ne peut reprendre la fiche.
    await db.prepare("UPDATE declic SET type = ?1, statut = 'converti', code_empreinte = 'converti:' || client_id WHERE client_id = ?2").bind(type, clientId).run();
    return { client: clientId, type };
  }

  return { erreur: "not-found", statut: 404 };
}

// Acces des tests aux fonctions internes (sans effet en production).
if (typeof globalThis.__COACH_TEST__ === "object" && globalThis.__COACH_TEST__) {
  Object.assign(globalThis.__COACH_TEST__, { validerReservation, parcoursIndicatif, chargeCrm, ipPourCompteur, reponseScriptOk, DELAI_SCRIPT_MS, PLAFONDS, RESERVATION_FV: { ROUTE_RESERVATION_FV, RESA_CHOIX, RESA_PAR_IP_PAR_HEURE, RESA_PAR_JOUR, RESA_ALERTE_JOUR, RESA_DUREE_MIN_MS } });
  Object.assign(globalThis.__COACH_TEST__, { chiffrerWebPush, enTeteVapid, envoyerRappelsDus, envoyerAnnonces, heureParis, abonnementPropre, deB64url, b64url, validerRequeteIa, signerEvenement, validerPseudo, prenomDuLibelle, genererCodeDefi, valeurDefiBornee, nettoyerDefis, DEFIS_LIMITES: { DEFIS_PAR_JOUR, DEFIS_PARTICIPANTS_MAX, DEFIS_ACTIFS_MAX, DEFIS_CONSERVATION_JOURS } });
  Object.assign(globalThis.__COACH_TEST__, { tacheDeclic, normaliserCodeDeclic, DECLIC: { DECLIC_DUREE_MS, DECLIC_J21_MS, DECLIC_SEANCES } });
  Object.assign(globalThis.__COACH_TEST__, { relancerVentesDeclic, signatureStripeValide });
  Object.assign(globalThis.__COACH_TEST__, { normaliserRequetePhoto, adresseImagePexels, PHOTOS: { PHOTOS_PAR_JOUR, PHOTOS_PAR_IP_JOUR, IMAGES_PAR_IP_JOUR }, PLAN_REPAS_PAR_JOUR: PLAFONDS.planRepasParJour, IA_FONCTIONS, IA_JETONS_SORTIE_PAR_FONCTION });
  Object.assign(globalThis.__COACH_TEST__, { alerterInactivite, joursInactivite, niveauInactivite, dateParis, INACTIVITE: { INACTIVITE_ATTENTION_JOURS, INACTIVITE_CRITIQUE_JOURS, PRESENCE_PAR_JOUR: PLAFONDS.presenceParJour } });
  Object.assign(globalThis.__COACH_TEST__, { MIGRATIONS, migrer, reglagesFeuVertServeur, FV_DEBUT_COHORTES });
  Object.assign(globalThis.__COACH_TEST__, {
    nettoyerStatsCommunaute,
    validerTransformationCommunaute,
    contientCoordonnees,
    nettoyerCommunaute,
    passeportPropre,
    missionsPropres,
    semainesPropres,
    urlVideoPropre,
    COMMUNAUTE: { CATEGORIES: COMMUNAUTE_CATEGORIES, FILTRES: COMMUNAUTE_FILTRES, SCORES_MOIS: COMMUNAUTE_SCORES_MOIS, PERIODES: COMMUNAUTE_PERIODES, SIGNALEMENTS_POUR_MASQUER, COMMUNAUTE_APPELS_PAR_MINUTE, COMMUNAUTE_ECRITURES_PAR_JOUR, COMMUNAUTE_SIGNALEMENTS_PAR_JOUR, COMMUNAUTE_BRAVOS_PAR_JOUR, DELAI_TRANSFORMATION_MS }
  });
}

/* ===================================================== VENTE DÉCLIC (STRIPE) */

/**
 * Cartes DÉCLIC vendues par Stripe.
 *
 * Du 5 au 12 décembre 2026, ce webhook créait une carte DÉCLIC (code
 * DECLIC-XXXXXX, 30 jours d'appli) à chaque paiement et l'envoyait par
 * e-mail via le script Google (« vente_declic »).
 *
 * Depuis le 12 décembre 2026 (règle de Marien : seule une formule
 * hebdomadaire donne l'appli ; DÉCLIC = 1 mois d'accès à la PLATEFORME), un
 * nouveau paiement DÉCLIC n'émet plus rien ici : ni carte, ni code, ni
 * e-mail. Le circuit de la plateforme Coach Neiram (coach-neiram-os,
 * /api/hooks/stripe) crée le code CADEAU et envoie le seul e-mail. Le webhook
 * répond 200 pour que Stripe ne renvoie pas l'événement.
 *
 * Ce qui reste :
 *   - les cartes DECLIC-XXXXXX déjà émises restent valables jusqu'à leur
 *     échéance (30 jours après activation) : l'appli leur a été promise ;
 *   - une vente déjà enregistrée dont l'e-mail n'était pas encore parti est
 *     toujours remise par la tâche planifiée (relancerVentesDeclic) ;
 *   - la création manuelle par le coach (/admin/declic/creer) est inchangée.
 *
 * Secret : STRIPE_WEBHOOK_SECRET (Cloudflare). Sans lui : 503. Le Worker
 * n'appelle jamais l'API Stripe.
 */
const ROUTE_STRIPE = "/stripe/webhook";
const STRIPE_TOLERANCE_S = 300;
const TAILLE_MAX_STRIPE = 64 * 1024;
const VENTE_ESSAIS_MAX = 20;
const EMAIL_VALIDE = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>".]{2,24}$/;

/** Vérifie l'en-tête Stripe-Signature (t=…,v1=…) sur le corps brut. */
async function signatureStripeValide(corps, entete, secret, maintenant) {
  if (!entete || !secret) return false;
  const parties = String(entete).split(",").map((x) => x.trim().split("="));
  const t = Number((parties.find(([k]) => k === "t") || [])[1]);
  const v1 = parties.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!Number.isFinite(t) || !v1.length) return false;
  if (Math.abs(maintenant / 1000 - t) > STRIPE_TOLERANCE_S) return false;
  const attendu = await hmacHex(secret, t + "." + corps);
  return v1.some((v) => egaliteConstante(v, attendu));
}

/** Événement pour le script Google (forme fixe, textes plafonnés). */
function evenementVente(v, maintenant) {
  return {
    type: "vente_declic",
    client: texteCourt(v.libelle),
    beneficiaire: texteCourt(v.beneficiaire).slice(0, 80),
    email: EMAIL_VALIDE.test(String(v.email || "")) ? String(v.email) : "",
    code: String(v.code || ""),
    reference: String(v.session || "").slice(-12),
    niveau: "info",
    envoyeLe: new Date(maintenant).toISOString()
  };
}

async function remettreVente(env, db, v, maintenant) {
  const ok = await remettreAuScript(env, evenementVente(v, maintenant), maintenant);
  if (ok) {
    await db.prepare("UPDATE declic_ventes SET remis_le = ?1, code = NULL, email = NULL, beneficiaire = NULL, essais = essais + 1 WHERE session = ?2").bind(maintenant, v.session).run();
  } else {
    await db.prepare("UPDATE declic_ventes SET essais = essais + 1 WHERE session = ?1").bind(v.session).run();
  }
  return ok;
}

async function webhookStripe(request, env, maintenant) {
  const route = ROUTE_STRIPE;
  if (!env.STRIPE_WEBHOOK_SECRET) return refus(route, 503, "stripe-non-configure", {});
  const corps = await request.text();
  if (corps.length > TAILLE_MAX_STRIPE) return refus(route, 413, "trop-gros", {});
  if (!(await signatureStripeValide(corps, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET, maintenant))) {
    return refus(route, 400, "signature-invalide", {});
  }
  let evt;
  try {
    evt = JSON.parse(corps);
  } catch (e) {
    return refus(route, 400, "json-invalide", {});
  }
  const session = evt && evt.data && evt.data.object;
  // Paiement DÉCLIC : traité par la plateforme seule depuis le 12/12/2026
  // (aucune carte d'appli, aucun e-mail d'ici). Tout le reste : ignoré.
  if (session && session.metadata && session.metadata.carte === "declic") {
    journal(route, 200, "declic-circuit-plateforme", null);
    return reponseJson({ ok: true, ignore: true, circuit: "plateforme" }, 200, {});
  }
  return reponseJson({ ok: true, ignore: true }, 200, {});
}

/** Tâche planifiée : ventes payées dont l'e-mail n'est pas encore parti. */
async function relancerVentesDeclic(env, maintenant) {
  const db = await base(env);
  if (!db || !env.COACH_SYNC_URL || !env.COACH_SYNC_SECRET) return { raison: "non-configure" };
  const r = await db
    .prepare("SELECT session, libelle, beneficiaire, email, code FROM declic_ventes WHERE remis_le IS NULL AND code IS NOT NULL AND essais < ?1 ORDER BY cree_le LIMIT 10")
    .bind(VENTE_ESSAIS_MAX)
    .all();
  let remises = 0;
  for (const v of r.results || []) if (await remettreVente(env, db, v, maintenant)) remises++;
  // Essais épuisés : l'e-mail de l'acheteur est effacé (Marien le retrouve
  // dans Stripe) ; le code reste visible dans l'Espace coach (ventes en
  // attente) pour qu'il le transmette lui-même.
  await db.prepare("UPDATE declic_ventes SET email = NULL, beneficiaire = NULL WHERE remis_le IS NULL AND essais >= ?1").bind(VENTE_ESSAIS_MAX).run();
  return { remises, enAttente: (r.results || []).length - remises };
}
