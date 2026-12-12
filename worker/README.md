# Sécurisation de la clé IA et du webhook coach

> **25 novembre 2026 : déploiement automatique.** Le proxy se déploie seul à chaque fusion dans `main` (Cloudflare Workers Builds, répertoire racine `worker`, config `wrangler.toml`). Ne plus recoller le code dans l'éditeur Cloudflare : la fusion suivante écraserait la modification. Un nouveau binding ou un nouveau cron s'ajoute dans `wrangler.toml` ; variables et secrets restent dans le tableau de bord.

> **17 octobre 2026 : codes d'accès clients et synchro signée (v2.2).** La procédure à jour est dans [`SECURITE.md`](SECURITE.md). Elle remplace l'étape « Installer la v2.1 » ci-dessous pour toute nouvelle mise en place. Le reste de ce fichier décrit l'historique.

Ce dossier contient les deux pièces qui mettent les secrets hors du navigateur :

| Fichier | Rôle | Où il vit une fois installé |
|---|---|---|
| `coach-neiram-proxy.js` | Proxy Cloudflare Worker | Cloudflare (gratuit) |
| `coach-sync.gs` | Script de réception v2.1 (la v2 du coach, durcie) | Google Apps Script, attaché au Sheet « Suivi Coaching en ligne » |

---

## Pourquoi

Avant, l'application appelait Google Gemini **directement depuis le navigateur**, avec
une clé saisie par le client, et postait vers le script Google via une adresse écrite
en clair dans un dépôt public. N'importe qui pouvait donc lire la clé, écrire de
fausses lignes dans le Google Sheets, et déclencher des e-mails jusqu'à épuiser le
quota Gmail du coach.

Après, l'application ne connaît plus aucun secret : elle parle au proxy, et c'est le
proxy qui détient la clé Gemini et le mot de passe du script.

**Ce que ça ne fait pas :** l'adresse du proxy reste publique (l'application est une
page publique, sans compte utilisateur). Quelqu'un peut donc encore l'appeler.
L'objectif atteint est de **limiter les dégâts** : données validées et plafonnées,
e-mails plafonnés, secrets inaccessibles.

---

## Installer la v2.1 du script Google (octobre 2026)

Le Worker `coach-neiram-proxy` existe déjà et l'application l'utilise
(`app/src/lib/config.js`). Il reste à installer la v2.1 du script et à poser le
même secret des deux côtés. Compte 15 minutes, sur ordinateur.

**Pourquoi l'ordre compte** : si le script exige le secret avant que Cloudflare
l'envoie, tout est refusé. L'application garde alors les pointages en file (40 au
plus) et les renvoie, mais rien n'arrive dans le Sheet tant que ce n'est pas réglé.
On active donc la vérification en dernier.

### Étape 1 — Remplacer le script

1. Ouvre le Sheet « Suivi Coaching en ligne » → **Extensions** → **Apps Script**.
2. Clique sur `Code.gs`, sélectionne tout, supprime, colle l'intégralité de
   `coach-sync.gs`, puis **Enregistrer** (icône disquette).
3. En haut, dans la liste des fonctions, choisis `migrer` → **Exécuter**. Autorise
   l'accès si Google le demande. Il ajoute les colonnes manquantes à la fin du
   Journal, sans rien décaler.

### Étape 2 — Créer le secret

1. Choisis `genererSecret` → **Exécuter**.
2. Le secret s'affiche dans le **Journal d'exécution**, en bas de l'éditeur (ou
   dans une fenêtre du Sheet). Copie-le. Il est aussi rangé dans **Paramètres du
   projet** (roue dentée) → **Propriétés du script** → `SECRET_SYNC`.
3. Ne le colle nulle part ailleurs que dans Cloudflare (étape 3).

### Étape 3 — Le poser dans Cloudflare

1. `dash.cloudflare.com` → **Workers** → `coach-neiram-proxy` → **Settings** →
   **Variables and Secrets**.
2. `COACH_SYNC_SECRET` (type **Secret**) : colle le secret de l'étape 2. Si la
   variable existe déjà, remplace sa valeur.
3. Vérifie `COACH_SYNC_URL` : ce doit être l'adresse `/exec` du déploiement actif
   (Apps Script → **Déployer** → **Gérer les déploiements**).
4. **Deploy**.

### Étape 4 — Publier la nouvelle version du script

Apps Script → **Déployer** → **Gérer les déploiements** → crayon →
**Version : Nouvelle version** → **Déployer**. L'adresse `/exec` ne change pas.

Contrôles :

- [ ] L'adresse `/exec` ouverte dans un navigateur affiche « Synchro Coach Neiram
      active (v2.1) ».
- [ ] La fonction `verifier` affiche « Secret en place : oui · exigé : non ».
- [ ] La fonction `testerMail` t'envoie un e-mail et écrit une ligne TEST dans
      Journal et Alertes (supprime-les ensuite).

### Étape 5 — Vérifier avec un vrai pointage

Une fois la synchro activée dans l'application, pointe un créneau de test :

- [ ] une ligne apparaît dans l'onglet **Journal**, avec l'heure réelle et le statut
      « tenu » ;
- [ ] l'onglet **Erreurs** reste vide ;
- [ ] la colonne **Brut** ne contient pas le secret.

Si l'un de ces points échoue, ne passe pas à l'étape 6 : tant que `EXIGER_SECRET`
vaut `false`, rien n'est perdu.

### Étape 6 — Verrouiller

La copie du dépôt est livrée avec `var EXIGER_SECRET = true;` (état de la
production depuis le 04/10/2026). Sur une nouvelle installation, mets `false` avant
l'étape 4 et garde-le jusqu'à ce que l'étape 5 soit validée.

