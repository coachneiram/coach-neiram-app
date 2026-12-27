/**
 * Le jour affiche suit le jour reel (27 decembre 2026).
 *
 * Un telephone garde l'application ouverte la nuit. Au reveil, le Journal
 * montrait encore la veille : le petit-dejeuner partait sur le jour d'avant,
 * et les photos du lundi dans la semaine precedente.
 *
 * Le changement se fait au RETOUR dans l'application, jamais sous les doigts :
 * a minuit pile, celui qui finit de noter son diner reste sur son diner.
 */

import { useEffect, useRef, useState } from "react";
import { todayISO } from "./dates.js";

/** Au-dela, la saisie gardee est celle d'hier : le jour suit des qu'elle est finie. */
export const ABSENCE_LONGUE_MS = 3 * 3600 * 1000;

/**
 * Le jour affiche, et ce qu'il devient au retour.
 *
 *  - on ne bouge que si l'ecran etait sur le jour d'alors : quelqu'un qui
 *    consulte une ancienne date y reste ;
 *  - une saisie en cours garde TOUJOURS son jour : une seance remplie le soir
 *    et validee le lendemain matin reste la seance du soir ;
 *  - apres une longue absence, le jour suit des que cette saisie est finie,
 *    sinon le petit-dejeuner partirait encore sur la veille.
 */
export function suiviDuJour(jourInitial) {
  // Le dernier jour ou la date a ete choisie : « affiche » vaut aujourd'hui si egal.
  let jourVu = jourInitial;
  let enAttente = false;
  const passerA = (jour) => {
    jourVu = jour;
    enAttente = false;
    return jour;
  };
  return {
    auRetour({ affiche, aujourdhui, saisieEnCours = false, absenceMs = 0 }) {
      if (affiche === aujourdhui) return passerA(aujourdhui);
      if (affiche !== jourVu) return affiche;
      if (!saisieEnCours) return passerA(aujourdhui);
      if (absenceMs >= ABSENCE_LONGUE_MS) enAttente = true;
      return affiche;
    },
    finDeSaisie: ({ affiche, aujourdhui }) => (enAttente ? passerA(aujourdhui) : affiche),
    // Un choix fait apres minuit compte pour le nouveau jour : revenir
    // volontairement a la veille ne doit pas etre annule au retour suivant.
    choisi: (aujourdhui) => void passerA(aujourdhui)
  };
}

/** Appelle `retour({ absenceMs })` chaque fois que l'application revient a l'ecran. */
export function surveillerRetour(retour, { doc = document, fenetre = window, maintenant = Date.now } = {}) {
  let parti = null;
  let sansFocus = null;
  const surVisibilite = () => {
    if (doc.visibilityState === "hidden") {
      if (parti === null) parti = maintenant();
      return;
    }
    const absenceMs = parti === null ? 0 : maintenant() - parti;
    parti = null;
    retour({ absenceMs });
  };
  const surPerteFocus = () => {
    sansFocus = maintenant();
  };
  const surFocus = () => {
    const absenceMs = sansFocus === null ? 0 : maintenant() - sansFocus;
    sansFocus = null;
    if (absenceMs >= ABSENCE_LONGUE_MS) retour({ absenceMs });
  };
  doc.addEventListener("visibilitychange", surVisibilite);
  fenetre.addEventListener("pageshow", surVisibilite);
  // Ordinateur : une fenetre recouverte toute la nuit n'est jamais « hidden ».
  // Une longue perte de focus seulement : fermer une boite de dialogue rend
  // aussi le focus, et ne doit pas changer le jour sous les doigts.
  fenetre.addEventListener("blur", surPerteFocus);
  fenetre.addEventListener("focus", surFocus);
  return () => {
    doc.removeEventListener("visibilitychange", surVisibilite);
    fenetre.removeEventListener("pageshow", surVisibilite);
    fenetre.removeEventListener("blur", surPerteFocus);
    fenetre.removeEventListener("focus", surFocus);
  };
}

/** Redessine l'ecran quand le jour a change pendant l'absence. */
export function useJourCourant() {
  const [, setJour] = useState(todayISO);
  useEffect(() => surveillerRetour(() => setJour(todayISO())), []);
  // Lu a chaque dessin : meme valeur que les todayISO() de l'ecran.
  return todayISO();
}

/**
 * Comme useState(todayISO()), mais suit le jour au retour.
 * `surChangement` : pour remettre d'accord ce qui depend du jour.
 */
export function useDateDuJour({ saisieEnCours = false, surChangement } = {}) {
  const [date, setDate] = useState(todayISO);
  const [suivi] = useState(() => suiviDuJour(date));
  const etat = useRef();
  etat.current = { date, saisieEnCours, surChangement };
  const appliquer = (suivant) => {
    if (suivant === etat.current.date) return;
    setDate(suivant);
    etat.current.surChangement?.(suivant);
  };
  useEffect(
    () =>
      surveillerRetour(({ absenceMs }) => {
        const { date: affiche, saisieEnCours: enCours } = etat.current;
        appliquer(suivi.auRetour({ affiche, aujourdhui: todayISO(), saisieEnCours: enCours, absenceMs }));
      }),
    []
  );
  useEffect(() => {
    if (!saisieEnCours) appliquer(suivi.finDeSaisie({ affiche: etat.current.date, aujourdhui: todayISO() }));
  }, [saisieEnCours]);
  const choisir = (d) => {
    suivi.choisi(todayISO());
    setDate(d);
  };
  return [date, choisir];
}
