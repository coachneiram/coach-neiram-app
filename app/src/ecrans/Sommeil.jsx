/**
 * Ecran Sommeil.
 *
 * Portage fidele de SommeilTab (index.html, ligne 2813) : la logique de
 * calcul est dans lib/sommeil.js pour etre testable.
 *
 * Complete le 24/10/2026 (repris de l'app Neiram, demande du coach) :
 * conseils revus d'apres les preuves, respiration guidee, regularite du
 * lever, bibliotheque des preuves et « Quand en parler a un medecin ».
 */

import { COLORS } from "../tokens.js";
import { fmtDateShort, fmtWeekShort, round, todayISO } from "../lib/dates.js";
import { conseilsSommeil, conseilsStress, dureeDeSommeil, moyennes7Jours, notesDeStress, nuitsEnregistrees, signauxAlerte } from "../lib/sommeil.js";
import { Card, EmptyState, Field, ScaleField, SectionTitle, TextArea, TextInput } from "../ui/primitives.jsx";
import { BookOpen, Moon, Star } from "../ui/icones.jsx";
import { AlertTriangle, Calendar, Wind } from "../ui/icones-refonte.jsx";
import { ChiffresCles } from "../ui/ChiffresCles.jsx";
import { Repli, TuilesSousPages } from "../ui/SousPage.jsx";
import { fmtNombre } from "../lib/explorateur.js";
import { TEXTES_SOMMEIL_STRESS as TS } from "../lib/sommeil-preuves.js";
import { TEXTES_SOMMEIL as T } from "../lib/textes-ecrans.js";
import { AlertesSommeilStress, BibliothequePreuves, RegulariteSommeil, RespirationGuidee } from "../ui/SommeilStressPreuves.jsx";
import { enLigne } from "../lib/semaine.js";

function ListeConseils({ conseils }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {conseils.slice(0, 3).map((t, i) => (
        <div key={i} style={{ display: "flex", gap: 10 }}>
          <span aria-hidden="true" style={{ color: COLORS.textFaint, lineHeight: 1.55 }}>•</span>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: COLORS.text }}>{t}</span>
        </div>
      ))}
    </div>
  );
}

/**
 * La nuit qui vient de se terminer : memes champs que le Journal (coucher,
 * lever, duree calculee, qualite, remarque), pour la meme journee. Chaque
 * reponse est enregistree tout de suite, comme dans le Journal.
 */
function NuitDuJour({ formApi }) {
  const date = todayISO();
  const nuit = formApi.items.find((f) => f.date === date) || {};
  const majHeure = (champ) => (e) => {
    const valeur = e.target.value || null;
    const coucher = champ === "bedTime" ? valeur : nuit.bedTime;
    const lever = champ === "wakeTime" ? valeur : nuit.wakeTime;
    formApi.upsert(date, { [champ]: valeur, sleepHours: dureeDeSommeil(coucher, lever) });
  };
  return (
    <section data-saisie-nuit>
      <h2 className="titre-groupe" style={{ marginBottom: 14 }}>
        {T.question}
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 12 }}>
        <Field label="Coucher">
          <TextInput type="time" value={nuit.bedTime ?? ""} onChange={majHeure("bedTime")} />
        </Field>
        <Field label="Lever">
          <TextInput type="time" value={nuit.wakeTime ?? ""} onChange={majHeure("wakeTime")} />
        </Field>
      </div>
      {nuit.sleepHours != null && (
        <p data-duree-nuit style={{ fontSize: 15, fontWeight: 600, color: COLORS.text, margin: "0 0 16px" }}>
          {T.duree(fmtNombre(nuit.sleepHours, 2))}
        </p>
      )}
      <ScaleField label={T.qualite} max={5} value={nuit.sleepQuality} onChange={(v) => formApi.upsert(date, { sleepQuality: v })} />
      <Repli titre={T.note} detail={nuit.sleepNote || T.noteExemple} attribut="note-nuit">
        <TextArea
          rows={2}
          aria-label={T.note}
          placeholder={T.noteExemple}
          value={nuit.sleepNote ?? ""}
          onChange={(e) => formApi.upsert(date, { sleepNote: e.target.value || null })}
        />
      </Repli>
    </section>
  );
}

