/**
 * Séances déjà faites, une ligne chacune (refonte du 22 décembre 2026).
 *
 * Toucher une ligne ouvre le détail : exercices, douleurs, modifier,
 * refaire, supprimer. Avant, tout était étalé : la moitié de la hauteur de
 * l'onglet Séances venait de là.
 */

import { useState } from "react";
import { COLORS } from "../tokens.js";
import { fmtDateShort, num } from "../lib/dates.js";
import { resumeExercice } from "../lib/constructeur-seances.js";
import { resumeActivite, resumeDetails } from "../lib/activites.js";
import { resumeSeance, TEXTES_SEANCES as T } from "../lib/textes-seances.js";
import { TEXTES_SPORTS } from "../lib/textes-sports.js";
import { Btn } from "../ui/primitives.jsx";
import { ChevronDown, Pencil, Plus, Trash2 } from "../ui/icones.jsx";

export function Historique({ seances, routines, onModifier, onRefaire, onSupprimer }) {
  const [ouverte, setOuverte] = useState(null);
  return (
    <div className="liste-seances" data-historique>
      {seances.map((s) => {
        const routine = routines.find((r) => r.id === s.routineId);
        const nom = s.activite
          ? `${s.activite.emoji || ""} ${s.activite.label}`.trim()
          : routine?.name || (s.pointage ? TEXTES_SPORTS.nomSeance(s) : "Séance");
        const deplie = ouverte === s.id;
        return (
          <div key={s.id} data-seance-faite={s.id} className={deplie ? "ligne-seance depliee" : "ligne-seance"}>
            <button type="button" className="ligne-principale" aria-expanded={deplie} onClick={() => setOuverte(deplie ? null : s.id)}>
              <span className="pastille" style={{ background: routine ? routine.color : COLORS.border }} />
              <span className="ligne-textes">
                <span className="ligne-titre">{nom}</span>
                <span className="ligne-detail">
                  {fmtDateShort(s.date)}
                  {s.activite ? "" : resumeSeance(s) ? ` · ${resumeSeance(s)}` : ""}
                </span>
                {s.activite && (
                  <span data-resume-activite className="ligne-detail">
                    {resumeActivite(s.activite)}
                    {resumeDetails(s.activite) ? ` · ${resumeDetails(s.activite)}` : ""}
                  </span>
                )}
              </span>
              <ChevronDown size={18} style={{ color: COLORS.textFaint, transform: deplie ? "rotate(180deg)" : "none" }} />
            </button>
            {deplie && (
              <div className="ligne-contenu">
                {s.exercises?.length > 0 && (
                  <div className="exercices-faits">
                    {s.exercises.map((ex) => (
                      <div key={ex.id}>
                        <span>
                          {(ex.mode || "muscu") === "cardio" ? "🏃 " : ""}
                          {ex.name}
                        </span>
                        <span>{resumeExercice(ex)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {s.rpe && <p className="texte-doux">{T.rpe(s.rpe)}</p>}
                {s.deload && <p className="texte-doux">déload</p>}
                {(s.pains || []).length > 0 && (
                  <p className="texte-doux" style={{ color: COLORS.warn }}>
                    ⚠ {s.pains.map((pn) => `${pn.zone} ${num(pn.level)}/10`).join(", ")}
                  </p>
                )}
                <div className="exo-boutons">
                  <Btn variant="ghost" icon={Pencil} onClick={() => onModifier(s)}>
                    {T.modifierLigne}
                  </Btn>
                  {s.activite && onRefaire && (
                    <Btn variant="ghost" icon={Plus} onClick={() => onRefaire(s)}>
                      {TEXTES_SPORTS.refaire}
                    </Btn>
                  )}
                  <Btn variant="danger" icon={Trash2} onClick={() => onSupprimer(s)}>
                    {T.supprimer}
                  </Btn>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
