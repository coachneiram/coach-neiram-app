/**
 * Pop-up de fin d'engagement dans l'appli (12 décembre 2026) : J-30 et J-7,
 * contenu calculé par la plateforme (/api/app/passeport). Monté seulement sur
 * l'écran Journal : jamais pendant une séance. Fermable ; il revient à
 * l'étape suivante tant que rien n'est choisi.
 */

import { useEffect, useState } from "react";
import { COLORS } from "../tokens.js";
import { lireCodePlateforme } from "../lib/plateforme.js";
import { REL_LIEN_EXTERNE, TEXTES_PASSEPORT as T, choisirFin, lirePasseport } from "../lib/passeport-plateforme.js";
import { Btn, Modal } from "./primitives.jsx";

const TEXTE = { fontSize: 13.5, color: COLORS.text, lineHeight: 1.5, margin: "0 0 10px" };
const LIGNES = { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 };

export function PopupEngagement({ actif }) {
  const [code] = useState(() => lireCodePlateforme());
  const [rn, setRn] = useState(null);
  const [vue, setVue] = useState(null);
  const [info, setInfo] = useState("");

  useEffect(() => {
    if (!code || !actif) return undefined;
    let vivant = true;
    lirePasseport({ code }).then((r) => {
      if (vivant && r.ok && r.passeport.renouvellement) setRn(r.passeport.renouvellement);
    });
    return () => {
      vivant = false;
    };
  }, [code, actif]);

  if (!code || !actif || !rn) return null;
  const fermer = async () => {
    setRn(null);
    await choisirFin({ code, choix: "fermer" });
  };
  const choisir = async (choix, extra = {}, message = "") => {
    const r = await choisirFin({ code, choix, ...extra });
    if (r.ok) {
      setInfo(message);
      setTimeout(() => setRn(null), 1800);
    } else setInfo(r.message);
  };

  return (
    <Modal open onClose={fermer} title={rn.titre}>
      <div data-popup-engagement="">
        {info && <p role="status" style={TEXTE}>{info}</p>}
        {!info && vue === "prolonger" && (
          <>
            <p style={TEXTE}>{T.finOptions}</p>
            {rn.options.map((o) => (
              <div key={o.formule} style={{ ...TEXTE, borderTop: `1px solid ${COLORS.border}`, paddingTop: 8 }}>
                <b>{o.nom}</b> · {o.prix}
                <div style={LIGNES}>
                  {o.lien ? (
                    <a href={o.lien} target="_blank" rel={REL_LIEN_EXTERNE} onClick={() => choisirFin({ code, choix: "prolonger", formule: o.formule })} style={{ color: COLORS.gold }}>
                      {T.finPayer}
                    </a>
                  ) : (
                    <Btn variant="ghost" onClick={() => choisir("coach", { formule: o.formule }, T.finDemandeOk)}>{T.finDemanderLien}</Btn>
                  )}
                </div>
              </div>
            ))}
            <Btn variant="ghost" onClick={() => setVue(null)}>{T.finRetour}</Btn>
          </>
        )}
        {!info && vue === "arreter" && (
          <>
            <p style={TEXTE}>{rn.messageArret}</p>
            {rn.optionLegere && <p style={{ ...TEXTE, fontSize: 12.5, color: COLORS.textMuted }}>{rn.optionLegere}</p>}
            <div style={LIGNES}>
              <Btn onClick={() => choisir("arreter", { confirme: true }, T.finArretOk)}>{T.finConfirmer}</Btn>
              <Btn variant="ghost" onClick={() => setVue(null)}>{T.finRetour}</Btn>
            </div>
          </>
        )}
        {!info && !vue && (
          <div style={LIGNES}>
            <Btn onClick={() => setVue("prolonger")}>{T.finProlonger}</Btn>
            <Btn variant="ghost" onClick={() => setVue("arreter")}>{T.finArreter}</Btn>
            <Btn variant="ghost" onClick={() => choisir("coach", {}, T.finCoachOk)}>{T.finCoach}</Btn>
          </div>
        )}
      </div>
    </Modal>
  );
}
