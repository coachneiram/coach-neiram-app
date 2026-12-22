/**
 * Un exercice de la séance en cours (refonte du 22 décembre 2026).
 *
 * En salle, on regarde un exercice à la fois : replié, il tient sur une
 * ligne (nom et avancement) ; ouvert, il montre en grand la série à faire,
 * et rien d'autre à régler. Changer de technique, compter en secondes,
 * calculer les disques : dans « Options ».
 *
 * Les décisions (quel exercice ouvrir, quelle série valider) vivent dans
 * lib/seance-en-cours.js.
 */

import { useState } from "react";
import { COLORS } from "../tokens.js";
import { fmtDateShort, num } from "../lib/dates.js";
import { CARDIO_FIELD_DEFS, DEFAULT_CARDIO_FIELDS } from "../lib/catalogues.js";
import {
  CHOIX_TYPE_SERIE,
  chargeBackoff,
  FAMILLES_TECHNIQUE,
  GROUPES_SUPERSET,
  paliersDegressifs,
  TECHNIQUES_SERIE,
  techniqueParId
} from "../lib/constructeur-seances.js";
import { CHAMP_RPE } from "../lib/force.js";
import { exerciceTermine, phraseCharge, TEXTES_GUIDE } from "../lib/guide-seance.js";
import { TEXTES_DEBUTANT } from "../lib/seance-du-jour.js";
import { etatExercice, groupeEnchaine, pasDe, serieAValider, TEXTES_SEANCE } from "../lib/seance-en-cours.js";
import { aDesSeries, garderCharge, resumeDerniereFois, seriesDe, TEXTES_SERIES } from "../lib/series.js";
import { ChoixRepos } from "../ui/ChoixRepos.jsx";
import { BoutonMouvement } from "../ui/FicheExercice.jsx";
import { Coche } from "../ui/icones-seances.jsx";
import { ChevronDown } from "../ui/icones.jsx";
import { OutilsBarre } from "../ui/OutilsBarre.jsx";
import { ChampDecimal, LienTuto, STYLE_LIEN_TUTO_PETIT, STYLE_LIGNE_TUTO } from "../ui/primitives.jsx";
import { CalculCharge } from "./CalculCharge.jsx";

const champCompact = {
  width: "100%",
  minHeight: 44,
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  padding: "8px 8px",
  color: COLORS.text,
  fontFamily: "inherit",
  fontSize: 14,
  outline: "none"
};
const styleEtiquette = { fontSize: 12.5, color: COLORS.textMuted, marginBottom: 4 };
const styleNoteTechnique = { fontSize: 12.5, color: COLORS.textMuted, margin: "6px 0 0", lineHeight: 1.45 };
const styleLigneUnite = { display: "flex", alignItems: "center", marginBottom: 8, gap: 8 };

/** Grande valeur avec − et + : se règle au pouce, sans clavier. */
function Reglage({ libelle, pas, valeur, repere, onChange, children }) {
  const depart = num(String(valeur ?? "").replace(",", ".")) || (valeur ? 0 : num(repere));
  const ajuster = (sens) => onChange(String(Math.max(0, Math.round((depart + sens * pas) * 100) / 100)));
  return (
    <div className="reglage">
      <span className="reglage-libelle">{libelle}</span>
      <div className="reglage-ligne">
        <button type="button" aria-label={TEXTES_SEANCE.moins(libelle)} onClick={() => ajuster(-1)}>
          −
        </button>
        {children}
        <button type="button" aria-label={TEXTES_SEANCE.plus(libelle)} onClick={() => ajuster(1)}>
          +
        </button>
      </div>
    </div>
  );
}

