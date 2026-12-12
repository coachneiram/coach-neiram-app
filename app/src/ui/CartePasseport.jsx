/**
 * « Mon passeport 4 Gestes » (12 décembre 2026) : résumé lu sur la
 * plateforme Coach Neiram, sans copie locale (lib/passeport-plateforme.js).
 *
 * Affichée seulement si le code plateforme est enregistré sur ce téléphone :
 * sans code, l'appli ne connaît pas la personne côté plateforme.
 * Le détail (fiches, vidéos, priorités, certificats) reste sur la
 * plateforme : un lien y mène.
 */

import { useEffect, useState } from "react";
import { COLORS } from "../tokens.js";
import { todayISO } from "../lib/dates.js";
import { lireCodePlateforme } from "../lib/plateforme.js";
import { LIEN_PASSEPORT, REL_LIEN_EXTERNE, TEXTES_PASSEPORT as T, dateLisible, declarerAutonomie, lirePasseport } from "../lib/passeport-plateforme.js";
import { Btn, Card, SectionTitle } from "./primitives.jsx";

const LIGNE = { fontSize: 13, color: COLORS.text, lineHeight: 1.5, margin: "6px 0 0" };
const DISCRET = { fontSize: 12.5, color: COLORS.textMuted, lineHeight: 1.5, margin: "6px 0 0" };
const PALIER = { fontSize: 18, fontWeight: 700, color: COLORS.gold, margin: "8px 0 0" };
const LIEN = { display: "inline-block", marginTop: 10, fontSize: 12.5, color: COLORS.gold };

export function CartePasseport({ style } = {}) {
  const [code] = useState(() => lireCodePlateforme());
  const [etat, setEtat] = useState({ charge: true });
  const [envoi, setEnvoi] = useState(null);

  useEffect(() => {
    if (!code) return undefined;
    let actif = true;
    lirePasseport({ code }).then((r) => {
      if (actif) setEtat(r.ok ? { passeport: r.passeport } : { message: r.message });
    });
    return () => {
      actif = false;
    };
  }, [code]);

  if (!code) return null;

  const p = etat.passeport;
  const a = p && p.autonome;
  const dejaFait = !!(a && a.autonomieAujourdhui) || (envoi && envoi.ok);

  const declarer = async () => {
    setEnvoi({ enCours: true });
    const r = await declarerAutonomie({ code, jour: todayISO() });
    setEnvoi(r.ok ? { ok: true, deja: r.deja } : { ok: false, message: r.message });
    if (r.ok) {
      const relu = await lirePasseport({ code });
      if (relu.ok) setEtat({ passeport: relu.passeport });
    }
  };

  return (
    <Card style={style}>
      <div data-passeport-plateforme="">
        <SectionTitle>{T.titre}</SectionTitle>
        {etat.charge && <p style={DISCRET}>{T.chargement}</p>}
        {etat.message && <p role="status" style={{ ...DISCRET, color: COLORS.warn }}>{etat.message}</p>}
        {p && (
          <>
            <p style={PALIER} data-passeport-palier={p.palier.n}>{T.palier(p.palier.n, p.palier.total, p.palier.nom)}</p>
            {p.prochainRetest ? (
              <p style={LIGNE}>{T.retest(p.prochainRetest.libelle, dateLisible(p.prochainRetest.du))}</p>
            ) : (
              !p.tests && <p style={DISCRET}>{T.sansTest}</p>
            )}
            {a && (
              <div data-passeport-a90="">
                <p style={{ ...LIGNE, fontWeight: 600, marginTop: 12 }}>{T.a90(Math.min(a.semaine, 12))}</p>
                <p style={LIGNE}>{T.seances(a.seances, a.objectif)}</p>
                <p style={LIGNE}>{T.autonomieSemaine(a.autonomieSemaine)}</p>
                {a.modules.total > 0 && <p style={LIGNE}>{T.modules(a.modules.valides, a.modules.total)}</p>}
                {a.permis && <p style={LIGNE}>{T.permis}</p>}
                <div style={{ marginTop: 10 }}>
                  <Btn onClick={declarer} disabled={dejaFait || (envoi && envoi.enCours)}>
                    {envoi && envoi.enCours ? T.envoi : dejaFait ? T.dejaNote : T.bouton}
                  </Btn>
                </div>
                {envoi && envoi.ok && !envoi.deja && <p role="status" style={{ ...DISCRET, color: COLORS.good }}>{T.note}</p>}
                {envoi && envoi.ok === false && <p role="status" style={{ ...DISCRET, color: COLORS.warn }}>{envoi.message}</p>}
              </div>
            )}
          </>
        )}
        <a href={LIEN_PASSEPORT} target="_blank" rel={REL_LIEN_EXTERNE} style={LIEN}>{T.voirPlateforme} ↗</a>
      </div>
    </Card>
  );
}