export function Sommeil({ formApi, profile }) {
  const nuits = nuitsEnregistrees(formApi.items);
  const { heures, qualite, stress } = moyennes7Jours(formApi.items);
  const objectif = profile.targetSleepHours || 8;
  const conseilsNuit = conseilsSommeil({ heures, qualite }, objectif);
  const conseilsDetente = conseilsStress(stress);
  const notes = notesDeStress(formApi.items);
  const sousObjectif = heures != null && heures < objectif - 0.5;
  const signaux = signauxAlerte(formApi.items);
  const enAlerte = signaux.nuitsDifficiles || signaux.stressDurable;
  const alertes = <AlertesSommeilStress entrees={formApi.items} coachPrevenu={enLigne(profile)} />;

  return (
    <div className="pile" data-sommeil>
      <NuitDuJour formApi={formApi} />

      <Card>
        <SectionTitle>{T.moyenne}</SectionTitle>
        <div style={{ marginTop: 16 }}>
          <ChiffresCles
            chiffres={[
              { id: "heures", valeur: heures ? fmtNombre(heures, 1) : "—", unite: "h", libelle: T.objectif(fmtNombre(objectif, 1)) },
              { id: "qualite", valeur: qualite ? fmtNombre(qualite, 1) : "—", unite: "/ 5", libelle: T.qualiteMoyenne },
              { id: "stress", valeur: stress != null ? fmtNombre(stress, 1) : "—", unite: "/ 10", libelle: T.stress }
            ]}
          />
        </div>
        {sousObjectif && (
          <p style={{ fontSize: 14, color: COLORS.warn, margin: "16px 0 0", lineHeight: 1.5 }}>
            {T.manque(fmtNombre(round(objectif - heures, 1), 1))}
          </p>
        )}
      </Card>

      {/* Un signal d'alerte passe avant les conseils : jamais derriere une tuile. */}
      {enAlerte && alertes}

      <TuilesSousPages
        titre={T.loin}
        disposition="lignes"
        tuiles={[
          {
            id: "conseils-sommeil",
            icone: <Moon size={20} />,
            titre: T.conseils,
            detail: T.conseilsDetail,
            contenu: (
              <>
                <Card>
                  <SectionTitle>Mieux dormir — conseils du coach</SectionTitle>
                  <div style={{ marginTop: 14 }}>
                    <ListeConseils conseils={conseilsNuit} />
                  </div>
                </Card>
                <RegulariteSommeil entrees={formApi.items} />
              </>
            )
          },
          {
            id: "stress",
            icone: <Wind size={20} />,
            titre: T.stress,
            detail: stress != null ? T.stressMoyen(fmtNombre(stress, 1)) : T.stressDetail,
            contenu: (
              <>
                <RespirationGuidee />
                <Card>
                  <SectionTitle>Réduire le stress</SectionTitle>
                  <div style={{ marginTop: 14 }}>
                    <ListeConseils conseils={conseilsDetente} />
                  </div>
                </Card>
                {notes.length > 0 && (
                  <Card>
                    <SectionTitle>Raisons notées récemment</SectionTitle>
                    <div className="lignes-nues" style={{ marginTop: 6 }}>
                      {notes.map((f) => (
                        <div
                          key={f.id}
                          style={{
                            fontSize: 14,
                            color: COLORS.textMuted,
                            padding: "10px 0"
                          }}
                        >
                          <span style={{ color: COLORS.textFaint }}>
                            {fmtWeekShort(f.date)} · {f.stress != null ? f.stress + "/10" : ""}
                          </span>
                          {" — "}
                          {f.stressNote}
                        </div>
                      ))}
                    </div>
                  </Card>
                )}
              </>
            )
          },
          {
            id: "nuits",
            icone: <Calendar size={20} />,
            titre: T.nuits,
            detail: T.nuitsDetail(nuits.length),
            contenu:
              nuits.length === 0 ? (
                <EmptyState icon={Moon} message={T.nuitsVides} />
              ) : (
                <div data-historique-nuits className="lignes-nues">
                  {nuits.slice(0, 30).map((f) => (
                    <div key={f.id} style={{ padding: "12px 0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 14, color: COLORS.textMuted }}>
                          {fmtDateShort(f.date)}
                          {f.bedTime && f.wakeTime ? (
                            <span style={{ color: COLORS.textFaint, fontSize: 13 }}>
                              {" · "}
                              {f.bedTime} → {f.wakeTime}
                            </span>
                          ) : null}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
                          {f.sleepHours != null && (
                            <span
                              style={{
                                fontFamily: "Poppins, system-ui, sans-serif",
                                fontSize: 14.5,
                                fontWeight: 700,
                                color: f.sleepHours >= objectif ? COLORS.good : COLORS.text
                              }}
                            >
                              {fmtNombre(f.sleepHours, 2)} h
                            </span>
                          )}
                          {f.sleepQuality != null && (
                            <div style={{ display: "flex", gap: 1 }}>
                              {[1, 2, 3, 4, 5].map((i) => (
                                <Star
                                  key={i}
                                  size={13}
                                  fill={i <= f.sleepQuality ? COLORS.gold : "none"}
                                  color={i <= f.sleepQuality ? COLORS.gold : COLORS.border}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      {f.sleepNote && (
                        <div style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 6, fontStyle: "italic" }}>
                          « {f.sleepNote} »
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )
          },
          {
            id: "medecin",
            icone: <AlertTriangle size={20} />,
            titre: TS.alertesTitre,
            detail: T.medecinDetail,
            contenu: alertes
          },
          {
            id: "preuves",
            icone: <BookOpen size={20} />,
            titre: T.preuves,
            detail: T.preuvesDetail,
            contenu: <BibliothequePreuves />
          }
        ]}
      />
    </div>
  );
}