Dans `Code.gs`, passe `var EXIGER_SECRET = true;`, enregistre, puis **Nouvelle
version** (comme à l'étape 4). À partir de là, seules les requêtes passées par le
proxy, qui ajoute le secret, sont acceptées.

### Ce que la v2.1 change par rapport à la v2

| v2 (installée jusqu'au 04/10/2026) | v2.1 |
|---|---|
| Aucun secret vérifié | Secret partagé avec le proxy, exigé à l'étape 6 |
| Corps reçu recopié dans « Brut », secret compris | « Brut » nettoyé : jamais le secret |
| Erreur renvoyée comme `{statut: "erreur"}`, que le proxy lisait comme un succès : pointage perdu | `{ok: false}` : l'application garde le pointage et le renvoie |
| Champs attendus (`heure`, `duree`, `statut`) que l'application n'envoie pas : Heure réelle, Durée et Adherence vides | Champs réellement envoyés (`heureReelle`, `dureeMin`, `note`, résumé hebdo) ; Adherence calculé depuis le résumé hebdomadaire |
| Anti-doublon seul : de faux prénoms épuisent le quota Gmail | Plafond de 20 e-mails par jour, 3 par client, en plus de l'anti-doublon |
| Texte commençant par `=` exécuté comme formule | Écrit comme du texte |

---

## Comportement de repli

`PROXY_BASE_URL` vide = l'application se comporte exactement comme avant. C'est le
cas tant que l'étape 4 n'est pas faite, ce qui rend la mise en production de ce
changement sans risque.

Pour l'IA, si le proxy est momentanément injoignable, l'application retombe
automatiquement sur la clé personnelle du client si elle en a une. Les erreurs
métier (quota atteint, clé invalide) ne déclenchent pas ce repli : elles sont
transmises telles quelles.

---

## Tests

`test-worker.mjs` couvre les deux routes du proxy : validation, plafonds, ajout des
secrets côté serveur, transmission des erreurs. Il n'appelle aucun service réel.

`tests/coach-sync-v21.test.mjs` exécute le vrai `coach-sync.gs` sur un classeur
simulé (`tests/doublure-apps-script.mjs`) qui reprend les en-têtes du Sheet du
coach ; `tests/chaine-coach.test.mjs` fait traverser un événement de bout en bout.

```
node worker/test-worker.mjs
node --test tests/coach-sync-v21.test.mjs tests/chaine-coach.test.mjs
```

---

## Revenir en arrière

| Problème | Retour arrière |
|---|---|
| Le proxy pose souci | Remettre `PROXY_BASE_URL = ""` et republier : retour au fonctionnement d'avant |
| Le script refuse tout | Repasser `EXIGER_SECRET` à `false` et publier une nouvelle version |
| La v2.1 pose souci | Recoller la v2 (copie gardée par le coach) et publier une nouvelle version : l'adresse `/exec` ne change pas |
| Retour complet | Le tag `v0-legacy-baseline` marque l'état de production d'avant cette phase |


## Rappels push (rappels même appli fermée) — ajout du 7 octobre 2026

Le Worker envoie le rappel de créneau (1 h avant) et celui du bilan du dimanche même
quand l'application est fermée. Il garde, par téléphone, l'adresse de notification
(anonyme) et l'heure + le texte des rappels des 7 prochains jours. Aucun nom, aucune
donnée de suivi.

Installation dans Cloudflare (une seule fois, environ 15 minutes) :

1. **Workers & Pages → KV → Create namespace** : nom `coach-neiram-push`.
2. **Workers & Pages → coach-neiram-proxy → Settings → Bindings → Add → KV namespace** :
   nom de variable `PUSH_KV`, namespace `coach-neiram-push`. Deploy.
3. **Settings → Triggers → Cron Triggers → Add** : `*/15 * * * *` (toutes les 15 minutes).
4. **Edit code** : recoller `coach-neiram-proxy.js`, puis Deploy.

Aucun secret à copier : les clés VAPID (qui signent les notifications) sont créées par
le Worker à la première demande et gardées dans le KV (clé `vapid`). Les supprimer
oblige chaque client à réactiver l'option.

Vérifier : dans l'application, Réglages → l'option « Recevoir mes rappels même appli
fermée » apparaît (elle reste cachée tant que `PUSH_KV` n'est pas lié). Après
activation, une clé `ab:…` apparaît dans le namespace KV.

Coût : 0 €. Offre gratuite de KV : 100 000 lectures, 1 000 écritures et 1 000 listes par
jour ; la tâche planifiée fait 96 listes par jour et n'écrit que lorsqu'un rappel part.

## Défis entre amis (Team Neiram) — ajout du 24 octobre 2026

Routes `POST /defis/creer`, `/defis/rejoindre`, `/defis/progres`, `/defis/quitter`,
dans `coach-neiram-proxy.js` (section « Défis entre amis »). Rien à configurer :
elles utilisent la liaison `DB` déjà en place, et les tables sont créées toutes
seules à la première requête (`CREATE TABLE IF NOT EXISTS`, aucune table
existante n'est touchée) :

```sql
CREATE TABLE IF NOT EXISTS defis (code TEXT PRIMARY KEY, type TEXT NOT NULL, debut TEXT NOT NULL, fin TEXT NOT NULL, createur TEXT NOT NULL, cree_le INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS defis_participants (code TEXT NOT NULL, client_id TEXT NOT NULL, pseudo TEXT NOT NULL, valeur REAL NOT NULL DEFAULT 0, maj_le INTEGER NOT NULL, PRIMARY KEY (code, client_id));
CREATE INDEX IF NOT EXISTS defis_participants_client ON defis_participants (client_id);
```

- Réservé aux clients du coach : jeton client obligatoire, **même en mode
  « transition »**. Un client révoqué (`/admin/revoquer`) sort de ses défis.
- Publié aux autres participants : le pseudo (filtré) et le total, borné
  (pas ≤ 490 000, séances ≤ 21, minutes ≤ 4 200 sur 7 jours). Rien d'autre.
- Plafonds : 5 défis créés par jour et par client, 30 appels par minute et par
  client, 20 participants par défi, 3 défis en cours par client.
- La tâche planifiée (Cron) efface les défis 60 jours après leur fin.
- Tests : `node --test tests/worker-defis.test.mjs`.

## Communauté « Team Neiram » — ajout du 24 octobre 2026

Classements entre clients du coach, athlète du mois et de l'année, mur des
transformations. Routes `POST /communaute/*` dans `coach-neiram-proxy.js`
(section « Communauté Team Neiram »). Rien à configurer : elles utilisent la
liaison `DB` déjà en place, et les tables sont créées toutes seules à la
première requête (`CREATE TABLE IF NOT EXISTS`, aucune table existante n'est
touchée) :

```sql
CREATE TABLE IF NOT EXISTS communaute_profils (client_id TEXT PRIMARY KEY, pseudo TEXT NOT NULL, pseudo_norme TEXT NOT NULL UNIQUE, stats TEXT NOT NULL DEFAULT '{}', accord_disc INTEGER NOT NULL DEFAULT 0, accord_transfo INTEGER NOT NULL DEFAULT 0, maj_le INTEGER NOT NULL, cree_le INTEGER NOT NULL, masque INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS communaute_scores_mois (mois TEXT NOT NULL, discipline TEXT NOT NULL, client_id TEXT NOT NULL, score REAL NOT NULL, maj_le INTEGER NOT NULL, PRIMARY KEY (mois, discipline, client_id));
CREATE INDEX IF NOT EXISTS communaute_scores_client ON communaute_scores_mois (client_id);
CREATE TABLE IF NOT EXISTS communaute_transformations (id INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT NOT NULL, periode TEXT NOT NULL, jours INTEGER NOT NULL, gras REAL, muscle REAL, texte TEXT NOT NULL, cree_le INTEGER NOT NULL, masque INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS communaute_transformations_date ON communaute_transformations (masque, cree_le);
CREATE TABLE IF NOT EXISTS communaute_bravos (transformation INTEGER NOT NULL, client_id TEXT NOT NULL, le INTEGER NOT NULL, PRIMARY KEY (transformation, client_id));
CREATE TABLE IF NOT EXISTS communaute_signalements (id INTEGER PRIMARY KEY AUTOINCREMENT, cible_type TEXT NOT NULL, cible TEXT NOT NULL, motif TEXT, auteur TEXT NOT NULL, cree_le INTEGER NOT NULL, traite INTEGER NOT NULL DEFAULT 0, UNIQUE (cible_type, cible, auteur));
```

| Route | Rôle |
|---|---|
| `/communaute/etat` | mon profil (pseudo, masqué, accords) ou rien |
| `/communaute/profil` | accord « profil » : créer le profil ou changer de pseudo (`accord: true` exigé) |
| `/communaute/stats` | mes chiffres (filtrés par les accords enregistrés côté serveur) |
| `/communaute/accord` | accord « disciplines » ou « transformation », donné ou retiré (retirer efface) |
| `/communaute/classement` | un classement (régularité, discipline, transformation), filtré par sexe et catégorie |
| `/communaute/athletes-du-mois` | podiums du mois, de l'année, mes titres |
| `/communaute/signaler` | signaler un pseudo ou une transformation |
| `/communaute/transformations/liste`, `/publier`, `/bravo`, `/supprimer` | le mur |
| `/communaute/supprimer` | « Supprimer mon profil de la communauté » : efface tout |
| `/admin/communaute` | modération du coach (`ADMIN_SECRET`), voir plus bas |

- Réservé aux clients du coach : jeton client obligatoire sur toutes les routes,
  **même en mode « transition »**. Un client révoqué (`/admin/revoquer`)
  disparaît des classements et du mur, et ses données communauté sont effacées.
- Trois accords distincts dans l'app, retirables à tout moment : profil (pseudo,
  séances du mois, régularité sur 30 jours), disciplines (performances, sexe et
  catégorie de poids, jamais le poids), transformation (gras perdu en %, muscle
  pris en kg, mur). Le serveur ne garde que ce que l'accord enregistré permet.
- Rien de santé : ni poids, ni mesure. Les exclusions du classement de perte
  (moins de 18 ans, grossesse, allaitement, trouble alimentaire, IMC sous 18,5,
  masse grasse très basse) se calculent sur le téléphone ; le serveur reçoit
  seulement `perte_eligible` (1 ou 0), jamais la raison, et ne la garde pas.
- Bornes : celles de l'app publique (total de force athlétique ≤ 1 300 kg, 5 km ≥ 12:30, gras
  perdu ≤ 13 % en 90 jours, muscle ≤ 3,3 kg en 90 jours…) : au-delà, refusé.
- Plafonds : 30 appels par minute et par client ; 100 écritures (profil,
  chiffres, accords), 10 signalements et 100 « Bravo » par jour et par client ;
  une transformation publiée par semaine ; message de 280 caractères au plus.
- Modération : pseudos et messages filtrés (insultes, liens, e-mails, numéros),
  **masquage automatique à 2 signalements de clients différents**.
- La tâche planifiée (Cron) efface les scores mensuels de plus de deux années
  civiles, les signalements traités et les publications masquées de plus de
  180 jours.
- Tests : `node --test tests/worker-communaute.test.mjs`.

### Modérer depuis l'Espace coach

Le plus simple : la page **Espace coach** (`espace-coach.html` à côté de l'app,
voir `SECURITE.md`, « L'Espace coach »), section « Modération de la
communauté ». Elle appelle les routes ci-dessous avec le secret tapé à
l'ouverture, jamais enregistré.

### Modérer avec `ADMIN_SECRET` (requêtes)

```
POST /admin/communaute   Authorization: Bearer <ADMIN_SECRET>
{ "action": "signalements" }                                  → à traiter, et profils masqués
{ "action": "masquer", "cible": "Pseudo" }                     → masque un profil
{ "action": "afficher", "cible": "Pseudo" }                    → le réaffiche (signalements traités)
{ "action": "masquer-transformation", "cible": "12" }          → masque une publication du mur
{ "action": "afficher-transformation", "cible": "12" }
{ "action": "supprimer-transformation", "cible": "12" }
{ "action": "supprimer-profil", "cible": "Pseudo" }            → efface tout ce que la communauté en garde
```

### Modérer à la main dans D1 (tant que `ADMIN_SECRET` n'est pas réparé)

Cloudflare → **Storage & Databases → D1** → la base liée en `DB` → **Console**.
Remplace `Pseudo` et `12` par les vraies valeurs.

```sql
-- Ce qui a été signalé (pseudo du profil, ou texte de la publication) :
SELECT s.cible_type, COUNT(*) AS nombre, GROUP_CONCAT(COALESCE(s.motif, ''), ' | ') AS motifs,
       COALESCE((SELECT p.pseudo FROM communaute_profils p WHERE s.cible_type = 'profil' AND p.client_id = s.cible),
                (SELECT t.id || ' — ' || t.texte FROM communaute_transformations t WHERE s.cible_type = 'transformation' AND t.id = CAST(s.cible AS INTEGER))) AS apercu
FROM communaute_signalements s WHERE s.traite = 0 GROUP BY s.cible_type, s.cible;

-- Masquer un profil (il disparaît des classements, des podiums et du mur) :
UPDATE communaute_profils SET masque = 1 WHERE pseudo = 'Pseudo';
-- Le réafficher et classer ses signalements :
UPDATE communaute_profils SET masque = 0 WHERE pseudo = 'Pseudo';
UPDATE communaute_signalements SET traite = 1 WHERE cible_type = 'profil' AND cible = (SELECT client_id FROM communaute_profils WHERE pseudo = 'Pseudo');

-- Masquer une publication du mur (son numéro est dans l'aperçu ci-dessus) :
UPDATE communaute_transformations SET masque = 1 WHERE id = 12;
-- La réafficher :
UPDATE communaute_transformations SET masque = 0 WHERE id = 12;
UPDATE communaute_signalements SET traite = 1 WHERE cible_type = 'transformation' AND cible = '12';
```

## Smart Coach : gravité, statut et inactivité — ajout du 25 octobre 2026

Validé par le coach le 25/10/2026. Trois nouvelles alertes, un niveau sur
toutes les alertes, un statut dans l'onglet Alertes.

| Alerte | D'où | Quand | Niveau |
|---|---|---|---|
| `alerte_inactivite` | Worker (tâche planifiée) | aucune saisie depuis 4 à 6 jours / 7 jours et plus (une simple ouverture ne compte pas) | attention / critique |
| `alerte_poids` | appli, à l'enregistrement d'une pesée | moyenne des 7 derniers jours à plus de 2 % des 7 précédents (sauf grossesse ou allaitement) | attention |
| `alerte_poids` | appli | objectif perte, 2 pesées par semaine sur 3 semaines, baisse ≤ 0,2 kg | info |
| `alerte_nutrition` | appli, à l'ouverture (1 fois/jour) | 5 jours ou plus hors cible sur les 7 derniers jours notés (au moins 5) | attention |

Coaching en ligne seulement. Rien ne change en présentiel. Table complète des
niveaux : `app/src/lib/gravite-alertes.js` (copie dans `coach-sync.gs`,
`niveauParDefaut`, vérifiée par `tests/gravite-alertes.test.mjs`).

Ce qui part chez le coach : le libellé du client, une phrase de tendance
(« Poids stable depuis 3 semaines en phase de perte », « Variation de +2,4 % en
une semaine », « Calories hors cible 5 jours sur 7 (moyenne 2 650 kcal pour
2 200) », « Aucune saisie depuis 5 jours »), un nombre de jours et le niveau.
Jamais la liste des pesées, jamais le détail des repas, jamais le motif d'une
exclusion. Grossesse, allaitement, trouble alimentaire, moins de 18 ans : pas
d'alerte de stagnation. Grossesse ou allaitement : pas d'alerte de variation
non plus (un changement de poids y est attendu) ; l'antécédent de trouble
alimentaire garde l'alerte de variation, c'est ce que le coach doit voir
(décisions du coach du 25/10/2026). Le calcul passe par
`app/src/lib/eligibilite-perte.js`, qui ne rend qu'un oui ou un non.

### Worker : présence et inactivité

- `POST /presence` `{ derniereSaisie: "AAAA-MM-JJ" }` : jeton client
  obligatoire, même en mode « transition » ; 6 appels par jour et par client
  au plus (l'appli en envoie un par jour, à l'ouverture). Table créée toute
  seule (`SCHEMA`), aucune table existante modifiée :

  ```sql
  CREATE TABLE IF NOT EXISTS presence (client_id TEXT PRIMARY KEY, vu_le INTEGER NOT NULL, derniere_saisie TEXT, alerte_le INTEGER, niveau TEXT);
  ```

- Tâche planifiée (même Cron `*/15 * * * *`) : entre 8 h et 9 h, heure de
  Paris, une seule fois par jour (dernière exécution gardée dans `compteurs`,
  clé `tache:inactivite`, réservée atomiquement : plus de 20 h d'écart
  exigées). Jours = jours depuis `derniere_saisie` ; `vu_le` (ouverture) ne
  compte pas. Une seule alerte par niveau tant que le client ne saisit rien
  de neuf ; le niveau se remet à zéro quand `derniere_saisie` avance, pas à
  la simple ouverture. Un client qui n'a jamais envoyé de présence (code pas
  activé), qui n'a aucune saisie connue, ou révoqué, n'est jamais alerté.
- L'alerte part à `COACH_SYNC_URL`, signée comme `/coach-sync`. Un téléphone
  ne peut pas en envoyer (`/coach-sync` répond `400 type-reserve`).
- `POST /admin/presence` (`ADMIN_SECRET`) : bloc « Présence » de l'Espace coach.
- Rien à configurer dans Cloudflare : recoller le Worker, Deploy.
- Tests : `node --test tests/worker-presence.test.mjs`.

### Script Google v2.5

Procédure (aussi dans l'en-tête de `coach-sync.gs`) :

1. Extensions > Apps Script : copier l'ancien `Code.gs` dans un fichier
   `sauvegarde-v2.4`, **entièrement commenté**.
2. Coller `coach-sync.gs` dans `Code.gs`, enregistrer. La propriété
   `EMAIL_COACH` (v2.4) est déjà en place.
3. Lancer `migrer()`. **Google redemande une autorisation** : la première
   ligne `/** @OnlyCurrentDoc */` limite le script à ce classeur au lieu de
   tous tes Google Sheets, la portée change donc. Accepter. `migrer()` ajoute
   « Niveau » et « Statut » à la fin de l'onglet Alertes (liste : nouveau, vu,
   traité, ignoré). La colonne E « Traité » ne bouge pas.
4. Gérer les déploiements > crayon du déploiement **actif** > Nouvelle version
   > Déployer (même adresse /exec).
5. `verifier()`, puis `testerMail()` : objet « [Coach] ⚠️ TEST … ».

Mails : seulement attention (« [Coach] ⚠️ … ») et critique (« [Coach] 🔴 … »).
Une alerte info (stagnation, semaine difficile isolée) s'écrit dans l'onglet
sans mail. Plafonds (3 mails par client et par jour, 20 au total) et
anti-doublon (12 h par client et par type) inchangés.

### Dashboard : formules à poser (le classeur n'est pas modifié par le dépôt)

L'onglet Alertes du coach a exactement A:E (Reçu le, Client, Type, Détail,
Traité, confirmé le 25/10/2026) : `migrer()` met donc **Niveau en F** et
**Statut en G**. `verifier()` le montre après la migration. Séparateur `;` (classeur
en français), à poser en ligne 2 puis tirer vers le bas, `Dashboard!A` =
libellé client.

« Alertes non traitées » (remplace la formule actuelle de `Dashboard!D`) : une
ligne compte si son statut est « nouveau » ou « vu », ou, pour les anciennes
lignes sans statut, si « Traité » n'est pas coché. Cocher « Traité » sur une
ligne neuve la sort aussi du compte (pas de double saisie) :

```
=COUNTIFS(Alertes!$B$2:$B;$A2;Alertes!$G$2:$G;"nouveau";Alertes!$E$2:$E;FALSE)+COUNTIFS(Alertes!$B$2:$B;$A2;Alertes!$G$2:$G;"vu";Alertes!$E$2:$E;FALSE)+COUNTIFS(Alertes!$B$2:$B;$A2;Alertes!$G$2:$G;"";Alertes!$E$2:$E;FALSE)
```

« Alerte la plus grave » (nouvelle colonne, par exemple `Dashboard!E`), parmi
les non traitées, critique > attention > info ; vide s'il n'y en a aucune :

```
=IFERROR(LET(n;FILTER(Alertes!$F$2:$F;Alertes!$B$2:$B=$A2;Alertes!$E$2:$E<>TRUE;(Alertes!$G$2:$G="nouveau")+(Alertes!$G$2:$G="vu")+(Alertes!$G$2:$G=""));IFS(COUNTIF(n;"critique")>0;"🔴 critique";COUNTIF(n;"attention")>0;"⚠️ attention";COUNTIF(n;"info")>0;"info";TRUE;""));"")
```

Les anciennes lignes n'ont pas de niveau : elles comptent dans « non
traitées » mais pas dans « la plus grave ». Mise en forme conseillée :
Format > Mise en forme conditionnelle sur la colonne, texte contenant
« critique » en rouge, « attention » en orange.

## Feu Vert (coaching collectif débutants) — ajout du 14 novembre 2026

Cohortes de 12, cycles de 6 semaines (cohorte 1 : lundi 18 janvier 2027).
Mode « Feu Vert » de l'application existante, pas de nouvelle application.
Section « Feu Vert » de `coach-neiram-proxy.js`. **Aucun nouveau secret,
aucune nouvelle liaison** : les routes utilisent la base `DB` et le secret
`ADMIN_SECRET` déjà en place. Les tables se créent seules à la première
requête (aucune table existante n'est touchée) :

```sql
CREATE TABLE IF NOT EXISTS feuvert (client_id TEXT PRIMARY KEY, cohorte TEXT NOT NULL, passeport TEXT NOT NULL DEFAULT '{}', missions TEXT NOT NULL DEFAULT '{}', maj_le INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS feuvert_videos (cohorte TEXT NOT NULL, semaine INTEGER NOT NULL, url TEXT NOT NULL, maj_le INTEGER NOT NULL, PRIMARY KEY (cohorte, semaine));
CREATE TABLE IF NOT EXISTS feuvert_tableau (client_id TEXT PRIMARY KEY, cohorte TEXT NOT NULL, pseudo TEXT NOT NULL, pseudo_norme TEXT NOT NULL, semaines TEXT NOT NULL DEFAULT '{}', maj_le INTEGER NOT NULL, UNIQUE (cohorte, pseudo_norme));
```

| Route | Qui | Rôle |
|---|---|---|
| `/feuvert/etat` | membre (jeton) | **lire** son Passeport (8 gestes rouge/orange/vert + date), ses missions validées, les liens « Ma séance de la semaine, par Marien » de sa cohorte |
| `/feuvert/tableau` | membre (jeton) | `{ accord: true, pseudo, semaines }` publie ses compteurs ; `{ accord: false }` efface sa ligne ; `{}` lit seulement. Rend le tableau de **sa** cohorte : pseudo, compteurs, missions validées, par ordre alphabétique |
| `/admin/feuvert` `liste` | coach | membres inscrits (libellé, cohorte, parcours, Passeport, missions, pseudo) et liens vidéo |
| `/admin/feuvert` `enregistrer` | coach | `{ client, cohorte, parcours?, passeport, missions }` : inscrire un membre, fixer ses états et ses missions validées (`{ "1": { semaine: 2 } }`) |
| `/admin/feuvert` `retirer` | coach | efface Passeport et ligne du tableau |
| `/admin/feuvert` `video` | coach | `{ cohorte, semaine, url }` : lien https de la séance filmée de la semaine (url vide : retiré) |

- **Le Passeport n'est écrit que par le coach** (Espace coach, carte « Feu Vert ·
  Passeports »). Aucune route membre n'écrit dans `feuvert`.
- Jeton client obligatoire, **même en mode « transition »** ; 60 appels par jour
  et par membre.
- Tableau de régularité : seulement les membres qui ont donné leur accord ; la
  cohorte est celle fixée par le coach, jamais celle annoncée par le téléphone ;
  ni libellé ni identifiant renvoyés ; pseudo filtré (même filtre que les défis)
  et unique dans la cohorte. Compteurs bornés : 2 séances, 1 bonus (S4-S6),
  1 check-in par semaine. Les points se calculent dans l'application.
- `/admin/revoquer` efface aussi les données Feu Vert du client.
- Check-in du lundi : par `/coach-sync`, type `checkin_feu_vert` (semaine dans
  `weekKey`, résumé dans `message`, victoire dans `note`, blocage dans `motif`).

### Accès restreint et pré-réglage (25 novembre 2026)

Un membre Feu Vert n'a plus que l'onglet Feu Vert, et son profil se crée
**uniquement** par son code (« J'ai un code Feu Vert » à l'accueil). Le proxy
pré-règle l'application :

- **Migration sans perte**, jouée seule à la première requête (liste
  `MIGRATIONS`, idempotente : colonne cherchée d'abord, « duplicate column »
  ignoré) :
  ```sql
  ALTER TABLE feuvert ADD COLUMN parcours TEXT; -- reprise | basesplus | NULL (pas encore fixé)
  ```
- `/auth/activer` et `/feuvert/etat` renvoient, pour un client inscrit dans
  `feuvert` et seulement le sien : `feuVert: { cohorte, parcours, debut }`.
  `debut` vient de `FV_DEBUT_COHORTES` (cohorte « 1 » → `2027-01-18`) ; cohorte
  inconnue → `null` (l'application garde le 18 janvier 2027). **Nouvelle
  cohorte : ajouter sa date dans `FV_DEBUT_COHORTES`, puis redéployer.**
- `/admin/feuvert` `enregistrer` accepte `parcours` : absent = inchangé,
  `null` ou `""` = retiré (le membre le choisit une fois), sinon `reprise` ou
  `basesplus` (tout le reste : 400 `parcours-invalide`). `liste` le rend.
- Inscrire le membre **avant** de lui envoyer son code : à l'activation, son
  application se règle seule. Inscrit après : il touche « Réessayer ».
- Aucune route membre n'écrit la cohorte ni le parcours.
- `enregistrer` refuse (400 `cohorte-sans-date`) une cohorte absente de
  `FV_DEBUT_COHORTES`.
- **Défense côté serveur** : un client présent dans `feuvert` reçoit 403
  `reserve-coaching-individuel` sur `/ai`, `/defis/*`, `/communaute/*` et sur
  `/coach-sync` pour tout type autre que `pointage` et `checkin_feu_vert`.
  Restent ouverts : `/feuvert/*`, `/presence`, `/push/*`, `/auth/activer`.
  Retiré de Feu Vert (`retirer`) : tout se rouvre.
- Migration en panne (autre chose qu'une colonne déjà là) : journalisée
  (`/migration`), les autres routes répondent, la requête suivante la retente.
  Niveau **info** : une ligne dans le Journal et dans l'onglet Alertes (colonne
  Statut pour pointer les réponses de la journée), **sans mail**.
- Tests : `node --test tests/worker-feu-vert.test.mjs tests/feu-vert.test.mjs` ;
  fumée navigateur : `node scripts-migration/fumee-feu-vert.mjs`.

### Mise en service

1. Fusionner la PR, puis **redéployer le Worker** (coller
   `coach-neiram-proxy.js` dans Cloudflare > Workers > coach-neiram-proxy >
   Edit code > Deploy). Rien à ajouter dans Settings.
2. **Script Google** : coller `coach-sync.gs` dans `Code.gs`, enregistrer, puis
   Gérer les déploiements > crayon du déploiement actif > Nouvelle version >
   Déployer (même adresse /exec). Sans cette étape, les check-ins sont
   refusés par le script (« type-inconnu ») et restent en file sur le
   téléphone, sans être perdus.
3. Espace coach : créer un code d'accès par membre, puis « Inscrire » chaque
   membre dans la cohorte 1 (carte « Feu Vert · Passeports »).

## Réservations Feu Vert (questionnaire de la page publique) — ajout du 15 novembre 2026

Remplace FormSubmit : son éditeur (Devro LABS) ne publie ni la localisation
des serveurs ni les garanties de transfert, alors que le questionnaire
contient une donnée de santé (question 7, contre-indication : oui / non).

Chemin : `coachneiram.github.io/feu-vert.html` → Worker `POST /reservation-feu-vert`
→ script Google (même `COACH_SYNC_URL`, même signature HMAC) → onglet
« Feu Vert – Réservations » du classeur « Suivi Coaching en ligne » + mail
court au coach (prénom, parcours indicatif, lien ; ni coordonnées ni
réponse santé). Cloudflare et Google : Data Privacy Framework UE–États-Unis
et clauses contractuelles types.

- Aucune variable, aucun secret, aucune liaison nouvelle.
- Origine exacte `https://coachneiram.github.io` exigée (indépendante
  d'`ALLOWED_ORIGINS`), corps de 8 Ko au plus, champs connus seulement,
  choix vérifiés contre les listes de la page, consentement obligatoire.
- Anti-spam : champ piège `site_web`, durée de remplissage d'au moins 3 s
  (un robot reçoit `{ ok: true }` mais rien ne part), 5 envois par heure et
  par adresse IP (empreinte tronquée ; une IPv6 compte pour tout son /64).
  Plafond global du jour (17/11/2026) : 500 réservations VALIDES réellement
  transmises au script (requêtes invalides, pièges et échecs exclus), avec une
  ligne `alerte-volume` dans le journal du Worker à la 60e.
- Le script Google n'est réputé avoir reçu la demande que s'il répond un JSON
  `{ ok: true }` (une page HTML en 200 = échec, la page bascule sur son repli),
  et dans les 15 s.
- Le texte libre « salle / matériel » ne part jamais au CRM (classeur seul).
- `idDemande` (17/11/2026, facultatif, `[A-Za-z0-9-]{8,64}`) : identifiant
  généré par la page à l'ouverture du formulaire. Mal formé : 400. Il part au
  script (clé anti-doublon en plus de email + jour, coach-sync.gs v2.7), jamais
  au CRM. **Le proxy qui l'accepte doit être déployé AVANT la version du site
  qui l'envoie** : l'ancien proxy refuse tout champ inconnu (400
  `champ-inconnu`).
- Le Worker ne garde rien des réponses : D1 ne voit que des compteurs.
- Conservation : `purgerReservationsFeuVert()` efface les lignes de plus de
  365 jours, à chaque réservation et chaque jour (déclencheur).
- Si le Worker ou le script répond une erreur, la page ouvre l'email de la
  personne avec ses réponses (repli `mailto:`) : rien n'est perdu.

### Mise en service (Marien, 10 minutes)

1. Script Google : Code.gs actuel copié dans un fichier entièrement
   commenté, `worker/coach-sync.gs` collé dans Code.gs, Enregistrer ;
   Gérer les déploiements > crayon > Nouvelle version > Déployer.
2. Déclencheurs > Ajouter : `purgerReservationsFeuVert`, horaire, Jour.
3. Cloudflare > Workers > coach-neiram-proxy > Edit code : coller
   `worker/coach-neiram-proxy.js`, Deploy.
4. Test : `node --test tests/worker-reservation-feu-vert.test.mjs`, puis un
   vrai envoi depuis la page (voir la PR du site).

## Menu sur mesure et photos des plats — ajout du 20 novembre 2026

Repris de l'app Neiram (PR #76). Deux nouveautés côté Worker, sans nouvelle liaison :

- **`/ai`, fonction `planrepas`** : le « ✨ Menu sur mesure » de l'onglet Repas → Menu. Réponses jusqu'à 8 192 jetons, délai amont de 110 s, **3 menus par jour et par client** (compteur `ia:planrepas:<client>:<jour>`, refus `429 quota-planrepas`), en plus des plafonds IA habituels. L'application n'essaie qu'un modèle pour cette fonction : un appui ne consomme qu'un menu.
- **`GET /photo?q=…` et `GET /photo/img/<id>.<jpeg|png>`** : photos des plats, tirées de la banque d'images libre Pexels. Le téléphone ne contacte jamais Pexels ; seuls quelques mots décrivant le plat y partent. Sans jeton (une balise `<img>` n'en envoie pas), donc des plafonds : 60 recherches par adresse IP (IPv6 regroupée par /64) et 800 au total par jour, 400 images relayées par adresse IP et par jour. Recherches gardées 30 jours dans D1 (table `photos_recherches`, sans donnée personnelle, vidée par la tâche planifiée). Seules des images JPEG, PNG ou WebP sont relayées, avec `X-Content-Type-Options: nosniff`.
- **Secret** : `PEXELS_API_KEY` (Settings → Variables and Secrets → Secret). Sans lui, ou sans base D1, `/photo` répond 503 et l'application affiche le menu sans photo : jamais d'erreur 500.

### Mise en service

> Depuis le 25 novembre 2026, le Worker se déploie seul à la fusion dans `main` : l'étape 2 ci-dessous ne s'applique plus (ne recolle jamais le code à la main).

1. Cloudflare → Workers & Pages → `coach-neiram-proxy` → **Deployments** : note la version active (retour arrière).
2. ~~**Edit code** : remplace tout par `worker/coach-neiram-proxy.js` de `main` → **Deploy**.~~ (obsolète : déploiement automatique)
3. Vérifie dans le navigateur : `https://coach-neiram-proxy.pelissier-marien.workers.dev/photo?q=chicken%20curry` doit répondre `"ok":true` avec une `photo`.
4. Dans l'application : Repas → Menu → « ✨ Menu sur mesure » → « Créer mes 14 repas ».
5. **Retour arrière** : Deployments → version notée à l'étape 1 → **Rollback**.

Tant que le Worker n'est pas déployé, le menu sur mesure affiche « pas encore ouvert sur le serveur de ton coach » et les menus s'affichent sans photo ; tout le reste fonctionne.

## Carte cadeau DÉCLIC — ajout du 4 décembre 2026

Carte à 99 € : 30 jours d'accès à un programme de 8 séances en salle (A/B), à partir de la **1re activation** du code `DECLIC-XXXXXX`. Aucun nouveau secret, aucune nouvelle liaison : table `declic` dans la base D1 existante (créée seule au premier appel), tâche planifiée existante (toutes les 15 min).

- **Le code n'est jamais gardé en clair** : seule son empreinte est en base. Perdu = on en crée un autre.
- **Heure du serveur** : `active_le` et `expire_le` sont fixés à la 1re activation et ne bougent plus (réactivation, autre téléphone, données effacées). Changer la date du téléphone ne change rien.
- **Après la date de fin** : toutes les routes du client répondent `403 acces_expire`. L'application n'affiche plus que l'écran de fin (résumé, texte des 99 €, bouton WhatsApp).
- **Un seul téléphone** : activer le code ailleurs révoque le jeton précédent ; l'ancien téléphone retombe sur l'écran de code à sa prochaine ouverture.
- **Ce que le client DÉCLIC peut envoyer au coach** : seulement ses séances (`type: "declic"`, Journal, Type `declic`, Statut `tenu`). Le compteur de séances est tenu par le Worker (1 par jour, 8 au plus).
- **Alerte `alerte_declic_fin`** (niveau attention → mail « [Coach] … : fin de carte DÉCLIC ») à la 8e séance et à J+21. Anti-doublon du script : 12 h par client et par type ; si les deux tombent le même jour, une seule ligne de mail, deux lignes dans Alertes.
- **Routes** : `POST /acces/declic { code, appareil }`, `GET /acces/verifier?device=…` (jeton en en-tête), et pour le coach `POST /admin/declic/creer | liste | fin | convertir` (pas de prolongation : 30 jours stricts, décision de Marien du 4/12/2026) (secret `ADMIN_SECRET` en en-tête).
- `/admin/revoquer` efface aussi la carte.
- **Un code n'est pas partageable** : 5 activations au plus (1re + changements de téléphone), puis `429 activations-epuisees` (« écris à Marien »). À la **conversion**, le code est invalidé : le client garde son jeton, personne d'autre ne peut reprendre la fiche. Pour qu'un client passe en suivi après sa carte : **convertis d'abord** la carte (Espace coach), puis, s'il n'a plus son téléphone, crée un nouveau code de suivi pour sa fiche ; l'écran de fin l'accepte. Un code de suivi sur une fiche encore DÉCLIC est refusé (`409 carte-non-convertie`) et reste utilisable après la conversion.
- **Ce que voit le client** : deux onglets seulement. Séances (son programme en autonomie, pointage, « Séance X/8 ») et Nutrition (les repères de base et les portions du jour, sans calories ni repas à noter). Ni Journal, ni Repas, ni Sommeil, ni Mesures, ni Tendances.
- **Hors application complète, côté serveur aussi** : un client DÉCLIC est refusé (403) sur `/ai`, `/defis`, `/communaute` et `/presence`.
- **Compteur** : table `declic_seances` (une ligne par jour pointé, dates bornées à la période de la carte) : alterner deux dates ne le gonfle pas.

### Mise en service (Marien, 10 minutes)

1. **Worker** : rien à faire, il se déploie seul à la fusion dans `main`.
2. **Script Google v2.8** : ouvre le projet Apps Script du classeur → remplace tout le code par `worker/coach-sync.gs` → **Déployer → Gérer les déploiements → crayon → Nouvelle version → Déployer** (même URL). Vérifie : l'URL du script dans un navigateur affiche `v2.8`.
3. **Créer une carte** : ouvre l'Espace coach (`espace-coach.html`) → carte « Cartes DÉCLIC » → prénom et initiale → « Créer une carte » → note le code affiché (il n'est montré qu'une fois).
4. **Tester** : sur ton téléphone (navigation privée), accueil → « J'ai une carte DÉCLIC » → code → âge, taille, poids → pointe une séance → elle apparaît dans le Journal du classeur (Type `declic`).
5. **Conversion** : le client démarre un suivi → Espace coach → « Convertir : en ligne » ou « présentiel ». À sa prochaine ouverture, l'application redevient complète, historique gardé.

Créer un code sans l'Espace coach :

```
curl -s -X POST https://coach-neiram-proxy.pelissier-marien.workers.dev/admin/declic/creer \
  -H "Authorization: Bearer $ADMIN_SECRET" -H "Content-Type: application/json" \
  -d '{"libelle":"Julie D."}'
```

Limite assumée : masquer des onglets est un confort d'affichage côté téléphone. La barrière réelle est le serveur (403 après la date de fin, types d'événements filtrés).

## Vente automatique des cartes DÉCLIC (Stripe) — ajout du 5 décembre 2026

> **Mise à jour du 12/12/2026 : un nouveau paiement DÉCLIC n'émet plus de code d'appli.**
> Règle de Marien : seule une formule hebdomadaire donne l'appli ; DÉCLIC (99 €, vendue jusqu'au 15/01/2027) donne **1 mois d'accès à la plateforme** (description du produit Stripe à jour).
> - `POST /stripe/webhook` vérifie toujours la signature, puis répond `200 { ok, ignore, circuit: "plateforme" }` à un paiement DÉCLIC : ni carte, ni fiche, ni vente, ni e-mail `vente_declic`. Stripe ne renvoie donc pas l'événement.
> - Le seul circuit est celui de la plateforme (coach-neiram-os, `/api/hooks/stripe`) : code CADEAU, activation sur la plateforme, niveau DÉCOUVERTE, 30 jours, sans prolongation, sans appli. Un acheteur reçoit donc un seul code et un seul e-mail.
> - **Déjà émis** : les codes DECLIC-XXXXXX restent valables jusqu'à leur échéance (30 jours après activation), l'appli ayant été promise à ces acheteurs. Une vente enregistrée avant le changement dont l'e-mail n'est pas parti est toujours remise par la tâche planifiée (et reste visible dans l'Espace coach).
> - La création manuelle d'une carte par le coach (`/admin/declic/creer`) est inchangée.
> - Déploiement : Workers Builds publie le proxy à la fusion sur `main` (check « Workers Builds: coach-neiram-proxy »). Ensuite, la destination Stripe `we_1UjcgJIPLTK5N0NbBZxBAO7h` peut être supprimée par Marien ; la garder ne crée rien.
> - Tests : `tests/worker-vente-declic.test.mjs`.
>
> Le texte ci-dessous décrit le circuit du 5 au 12 décembre 2026 (historique).


> **Statut au 06/12/2026 : mise en service faite et test de bout en bout réussi** (neiram-business-os#211, décision D-46).
> - Script Google v2.9 déployé ; l'URL /exec affiche « Synchro Coach Neiram active (v2.9) » (relevé par Marien dans son Chrome le 06/12).
> - Destination webhook Stripe `we_1UjcgJIPLTK5N0NbBZxBAO7h` (compte live), avec 2 événements.
> - Secret `STRIPE_WEBHOOK_SECRET` ajouté dans Cloudflare par Marien.
> - Achat test à 0 € (code promo à 100 %, usage unique, désactivé ensuite ; codes promo de nouveau refusés sur le lien) le 06/12 à 11 h 32 :
>   - session `checkout.session.completed` livrée ;
>   - e-mail acheteur avec le code reçu 2 secondes plus tard ;
>   - copie « [Coach] Carte DÉCLIC vendue » reçue.
> - Non vérifié : la ligne dans l'onglet Alertes du classeur.
> - Reste à faire par Marien : révoquer la fiche de test « Test N. » dans l'Espace coach.
> La vente automatique est en vigueur ; la procédure manuelle reste le recours si un e-mail échoue.

Décision de Marien : « tout automatique ». Après un paiement du lien Stripe « carte DÉCLIC » (metadata `carte = declic`), sans intervention :

1. Stripe appelle `POST /stripe/webhook`. Le Worker vérifie la signature (`Stripe-Signature`, 5 min de tolérance) avec le secret **`STRIPE_WEBHOOK_SECRET`**. Sans ce secret : 503, rien n'est créé.
2. Une carte est créée **une seule fois par paiement** (table `declic_ventes`, clé = session Stripe). La fiche porte « Prénom I. » du bénéficiaire. Les 30 jours partent à l'activation, pas à l'achat.
3. L'événement signé `vente_declic` part au script Google (v2.9) :
   - e-mail à l'acheteur : code, lien de l'app, mode d'emploi, conditions de la page de paiement. Il part du compte Gmail du script, et une réponse arrive à l'adresse d'alerte ;
   - copie à Marien ;
   - une ligne dans Alertes, sans code ni e-mail.
4. Script injoignable ou Gmail en panne : la vente attend, la tâche planifiée (15 min) retente, 20 essais au plus. Le code et l'e-mail de l'acheteur ne restent en base que jusqu'à la remise.
5. Pas d'e-mail acheteur valable : Marien reçoit « [URGENT] … code à transmettre ».

Conditions sur le lien de paiement (déjà vraies sur le lien DÉCLIC actuel, à garder si tu le recrées) : metadata `carte = declic`, champ personnalisé de clé `prenombeneficiaire`, prix 99 €. Seules les sessions en **mode réel** à **99 € ou 0 €** (code promo à 100 %) créent une carte. Si le prix change, mettre à jour `MONTANTS_DECLIC` dans le Worker.

Payée à un autre montant (code promo partiel, quantité 2, prix changé) : pas de carte automatique, la vente apparaît aussitôt dans l'Espace coach (« Montant inattendu · voir Stripe ») ; crée la carte à la main si elle est légitime.

Ignorés : le mode test de Stripe, les cartes Élan et Cap 90, les paiements pas encore encaissés (la carte part à `checkout.session.async_payment_succeeded`), tout autre événement. Les **remboursements restent à la main** : Stripe → rembourser, puis Espace coach → révoquer la fiche.

### Mise en service (Marien, 10 minutes, dans cet ordre)

1. **Apps Script, en premier** : colle `worker/coach-sync.gs` (v2.9), puis Gérer les déploiements → crayon → Nouvelle version (même URL). L'URL du script doit afficher `v2.9`.
2. **Stripe → Développeurs → Webhooks → Ajouter une destination**.
   - URL : `https://coach-neiram-proxy.pelissier-marien.workers.dev/stripe/webhook`
   - Événements : `checkout.session.completed` et `checkout.session.async_payment_succeeded`
   - Copie le **secret de signature** (`whsec_…`).
3. **Cloudflare → Workers → coach-neiram-proxy → Settings → Variables and Secrets → Add → Secret**.
   - Nom : `STRIPE_WEBHOOK_SECRET`
   - Valeur : le `whsec_…`
4. **Test** : fais un vrai achat, soit avec un code promo à 100 % (accepté, statut `no_payment_required`), soit en achetant puis en remboursant. **Désactive ensuite le code promo**, sinon il donne des cartes gratuites. Vérifie : l'e-mail avec le code est arrivé à l'adresse saisie au paiement, la copie est arrivée chez toi, et l'Espace coach → « Cartes DÉCLIC » ne montre **aucune** vente en attente. Puis révoque la fiche de test.

Filets de sécurité :
- Si l'e-mail ne peut pas partir à l'acheteur (adresse absente ou refusée, quota Gmail), tu reçois « [URGENT] … code à transmettre » avec le code.
- Si le script est injoignable, l'Espace coach → « Cartes DÉCLIC » affiche les ventes en attente avec leur code (après 20 essais : « plus de nouvel essai : transmets le code toi-même »).
- Si la carte n'a pas pu être créée (base en panne pendant que Stripe renvoie), la vente apparaît au bout de 10 min comme « Paiement reçu, carte non créée · voir Stripe ».

Une fois le test réussi seulement, la page de paiement annonce « code par e-mail juste après le paiement ».

## Accès à l'appli selon la formule et fin d'engagement — ajout du 12 décembre 2026

Règle finale de Marien (12/12/2026) : l'appli est réservée au **suivi hebdomadaire** (Hebdo 3, 6 et 12 mois, AUTONOME 90, CAP 90, CAP 365, Binôme hebdo compris). Toutes les autres offres (Suivi Mensuel, en ligne, ÉLAN, DÉCLIC, BASE 30, Analyse, packs) se suivent sur la plateforme Coach Neiram.

- Colonnes ajoutées automatiquement à `clients` (migration sans perte) : `formule`, `appli_jusqu` (« appli maintenue jusqu'au », pour les clients actuels et un acheteur DÉCLIC à qui l'appli avait été promise), `fin_acces` (dernier jour d'engagement).
- Contrôle à chaque appel (jeton client) : formule sans appli → 403 `formule-plateforme` ; lendemain de `fin_acces` → 403 `suivi-termine`. Formule ou date non renseignée : **aucune coupure**. Les cartes DÉCLIC actives gardent leurs 30 jours.
- Espace coach : pour chaque client, formule, « appli maintenue jusqu'au » et fin d'engagement (`POST /admin/clients/formule`).
- L'appli affiche la carte « Mon passeport 4 Gestes » et le pop-up de fin d'engagement (J-30, J-7, sur le Journal seulement) à partir de la plateforme, avec le code plateforme.
- **Déploiement** : ce Worker ne se publie pas avec GitHub Pages. Après la fusion, Marien recolle `worker/coach-neiram-proxy.js` dans le Worker Cloudflare du proxy (ou `wrangler deploy` depuis `worker/`). Tests : `tests/worker-formule.test.mjs`.

## Code appli créé par la plateforme — ajout du 12 décembre 2026

Quand une formule avec appli (suivi hebdomadaire : Hebdo 3/6/12, AUTONOME 90, CAP 90, CAP 365) est payée ou attribuée sur Coach Neiram OS, la plateforme crée elle-même le client et son code d'invitation, et l'envoie dans l'e-mail de bienvenue. Plus de création à la main.

- **Voie** : liaison de service Worker à Worker, sans secret. Le point d'entrée du déploiement est `worker/entree.js` (`main` de `wrangler.toml`) : il exporte le proxy public inchangé et une entrée nommée `PlateformeEntrypoint`, joignable seulement par la liaison `APPLI` déclarée dans le `wrangler.toml` de coach-neiram-os (même compte Cloudflare). Aucune route HTTP ne mène à ces opérations.
- **Périmètre** : deux opérations seulement. `acces` met à jour la formule et la fin d'accès d'un client que la plateforme a créé (colonne `clients.plateforme_ref`, identifiant du membre de la plateforme) et, sur demande, en crée un avec son code (30 jours, usage unique). `revoquer` révoque ces clients. Elles ne lisent ni ne modifient aucun autre client, jeton, défi, communauté, Feu Vert ou DÉCLIC.
- **Fin d'accès** : l'appli est bloquée le lendemain de `fin_acces` (règle existante) ; la tâche planifiée (toutes les 15 min) révoque ensuite les clients de la plateforme dont la fin est passée (`revoquerFinsPlateforme`). Chaque prolongation payée sur la plateforme repousse `fin_acces`.
- **Ordre de déploiement** : fusionner d'abord ce dépôt (Workers Builds déploie le proxy avec `PlateformeEntrypoint`), puis la plateforme. Sans la liaison, la plateforme garde l'ancien circuit : notification « code appli à créer » au coach.
- Tests : `tests/worker-plateforme-acces.test.mjs`.