export function ExerciceEnCours({
  ex,
  i,
  total,
  ouvert,
  onOuvrir,
  modifier,
  modifierSerie,
  cocherSerie,
  ajouterSerie,
  retirerSerie,
  retirer,
  remplacer,
  changerTechnique,
  precedent,
  maxisForce,
  onVoir,
  avecRpe,
  onRpe
}) {
  const [options, setOptions] = useState(false);
  const mode = ex.mode || "muscu";
  const nom = String(ex.name || "").trim();
  // Un exercice ouvert sans nom garde son champ tant qu'il reste ouvert :
  // sans cela, la première lettre tapée remplacerait le champ par un titre.
  const [saisieNom, setSaisieNom] = useState(!nom);
  if (!ouvert && saisieNom !== !nom) setSaisieNom(!nom);

  const termine = exerciceTermine(ex);
  const groupe = groupeEnchaine(ex);

  if (!ouvert) {
    return (
      <div data-exercice={i} data-termine={termine ? "oui" : undefined} className="exo exo-replie">
        <button type="button" data-ouvrir-exercice={i} aria-label={TEXTES_SEANCE.ouvrir(nom || TEXTES_SEANCE.sansNom)} onClick={onOuvrir}>
          <span className={termine ? "exo-rang fait" : "exo-rang"}>{termine ? <Coche size={16} /> : i + 1}</span>
          <span className="exo-resume">
            <span className="exo-resume-nom">{nom || TEXTES_SEANCE.sansNom}</span>
            <span className="exo-resume-etat">
              {etatExercice(ex)}
              {groupe ? ` · ${TEXTES_SEANCE.groupe(ex.supersetGroupe || GROUPES_SUPERSET[0])}` : ""}
            </span>
          </span>
          <ChevronDown size={18} />
        </button>
      </div>
    );
  }

  const champsCardio = mode === "cardio" ? (ex.fields?.length ? ex.fields : DEFAULT_CARDIO_FIELDS) : [];
  const sug = ex.suggested;
  const series = aDesSeries(ex) ? seriesDe(ex) : [];
  const seriesPrecedentes = precedent ? seriesDe(precedent.exercice) : [];
  const resumePrecedent = precedent ? resumeDerniereFois(precedent.exercice) : "";
  const avecCharge = mode !== "pdc" && mode !== "warmup";
  const secondes = (ex.repUnit || "reps") === "sec";
  const courante = serieAValider(ex);
  // La difficulté série par série n'encombre pas un débutant : elle
  // apparaît s'il la demande, s'il s'en est déjà servi, ou en force.
  const rpeVisible = avecRpe || mode === "powerlifting" || [...series, ...seriesPrecedentes].some((x) => String(x.rpe ?? "").trim());
  const chargeMax = series.reduce((m, x) => Math.max(m, num(String(x.weight || "").replace(",", "."))), 0) || ex.weight;

  const champs = (serie, k) => {
    const avant = seriesPrecedentes[k] || {};
    return {
      charge: avecCharge && (
        <ChampDecimal
          aria-label="Charge (kg)"
          step="0.5"
          placeholder={avant.weight ? String(avant.weight) : ""}
          value={serie.weight ?? ""}
          onChange={(e) => modifierSerie(k, { weight: e.target.value })}
        />
      ),
      reps: (
        <input
          type="number"
          inputMode="numeric"
          aria-label={secondes ? TEXTES_SEANCE.secondes : TEXTES_SEANCE.repetitions}
          placeholder={avant.reps ? String(avant.reps) : ""}
          value={serie.reps ?? ""}
          onChange={(e) => modifierSerie(k, { reps: e.target.value })}
        />
      ),
      rpe: rpeVisible && (
        <ChampDecimal {...CHAMP_RPE} aria-label={TEXTES_SEANCE.rpe} value={serie.rpe ?? ""} onChange={(e) => modifierSerie(k, { rpe: e.target.value })} />
      ),
      avant
    };
  };

  const boutonFait = (serie, k) => (
    <button type="button" aria-label={TEXTES_SERIES.ariaFait} aria-pressed={!!serie.fait} onClick={() => cocherSerie(k)} className="serie-coche">
      <Coche size={20} />
    </button>
  );

  return (
    <div data-exercice={i} data-ouvert="" data-termine={termine ? "oui" : undefined} className="exo exo-ouvert">
      <div className="exo-entete">
        <span>{TEXTES_GUIDE.exercice(i + 1, total)}</span>
        {termine && (
          <span data-exercice-termine className="exo-termine">
            {TEXTES_GUIDE.termine}
          </span>
        )}
      </div>

      {saisieNom ? (
        <input
          placeholder="Exercice"
          value={ex.name}
          onChange={(e) => modifier({ name: e.target.value })}
          style={{ ...champCompact, fontSize: 17, minHeight: 48 }}
        />
      ) : (
        <h4 className="exo-nom">{nom}</h4>
      )}
      {String(ex.consigne || "").trim() && (
        <p data-consigne className="exo-consigne">
          {`💬 ${ex.consigne}`}
        </p>
      )}
      {resumePrecedent && (
        <p data-derniere-fois className="exo-derniere">
          {`${TEXTES_SERIES.derniereFois} (${fmtDateShort(precedent.date)}) : ${resumePrecedent}`}
        </p>
      )}
      {!saisieNom && <BoutonMouvement nom={nom} onVoir={onVoir} style={{ marginTop: 12 }} />}

      {sug && (
        <div data-charge-proposee className="exo-charge">
          <span style={{ color: sug.delta > 0 ? COLORS.good : sug.delta < 0 ? COLORS.warn : COLORS.textMuted }}>{phraseCharge(sug, ex.weight)}</span>
          {num(sug.from) > 0 && num(sug.from) !== num(ex.weight) && (
            <button type="button" onClick={() => modifier(garderCharge(ex))} className="bouton-discret">
              {TEXTES_GUIDE.garder(sug.from)}
            </button>
          )}
        </div>
      )}

      {mode === "cardio" ? (
        <div className="exo-cardio">
          {champsCardio.map((f) => (
            <label key={f}>
              <span style={styleEtiquette}>{CARDIO_FIELD_DEFS[f].label}</span>
              <ChampDecimal
                step="0.5"
                placeholder={CARDIO_FIELD_DEFS[f].ph}
                value={ex[f] ?? ""}
                onChange={(e) => modifier({ [f]: e.target.value === "" ? null : parseFloat(e.target.value) })}
                className="champ-serie"
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          <div className="exo-series">
            {series.map((serie, k) => {
              const c = champs(serie, k);
              if (k === courante) {
                return (
                  <div key={k} data-rang-serie={k} data-serie-courante="" className="serie-courante">
                    <div className="serie-titre">
                      <span>{TEXTES_SEANCE.serieSur(k + 1, series.length)}</span>
                      {boutonFait(serie, k)}
                    </div>
                    <div className="serie-reglages">
                      {avecCharge && (
                        <Reglage libelle={TEXTES_SEANCE.charge} pas={pasDe("charge")} valeur={serie.weight} repere={c.avant.weight} onChange={(v) => modifierSerie(k, { weight: v })}>
                          {c.charge}
                        </Reglage>
                      )}
                      <Reglage
                        libelle={secondes ? TEXTES_SEANCE.secondes : TEXTES_SEANCE.repetitions}
                        pas={pasDe(secondes ? "secondes" : "reps")}
                        valeur={serie.reps}
                        repere={c.avant.reps}
                        onChange={(v) => modifierSerie(k, { reps: v })}
                      >
                        {c.reps}
                      </Reglage>
                    </div>
                    {rpeVisible && (
                      <label className="serie-rpe">
                        <span>{TEXTES_SEANCE.rpe}</span>
                        {c.rpe}
                      </label>
                    )}
                  </div>
                );
              }
              return (
                <div key={k} data-rang-serie={k} className={serie.fait ? "serie serie-faite" : "serie"}>
                  <span className="serie-rang">{k + 1}</span>
                  {avecCharge && (
                    <label className="serie-champ">
                      {c.charge}
                      <span aria-hidden="true">kg</span>
                    </label>
                  )}
                  <label className="serie-champ">
                    {c.reps}
                    <span aria-hidden="true">{secondes ? "s" : "reps"}</span>
                  </label>
                  {rpeVisible && (
                    <label className="serie-champ">
                      {c.rpe}
                      <span aria-hidden="true">/10</span>
                    </label>
                  )}
                  {boutonFait(serie, k)}
                </div>
              );
            })}
          </div>
          <div className="exo-boutons">
            <button type="button" onClick={ajouterSerie} className="bouton-discret">
              {TEXTES_SERIES.ajouter}
            </button>
            {series.length > 1 && (
              <button type="button" onClick={retirerSerie} className="bouton-discret">
                {TEXTES_SERIES.retirer}
              </button>
            )}
          </div>
        </>
      )}

      <button type="button" aria-expanded={options} onClick={() => setOptions(!options)} className="lien-options">
        {options ? TEXTES_DEBUTANT.masquerOptions : TEXTES_DEBUTANT.options}
      </button>
      {!options && ex.technique && (
        <p data-technique-posee style={{ ...styleNoteTechnique, marginTop: 0 }}>
          {groupe ? TEXTES_SEANCE.enchaine(ex.supersetGroupe || GROUPES_SUPERSET[0]) : TEXTES_SEANCE.technique(techniqueParId(ex.technique)?.label || ex.technique)}
          {ex.technique === "degressive" && paliersDegressifs(ex.weight, ex.degressivePaliers, ex.degressiveBaissePct).length > 0
            ? ` : ${paliersDegressifs(ex.weight, ex.degressivePaliers, ex.degressiveBaissePct).map((kg) => String(kg).replace(".", ",") + " kg").join(" puis ")}`
            : ""}
        </p>
      )}
      {options && (
        <div className="exo-options">
          <div className="exo-boutons">
            {nom && (
              <button type="button" data-remplacer-exercice onClick={remplacer} aria-label={TEXTES_GUIDE.ariaRemplacer(nom)} className="bouton-discret">
                {TEXTES_GUIDE.remplacer}
              </button>
            )}
            <button type="button" onClick={retirer} aria-label={TEXTES_GUIDE.ariaRetirer} className="bouton-discret danger">
              {TEXTES_SEANCE.retirer}
            </button>
          </div>
          {!saisieNom && (
            <label>
              <span style={styleEtiquette}>{TEXTES_SEANCE.renommer}</span>
              <input placeholder="Exercice" value={ex.name} onChange={(e) => modifier({ name: e.target.value })} style={champCompact} />
            </label>
          )}
          {mode !== "cardio" && (
            <div>
              <span style={{ ...styleEtiquette, display: "flex", alignItems: "center", gap: 8 }}>
                {TEXTES_SERIES.repos}
                <LienTuto id="minuteur-repos" style={STYLE_LIEN_TUTO_PETIT} />
              </span>
              <ChoixRepos ex={ex} onChange={modifier} largeur="100%" />
            </div>
          )}
          {mode !== "cardio" && avecCharge && <OutilsBarre charge={chargeMax} />}
          {mode !== "cardio" && !rpeVisible && (
            <button type="button" onClick={onRpe} className="bouton-discret">
              {TEXTES_SEANCE.noterRpe}
            </button>
          )}
          {mode !== "cardio" && <p style={{ ...styleNoteTechnique, margin: 0 }}>{TEXTES_GUIDE.rpe}</p>}
          <div>
            {mode !== "cardio" && (
              <label style={styleLigneUnite}>
                <span style={{ ...styleEtiquette, marginBottom: 0 }}>{TEXTES_GUIDE.compterEn}</span>
                <select
                  aria-label={TEXTES_GUIDE.compterEn}
                  value={(ex.repUnit || "reps") === "sec" ? "sec" : "reps"}
                  onChange={(e) => modifier({ repUnit: e.target.value })}
                  style={{ ...champCompact, padding: "8px 4px", flex: 1 }}
                >
                  <option value="reps">{TEXTES_GUIDE.enReps}</option>
                  <option value="sec">{TEXTES_GUIDE.enSecondes}</option>
                </select>
              </label>
            )}
            <select
              value={mode}
              onChange={(e) => modifier({ mode: e.target.value })}
              style={{ ...champCompact, padding: "8px 4px", width: "100%" }}
            >
              <option value="muscu">Muscu</option>
              <option value="pdc">PDC</option>
              <option value="cardio">Cardio</option>
              <option value="warmup">Warm-up</option>
              {/* Force proposee a tous (coach, 3 octobre 2026) : elle
                  n'apparaissait qu'avec l'objectif « performance ». */}
              <option value="powerlifting">Force</option>
            </select>
            {mode === "powerlifting" && (
              <div style={{ marginTop: 8 }}>
                <div style={styleEtiquette}>Type de série</div>
                <select
                  value={ex.setType || ""}
                  onChange={(e) => modifier({ setType: e.target.value || undefined })}
                  style={{ ...champCompact, padding: "8px 4px", width: "100%" }}
                >
                  {CHOIX_TYPE_SERIE.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {/* Rebranche le 22 octobre 2026 (index.html, PowerliftingFields) :
                les maxis de « Force athletique » servent de nouveau a
                calculer la charge. Sans restriction dans l'app coach. */}
            {mode === "powerlifting" && (
              <div style={{ marginTop: 8 }}>
                <CalculCharge
                  ex={ex}
                  maxis={maxisForce}
                  onModifier={modifier}
                  champ={champCompact}
                  etiquette={styleEtiquette}
                />
              </div>
            )}
        {/* TEXTE-NOUVEAU
            Superset et dégressive n'existaient nulle part dans
            l'application : ils ne pouvaient s'écrire que dans les
            notes libres de la séance, donc rien n'en remontait au
            coach ni d'une semaine sur l'autre. Ces libellés sont
            nouveaux par construction, aucun n'a d'équivalent dans
            index.html.
        */}
        {mode !== "cardio" && (
          <div style={{ marginTop: 8 }}>
            <div style={{ ...styleEtiquette, ...STYLE_LIGNE_TUTO }}>
              Technique <LienTuto id="techniques-serie" style={STYLE_LIEN_TUTO_PETIT} />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <select
                value={ex.technique || ""}
                onChange={(e) => changerTechnique(e.target.value)}
                style={{ ...champCompact, padding: "8px 4px", flex: 1, minWidth: 130 }}
              >
                <option value="">Série classique</option>
                {FAMILLES_TECHNIQUE.map((f) => (
                  <optgroup key={f.id} label={f.label}>
                    {TECHNIQUES_SERIE.filter((t) => t.famille === f.id).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>

              {(techniqueParId(ex.technique)?.params || []).map((r) =>
                r.type === "choix" ? (
                  <select
                    key={r.cle}
                    aria-label={r.label}
                    value={ex.techniqueParams?.[r.cle] ?? r.defaut}
                    onChange={(e) => modifier({ techniqueParams: { ...ex.techniqueParams, [r.cle]: e.target.value } })}
                    style={{ ...champCompact, padding: "8px 4px", width: 120, flexShrink: 0 }}
                  >
                    {r.options.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                ) : (
                  <label key={r.cle} style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
                    <span style={{ ...styleEtiquette, marginBottom: 2 }}>{r.label}</span>
                    <input
                      type={r.type === "texte" ? "text" : "number"}
                      data-param-technique={r.cle}
                      min={r.min}
                      max={r.max}
                      step={r.pas || 1}
                      placeholder={String(r.defaut)}
                      value={ex.techniqueParams?.[r.cle] ?? ""}
                      onChange={(e) => modifier({ techniqueParams: { ...ex.techniqueParams, [r.cle]: e.target.value } })}
                      style={{ ...champCompact, width: r.type === "texte" ? 84 : 70, textAlign: "center" }}
                    />
                  </label>
                )
              )}

              {["superset", "triset", "circuit"].includes(ex.technique) && (
                <select
                  aria-label="Groupe de superset"
                  value={ex.supersetGroupe || GROUPES_SUPERSET[0]}
                  onChange={(e) => modifier({ supersetGroupe: e.target.value })}
                  style={{ ...champCompact, padding: "8px 4px", width: 96, flexShrink: 0 }}
                >
                  {GROUPES_SUPERSET.map((g) => (
                    <option key={g} value={g}>
                      Groupe {g}
                    </option>
                  ))}
                </select>
              )}

              {ex.technique === "degressive" && (
                <>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    aria-label="Nombre de baisses"
                    placeholder="2"
                    value={ex.degressivePaliers ?? ""}
                    onChange={(e) => modifier({ degressivePaliers: e.target.value })}
                    style={{ ...champCompact, width: 62, flexShrink: 0, textAlign: "center" }}
                  />
                  <input
                    type="number"
                    min="5"
                    max="90"
                    step="5"
                    aria-label="Baisse de charge en pourcentage"
                    placeholder="20"
                    value={ex.degressiveBaissePct ?? ""}
                    onChange={(e) => modifier({ degressiveBaissePct: e.target.value })}
                    style={{ ...champCompact, width: 70, flexShrink: 0, textAlign: "center" }}
                  />
                  <span style={{ fontSize: 12, color: COLORS.textFaint, flexShrink: 0 }}>
                    baisses de %
                  </span>
                </>
              )}
            </div>

            {["superset", "triset", "circuit"].includes(ex.technique) && (
              <p style={styleNoteTechnique}>
                Enchaîné sans repos avec les autres exercices marqués groupe{" "}
                {ex.supersetGroupe || GROUPES_SUPERSET[0]}.
              </p>
            )}

            {ex.technique === "top-set" && chargeBackoff(ex.weight, ex.techniqueParams?.baissePct) && (
              <p style={styleNoteTechnique}>
                Back-off : {ex.techniqueParams?.backoff || "?"} séries à{" "}
                {chargeBackoff(ex.weight, ex.techniqueParams?.baissePct)} kg.
              </p>
            )}

            {techniqueParId(ex.technique) && (
              <details data-preuve-technique={ex.technique} style={{ marginTop: 4 }}>
                <summary style={{ ...styleNoteTechnique, cursor: "pointer", margin: 0 }}>
                  {techniqueParId(ex.technique).description}
                </summary>
                <p style={styleNoteTechnique}>Preuves : {techniqueParId(ex.technique).preuve}</p>
              </details>
            )}

            {ex.technique === "degressive" &&
              (paliersDegressifs(ex.weight, ex.degressivePaliers, ex.degressiveBaissePct).length ? (
                <p style={styleNoteTechnique}>
                  Après la série :{" "}
                  {paliersDegressifs(ex.weight, ex.degressivePaliers, ex.degressiveBaissePct)
                    .map((kg) => kg + " kg")
                    .join(" puis ")}
                  , sans repos.
                </p>
              ) : (
                <p style={styleNoteTechnique}>
                  Saisis la charge de départ pour voir les charges de chaque baisse.
                </p>
              ))}
          </div>
        )}
        {/* FIN-TEXTE-NOUVEAU */}
          </div>
        </div>
      )}
    </div>
  );
}
