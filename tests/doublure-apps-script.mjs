/**
 * Doublure des services Google pour executer worker/coach-sync.gs en test.
 *
 * Le script ecrit par en-tetes (il lit la ligne 1, ajoute des colonnes,
 * pose des cases a cocher) : la doublure tient donc un vrai tableau de
 * cellules par onglet, pas seulement une liste d'appendRow.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createContext, runInNewContext } from "node:vm";
import { createHash, createHmac } from "node:crypto";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE_SCRIPT = readFileSync(join(RACINE, "worker", "coach-sync.gs"), "utf8");

function faireFeuille(nom) {
  const cellules = []; // cellules[ligne][colonne], index 0
  // Validations posees (v2.5, colonne Statut) : { ligne, colonne, nl, nc, regle }.
  const validations = [];
  const largeur = () => cellules.reduce((m, l) => Math.max(m, l.length), 0);
  const ecrire = (l, c, v) => {
    while (cellules.length <= l) cellules.push([]);
    cellules[l][c] = v;
  };
  const plage = (l, c, nl = 1, nc = 1) => {
    const p = {
      getValues: () =>
        Array.from({ length: nl }, (_, i) =>
          Array.from({ length: nc }, (_, k) => {
            const v = (cellules[l - 1 + i] || [])[c - 1 + k];
            return v === undefined ? "" : v;
          })
        ),
      setValues: (vals) => {
        vals.forEach((ligne, i) => ligne.forEach((v, k) => ecrire(l - 1 + i, c - 1 + k, v)));
        return p;
      },
      setValue: (v) => {
        ecrire(l - 1, c - 1, v);
        return p;
      },
      clearContent: () => {
        for (let i = 0; i < nl; i++) for (let k = 0; k < nc; k++) ecrire(l - 1 + i, c - 1 + k, "");
        return p;
      },
      setFontWeight: () => p,
      setNumberFormat: () => p,
      insertCheckboxes: () => p,
      setDataValidation: (regle) => {
        validations.push({ ligne: l, colonne: c, nl, nc, regle });
        return p;
      }
    };
    return p;
  };
  const appends = [];
  return {
    nom,
    cellules,
    appends,
    validations,
    getName: () => nom,
    getSheetId: () => 4242,
    // Comme Google Sheets : la ligne disparait, celles du dessous remontent.
    deleteRow: (l) => {
      cellules.splice(l - 1, 1);
    },
    appendRow: (r) => {
      appends.push(r);
      cellules.push([...r]);
    },
    getRange: (l, c, nl, nc) => plage(l, c, nl, nc),
    getLastRow: () => cellules.length,
    getLastColumn: () => largeur(),
    // Comme un onglet neuf de Google Sheets : 1000 lignes au moins.
    getMaxRows: () => Math.max(1000, cellules.length),
    setFrozenRows() {}
  };
}

/**
 * Cree un classeur et un script charges, prets a recevoir plusieurs
 * doPost. `reglages` remplace des variables du script (ex. EXIGER_SECRET)
 * et `proprietes` pre-remplit les proprietes du script (ex. SECRET_SYNC).
 */
