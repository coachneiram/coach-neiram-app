/**
 * « Ma transformation » (Mesures), reprise de l'app Neiram le 24/10/2026 :
 * gras perdu et muscle pris sur 90 jours ou sur l'année, avec les
 * garde-fous de lib/transformation.js. Les mêmes chiffres partent dans le
 * bilan envoyé au coach.
 */

import { useState } from "react";
import { COLORS } from "../tokens.js";
import { fmtDateShort } from "../lib/dates.js";
import { periodes, transformation } from "../lib/transformation.js";
import { TEXTES_TRANSFORMATION as T } from "../lib/textes-performances.js";
import { Card, SectionTitle } from "./primitives.jsx";

const stylePeriodes = { display: "flex", margin: "14px 0", gap: 8, flexWrap: "wrap" };
const styleLigne = { fontSize: 15, color: COLORS.text, lineHeight: 1.5, marginTop: 8 };
const styleNote = { fontSize: 12, color: COLORS.textFaint, lineHeight: 1.45, margin: "8px 0 0" };

export function CarteTransformation({ bodyLogs, profil, date }) {
  const [cle, setCle] = useState("j90");
  const t = transformation({ bodyLogs: bodyLogs || [], profil: profil || {}, ...periodes(date)[cle] });
  return (
    <Card>
      <div data-carte-transformation>
        <SectionTitle tuto="transformations">{T.titre}</SectionTitle>
        <div style={stylePeriodes}>
          {Object.entries(T.periodes).map(([id, label]) => (
            <button key={id} type="button" data-periode-transformation={id} aria-pressed={cle === id} onClick={() => setCle(id)} className={cle === id ? "puce active" : "puce"}>
              {label}
            </button>
          ))}
        </div>
        {!t ? (
          <p style={{ fontSize: 12.5, color: COLORS.textMuted, lineHeight: 1.5, margin: 0 }}>{T.vide}</p>
        ) : (
          <>
            <div style={styleLigne}>{T.poids(t.poids.avant, t.poids.apres)}</div>
            {t.gras && (
              <div data-gras-perdu style={{ ...styleLigne, color: t.gras.perduKg > 0 ? COLORS.good : COLORS.text }}>
                {t.gras.perduKg >= 0 ? T.gras(t.gras) : T.grasPris(t.gras)}
              </div>
            )}
            {t.muscle && (
              <div data-muscle-pris style={{ ...styleLigne, color: t.muscle.prisKg > 0 ? COLORS.good : COLORS.text }}>
                {T.muscle(t.muscle)}
              </div>
            )}
            {((t.gras && t.gras.plafonne) || (t.muscle && t.muscle.plafonne)) && <p style={styleNote}>{T.plafonne}</p>}
            <p style={styleNote}>{T.periode(fmtDateShort(t.debut), fmtDateShort(t.fin), t.jours)}</p>
            <p style={styleNote}>{T.precision}</p>
          </>
        )}
      </div>
    </Card>
  );
}
