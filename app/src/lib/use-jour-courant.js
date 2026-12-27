/** Les hooks du jour affiche : regles et explications dans jour-courant.js. */

import { useEffect, useRef, useState } from "react";
import { todayISO } from "./dates.js";
import { suiviDuJour, surveillerRetour } from "./jour-courant.js";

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
