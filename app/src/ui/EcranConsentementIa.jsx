/**
 * Ecran d'accord avant le premier envoi a l'IA (lib/consentement.js).
 * Il dit ce qui part, a qui, pour combien de temps, et laisse refuser.
 */

import { useEffect, useState } from "react";
import { COLORS } from "../tokens.js";
import { Btn, Modal } from "../ui/primitives.jsx";
import { repondreAccord, surDemandeAccord, TEXTES_ACCORD as T } from "../lib/consentement.js";

/** Choix des photos du corps, partage avec les Reglages. */
export function CasePhotosCorps({ coche, onChange }) {
  return (
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", minHeight: 44, cursor: "pointer" }}>
      <input
        data-photos-corps
        type="checkbox"
        checked={coche}
        onChange={(e) => onChange(e.target.checked)}
        style={{ width: 20, height: 20, flexShrink: 0, accentColor: COLORS.gold }}
      />
      <span>
        <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: COLORS.text }}>{T.photosCorps}</span>
        <span style={{ display: "block", fontSize: 12.5, lineHeight: 1.5, color: COLORS.textMuted }}>{T.photosCorpsAide}</span>
      </span>
    </label>
  );
}

export function EcranConsentementIa() {
  const [ouvert, setOuvert] = useState(false);
  // Jamais cochee d'avance, a chaque ouverture : joindre une photo du corps se choisit.
  const [photosCorps, setPhotosCorps] = useState(false);
  useEffect(
    () =>
      surDemandeAccord(() => {
        setPhotosCorps(false);
        setOuvert(true);
      }),
    []
  );
  const reponse = (accepte) => {
    setOuvert(false);
    repondreAccord(accepte, photosCorps);
  };
  return (
    <Modal open={ouvert} onClose={() => reponse(false)} title={T.titre}>
      <div data-ecran-consentement style={{ fontSize: 13, lineHeight: 1.55, color: COLORS.text }}>
        <p style={{ marginTop: 0 }}>{T.intro}</p>
        <ul style={{ paddingLeft: 18, margin: "0 0 10px", color: COLORS.textMuted }}>
          {T.envoye.map((t) => (
            <li key={t} style={{ marginBottom: 4 }}>
              {t}
            </li>
          ))}
        </ul>
        <p style={{ color: COLORS.textMuted }}>
          {T.conditions}
        </p>
        <CasePhotosCorps coche={photosCorps} onChange={setPhotosCorps} />
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <Btn variant="ghost" onClick={() => reponse(false)} style={{ flex: 1 }}>
            {T.refuser}
          </Btn>
          <Btn onClick={() => reponse(true)} style={{ flex: 1 }}>
            {T.accepter}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}