export function creerScript({ reglages = {}, proprietes = {}, entetesExistants = null, mailEchoue = false, ecritureProprieteEchoue = null } = {}) {
  const feuilles = new Map();
  const mails = [];
  const props = { ...proprietes };
  const cache = {};
  let uuids = 0;
  const classeur = {
    getSheetByName: (n) => feuilles.get(n) || null,
    insertSheet: (n) => {
      const f = faireFeuille(n);
      feuilles.set(n, f);
      return f;
    },
    getSheets: () => [...feuilles.values()],
    getUrl: () => "https://docs.google.com/spreadsheets/d/CLASSEUR-DE-TEST/edit"
  };
  if (entetesExistants) {
    for (const [nom, entetes] of Object.entries(entetesExistants)) classeur.insertSheet(nom).appendRow(entetes);
  }
  const bac = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => classeur,
      // Regle de validation (liste deroulante), telle que le script la construit.
      newDataValidation: () => {
        const regle = { liste: null, afficherListe: null, invalideAccepte: true };
        const constructeur = {
          requireValueInList: (valeurs, afficher) => {
            regle.liste = [...valeurs];
            regle.afficherListe = afficher;
            return constructeur;
          },
          setAllowInvalid: (v) => {
            regle.invalideAccepte = v;
            return constructeur;
          },
          build: () => ({ ...regle })
        };
        return constructeur;
      },
      getUi: () => {
        throw new Error("pas d'interface en test");
      }
    },
    MailApp: {
      sendEmail: (a, sujet, corps) => {
        // mailEchoue : true (tout refusé) ou fonction (adresse → refusée ?).
        if (typeof mailEchoue === "function" ? mailEchoue(a) : mailEchoue) throw new Error("quota Gmail atteint");
        mails.push({ a, sujet, corps });
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (c) => (c in props ? props[c] : null),
        setProperty: (c, v) => {
          if (ecritureProprieteEchoue && ecritureProprieteEchoue(c)) throw new Error("Service invoked too many times");
          props[c] = String(v);
        },
        deleteProperty: (c) => {
          delete props[c];
        },
        getProperties: () => ({ ...props })
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      formatDate: (d, tz, motif) => (motif === "yyyy-MM-dd" ? d.toISOString().slice(0, 10) : "12:00:00"),
      getUuid: () => "0123abcd-0123-abcd-0123-" + String(++uuids).padStart(12, "0"),
      // Comme Apps Script : un tableau d'octets SIGNES (-128 a 127).
      computeHmacSha256Signature: (valeur, cle, charset) =>
        Array.from(createHmac("sha256", Buffer.from(String(cle), "utf8")).update(Buffer.from(String(valeur), "utf8")).digest(), (o) => (o > 127 ? o - 256 : o)),
      // Comme Apps Script : SHA-256 en tableau d'octets SIGNES.
      computeDigest: (algo, valeur, charset) =>
        Array.from(createHash("sha256").update(Buffer.from(String(valeur), "utf8")).digest(), (o) => (o > 127 ? o - 256 : o)),
      DigestAlgorithm: { SHA_256: "SHA_256" },
      Charset: { UTF_8: "UTF-8" }
    },
    CacheService: {
      getScriptCache: () => ({
        get: (c) => (c in cache ? cache[c] : null),
        put: (c, v) => {
          cache[c] = String(v);
        }
      })
    },
    Session: { getScriptTimeZone: () => "Europe/Paris" },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (t) => ({ contenu: t, setMimeType: () => ({ contenu: t }) })
    },
    Logger: { log() {} },
    console
  };
  const contexte = createContext(bac);
  runInNewContext(SOURCE_SCRIPT, contexte);
  // Le depot garde une adresse d'exemple ; en test, une adresse renseignee.
  // Les tests de logique tournent sans secret exige ; ceux qui portent sur
  // le secret le reactivent explicitement (reglages.EXIGER_SECRET).
  for (const [cle, valeur] of Object.entries({ EMAIL_COACH: "coach@test.fr", EXIGER_SECRET: false, ...reglages })) contexte[cle] = valeur;

  return {
    feuilles,
    mails,
    props,
    cache,
    contexte,
    /** Poste un evenement (objet ou texte brut) et rend la reponse lue. */
    poster(charge) {
      const contenu = typeof charge === "string" ? charge : JSON.stringify(charge);
      contexte.ENTREE = { postData: { contents: contenu } };
      const sortie = runInNewContext("doPost(ENTREE)", contexte);
      return JSON.parse(sortie.contenu);
    },
    /** Lignes d'un onglet sous forme d'objets { en-tete: valeur }. */
    lignes(nom) {
      const f = feuilles.get(nom);
      if (!f) return [];
      const [entetes, ...reste] = f.cellules;
      return reste.map((l) => Object.fromEntries(entetes.map((e, i) => [e, l[i] === undefined ? "" : l[i]])));
    },
    appeler(fonction) {
      return runInNewContext(fonction + "()", contexte);
    }
  };
}
