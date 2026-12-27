/**
 * Bouton « Effacer toutes mes données » (RGPD, article 17), le même dans les
 * réglages complets et ceux de DÉCLIC.
 *
 * Pas en Feu Vert pour l'instant : l'accueil ne sait pas rouvrir Feu Vert
 * sans nouveau code, et la ligne du tableau de régularité resterait visible
 * de la cohorte. L'aide renvoie au coach.
 */

import { useState } from "react";
import { COLORS } from "../tokens.js";
import { Btn } from "./primitives.jsx";
import { TEXTES_EFFACEMENT as T, effacerServeur, effacerToutesDonnees } from "../lib/effacement.js";

export function EffacerDonnees() {
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState(null);

  const toutEffacer = async () => {
    if (!window.confirm(T.confirmation) || !window.confirm(T.derniere)) return;
    setEnCours(true);
    setMessage(null);
    try {
      const { aReessayer, parLeCoach } = await effacerServeur();
      if ((aReessayer.length || parLeCoach.length) && !window.confirm(T.serveurEnEchec(aReessayer, parLeCoach))) {
        setEnCours(false);
        setMessage(T.annule);
        return;
      }
      effacerToutesDonnees();
      // Tout de suite : l'ecran encore ouvert ne doit rien reecrire.
      window.location.reload();
    } catch (e) {
      setEnCours(false);
      setMessage(T.echec);
    }
  };

  return (
    <div style={{ margin: "20px 0 14px" }} data-effacer-tout>
      <div style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text, marginBottom: 6 }}>{T.titre}</div>
      <p style={{ fontSize: 12.5, color: COLORS.textMuted, lineHeight: 1.5, margin: "0 0 10px" }}>{T.aide}</p>
      <Btn
        variant="ghost"
        disabled={enCours}
        onClick={toutEffacer}
        style={{ width: "100%", color: COLORS.bad, borderColor: `${COLORS.bad}66` }}
      >
        {enCours ? T.enCours : T.titre}
      </Btn>
      {message && (
        <p role="alert" style={{ fontSize: 13, color: COLORS.bad, lineHeight: 1.45, margin: "8px 0 0" }}>
          {message}
        </p>
      )}
    </div>
  );
}
