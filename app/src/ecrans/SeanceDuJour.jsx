/**
 * « Ta séance du jour » : la première chose visible dans l'onglet Séances.
 *
 * Une séance proposée, un bouton. Toute la décision (programme, rotation,
 * repos, déjà faite) vit dans lib/seance-du-jour.js et y est testée.
 */

import { COLORS, ESPACE, POLICES } from "../tokens.js";
import { fmtDateShort, todayISO } from "../lib/dates.js";
import {
  apercuExercices,
  dureeEstimee,
  exercicesAnnonces,
  seanceDuJour,
  TEXTES_DEBUTANT as T,
  TEXTES_PROGRAMME
} from "../lib/seance-du-jour.js";
import { Btn, Card } from "../ui/primitives.jsx";
import { Dumbbell, Plus } from "../ui/icones.jsx";

const styleSurtitre = {
  fontSize: 13.5,
  fontWeight: 600,
  color: COLORS.textMuted
};

const styleNom = {
  fontFamily: POLICES.titre,
  fontSize: 22,
  fontWeight: 700,
  lineHeight: 1.2,
  color: COLORS.text,
  marginTop: 6,
  display: "flex",
  alignItems: "center",
  gap: 8
};

const styleDetail = { fontSize: 13.5, color: COLORS.textMuted, lineHeight: 1.5, margin: "8px 0 0" };

const pastille = (couleur) => ({ width: 12, height: 12, borderRadius: 4, background: couleur, flexShrink: 0 });

export function SeanceDuJour({ routines, sessions, plan, onDemarrer, onCreer, onVoirSeances, onPrendreProgramme }) {
  const jour = seanceDuJour(routines, sessions, plan, todayISO());

  if (jour.etat === "vide") {
    return (
      <Card style={{ marginBottom: ESPACE.entreCartes, borderColor: COLORS.gold }}>
        <div style={styleSurtitre}>{T.titre}</div>
        <p style={{ ...styleDetail, color: COLORS.text, fontSize: 14 }}>{T.vide}</p>
        <Btn icon={Dumbbell} style={{ width: "100%", marginTop: 16, minHeight: 52 }} onClick={onPrendreProgramme}>
          {TEXTES_PROGRAMME.prendre}
        </Btn>
        <p style={{ ...styleDetail, fontSize: 13 }}>{TEXTES_PROGRAMME.detail}</p>
        <Btn variant="ghost" icon={Plus} style={{ width: "100%", marginTop: 10 }} onClick={onCreer}>
          {TEXTES_PROGRAMME.creerMienne}
        </Btn>
      </Card>
    );
  }

  if (jour.etat === "faite") {
    return (
      <Card style={{ marginBottom: ESPACE.entreCartes }}>
        <div style={{ ...styleSurtitre, color: COLORS.good }}>{T.faite}</div>
        {jour.routine && (
          <div style={styleNom}>
            <span style={pastille(jour.routine.color)} />
            {jour.routine.name}
          </div>
        )}
        <p style={styleDetail}>{T.faiteDetail}</p>
        <Btn variant="ghost" style={{ width: "100%", marginTop: 10 }} onClick={onVoirSeances}>
          {T.autre}
        </Btn>
      </Card>
    );
  }

  if (jour.etat === "repos") {
    const { routine, jour: nomJour } = jour.prochaine;
    return (
      <Card style={{ marginBottom: ESPACE.entreCartes }}>
        <div style={styleSurtitre}>{T.repos}</div>
        <p style={styleDetail}>
          {`${T.prochaine} : ${nomJour} — ${routine.name}`}
        </p>
        {jour.aRattraper && (
          <div data-rattrapage style={{ marginTop: 12 }}>
            <div style={{ ...styleSurtitre, color: COLORS.warn }}>{T.rattraper}</div>
            <p style={styleDetail}>{T.rattraperDetail(jour.aRattraper.routine.name, jour.aRattraper.jour)}</p>
            <Btn
              icon={Dumbbell}
              style={{ width: "100%", marginTop: 10 }}
              onClick={() => onDemarrer(jour.aRattraper.routine, jour.aRattraper.date)}
            >
              {T.rattraperBouton}
            </Btn>
          </div>
        )}
        <Btn variant="ghost" style={{ width: "100%", marginTop: 10 }} onClick={onVoirSeances}>
          {T.quandMeme}
        </Btn>
      </Card>
    );
  }

  // « prevue » ou « rotation » : toute la carte demarre la seance.
  const { routine, derniere } = jour;
  const apercu = apercuExercices(exercicesAnnonces(routine, sessions));
  const duree = dureeEstimee(routine);
  return (
    <Card
      style={{ marginBottom: ESPACE.entreCartes, borderColor: COLORS.gold, cursor: "pointer" }}
      onClick={() => onDemarrer(routine)}
    >
      <div style={styleSurtitre}>{jour.etat === "prevue" ? T.prevue : T.rotation}</div>
      <div style={styleNom}>
        <span style={pastille(routine.color)} />
        {routine.name}
        {duree && (
          <span data-duree-estimee style={{ marginLeft: "auto", flexShrink: 0, fontSize: 13, fontWeight: 600, color: COLORS.textMuted }}>
            {T.duree(duree)}
          </span>
        )}
      </div>
      {apercu && <p style={styleDetail}>{apercu}</p>}
      <p style={{ ...styleDetail, fontSize: 13 }}>
        {derniere ? `${T.derniereFois} : ${fmtDateShort(derniere)}` : T.jamaisFaite}
      </p>
      <Btn
        icon={Dumbbell}
        style={{ width: "100%", marginTop: 16, minHeight: 52, fontSize: 16 }}
        onClick={(e) => {
          e.stopPropagation();
          onDemarrer(routine);
        }}
      >
        {T.demarrer}
      </Btn>
    </Card>
  );
}
