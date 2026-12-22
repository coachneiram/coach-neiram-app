/**
 * « Mon bilan de la semaine », directement sur l'ecran Suivi.
 *
 * 22 decembre 2026 : la refonte l'avait mis dans une sous-page, avec un
 * second bouton du meme nom, et il disparaissait en debut de semaine faute
 * de donnees. Des clientes ne pouvaient plus envoyer leur bilan. Ici : un
 * seul geste, et la semaine passee reste envoyable (semainesDuBilan).
 */

import { useState } from "react";
import { COLORS } from "../tokens.js";
import { fmtDateShort } from "../lib/dates.js";
import { TEXTES_PLATEFORME as T, semainesDuBilan } from "../lib/plateforme.js";
import { BilanPlateforme } from "./BilanPlateforme.jsx";
import { Share } from "./icones.jsx";
import { Btn, Card, SectionTitle } from "./primitives.jsx";

const styleTexte = { fontSize: 14, color: COLORS.textMuted, lineHeight: 1.5, margin: "6px 0 0" };

export function CarteBilanSemaine({ date, courante, precedente, onConstruire, onEnvoye, onReglages, onPartager }) {
  const [cle, setCle] = useState(null);
  // La semaine affichee reste la meme apres l'envoi : sa confirmation aussi.
  const semaines = semainesDuBilan({ date, courante, precedente, gardee: cle });
  const s = semaines.find((x) => x.weekKey === cle) || semaines[0];

  return (
    <Card data-carte-bilan>
      <SectionTitle>{T.titreCarte}</SectionTitle>
      {!s ? (
        <p style={styleTexte}>{T.sansDonnees}</p>
      ) : (
        <>
          {semaines.length > 1 && (
            <div role="group" aria-label={T.choixSemaine} style={{ display: "flex", gap: 8, margin: "14px 0 0" }}>
              {semaines.map((x) => (
                <button
                  key={x.weekKey}
                  type="button"
                  aria-pressed={x === s}
                  data-semaine-bilan={x.weekKey}
                  onClick={() => setCle(x.weekKey)}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: 10,
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: `1px solid ${x === s ? COLORS.gold : COLORS.border}`,
                    background: "transparent",
                    color: x === s ? COLORS.gold : COLORS.textMuted
                  }}
                >
                  {x === courante ? T.cetteSemaine : T.semaineDerniere}
                </button>
              ))}
            </div>
          )}
          <p data-periode-bilan style={{ ...styleTexte, margin: "12px 0 16px" }}>
            {T.periode(s === courante ? T.cetteSemaine : T.semaineDerniere, fmtDateShort(s.start), fmtDateShort(s.end))}
          </p>
          <BilanPlateforme
            cleSemaine={s.weekKey}
            construire={() => onConstruire(s)}
            onEnvoye={() => {
              setCle(s.weekKey);
              onEnvoye(s);
            }}
            onReglages={onReglages}
          />
          <Btn variant="ghost" icon={Share} onClick={() => onPartager(s)} style={{ width: "100%", marginTop: 12 }}>
            {T.partagerFichier}
          </Btn>
        </>
      )}
    </Card>
  );
}
