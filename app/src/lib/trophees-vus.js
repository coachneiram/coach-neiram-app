/**
 * Trophées à fêter, calculés une seule fois pour la carte « Mes trophées » et
 * pour la ligne d'état de la tuile qui y mène (refonte du 22 décembre 2026) :
 * la carte n'est plus à l'écran, un nouveau trophée doit quand même se voir.
 */

import { compteursTrophees } from "./compteurs-trophees.js";
import { charger, enregistrer } from "./stockage.js";
import { nouveauxTrophees, trophees, vusAvecModeDeVie } from "./trophees.js";

export const CLE_TROPHEES_VUS = "cn_trophees_vus";

export function etatTrophees({ seances, profile, semainesDifficiles, maxisForce, poidsKg, date }) {
  return trophees({
    seances,
    profil: profile,
    semainesDifficiles,
    date,
    compteurs: compteursTrophees({ seances, profil: profile, maxisForce, poidsKg, date })
  });
}

/** Trophées déjà montrés ; au premier calcul, ceux du mode de vie sont marqués vus sans fête. */
export function lireTropheesVus(liste) {
  const v = charger(CLE_TROPHEES_VUS, []);
  const lus = Array.isArray(v) ? v : [];
  const migres = vusAvecModeDeVie(liste, lus);
  if (!migres) return lus;
  enregistrer(CLE_TROPHEES_VUS, migres);
  return migres;
}

export const nombreAFeter = (liste) => nouveauxTrophees(liste, lireTropheesVus(liste)).length;
