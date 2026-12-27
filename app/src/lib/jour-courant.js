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

/** Au-dela, une saisie laissee ouverte n'est plus « en cours ». */
export const ABSENCE_LONGUE_MS = 3 * 3600 * 1000;

/**
 * Le jour a montrer au retour. On ne bouge que si l'ecran etait sur le jour
 * d'alors : quelqu'un qui consulte une ancienne date y reste. Une absence
 * courte ne deplace pas non plus une saisie en cours.
 */
export function jourAuRetour({ affiche, jourAvant, jourMaintenant, saisieEnCours = false, absenceMs = 0 }) {
  if (jourMaintenant === jourAvant || affiche !== jourAvant) return affiche;
  if (saisieEnCours && absenceMs < ABSENCE_LONGUE_MS) return affiche;
  return jourMaintenant;
}

/** Appelle `retour({ absenceMs })` chaque fois que l'application revient a l'ecran. */
export function surveillerRetour(retour, { doc = document, fenetre = window, maintenant = Date.now } = {}) {
  let parti = null;
  const surVisibilite = () => {
    if (doc.visibilityState === "hidden") {
      if (parti === null) parti = maintenant();
      return;
    }
    const absenceMs = parti === null ? 0 : maintenant() - parti;
    parti = null;
    retour({ absenceMs });
  };
  doc.addEventListener("visibilitychange", surVisibilite);
  fenetre.addEventListener("pageshow", surVisibilite);
  return () => {
    doc.removeEventListener("visibilitychange", surVisibilite);
    fenetre.removeEventListener("pageshow", surVisibilite);
  };
}

/** Le jour reel, relu a chaque retour : redessine l'ecran quand il a change. */
export function useJourCourant() {
  const [jour, setJour] = useState(todayISO);
  useEffect(() => surveillerRetour(() => setJour(todayISO())), []);
  return jour;
}

/**
 * Comme useState(todayISO()), mais suit le jour au retour.
 * `surChangement` : pour remettre d'accord ce qui depend du jour.
 */
export function useDateDuJour({ saisieEnCours = false, surChangement } = {}) {
  const [date, setDate] = useState(todayISO);
  // Le dernier jour ou la date a ete choisie : « affiche » vaut aujourd'hui si egal.
  const jourVu = useRef(date);
  const etat = useRef();
  etat.current = { date, saisieEnCours, surChangement };
  useEffect(
    () =>
      surveillerRetour(({ absenceMs }) => {
        const { date: affiche, saisieEnCours: enCours, surChangement: prevenir } = etat.current;
        const suivant = jourAuRetour({
          affiche,
          jourAvant: jourVu.current,
          jourMaintenant: todayISO(),
          saisieEnCours: enCours,
          absenceMs
        });
        if (suivant === affiche) return;
        jourVu.current = suivant;
        setDate(suivant);
        prevenir?.(suivant);
      }),
    []
  );
  const choisir = (d) => {
    // Un choix fait apres minuit compte pour le nouveau jour : revenir
    // volontairement a la veille ne doit pas etre annule au retour suivant.
    jourVu.current = todayISO();
    setDate(d);
  };
  return [date, choisir];
}
