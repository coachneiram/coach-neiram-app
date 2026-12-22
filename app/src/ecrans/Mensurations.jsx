/**
 * Ecran Mensurations.
 *
 * Portage fidele de MensurationsTab (index.html, ligne 2834).
 *
 * Point delicat conserve tel quel : le poids n'appartient pas a la prise de
 * mesures, il vit dans le journal corporel. La fiche l'affiche et l'ecrit,
 * mais via bodyApi — sinon on aurait deux poids differents pour un meme jour
 * selon l'ecran consulte.
 */

import { useMemo, useState } from "react";
import { COLORS } from "../tokens.js";
import { fmtDateShort, fmtWeekShort, round, todayISO } from "../lib/dates.js";
import { MEASUREMENT_FIELDS, ecart, parDateCroissante } from "../lib/mensurations.js";
import { GRANDEURS_SUIVIES, progressionCorps } from "../lib/progression-corps.js";
import { serieCorporelle } from "../lib/tendances.js";
import { Btn, Card, EmptyState, Field, IconBtn, Modal, NumberInput, SectionTitle, TextInput } from "../ui/primitives.jsx";
import { MonEvolution } from "../ui/Explorateur.jsx";
import { ProgressionCorps } from "../ui/ProgressionCorps.jsx";
import { CarteTransformation } from "../ui/CarteTransformation.jsx";
import { Camera, Pencil, Plus, Ruler, Trash2, TrendingUp, X } from "../ui/icones.jsx";
import { TuilesSousPages } from "../ui/SousPage.jsx";
import { dernierPoids, ecartSigne, lirePoids } from "../lib/chiffres-cles.js";
import { fmtNombre } from "../lib/explorateur.js";
import { charger } from "../lib/stockage.js";
import { STORAGE_KEYS } from "../lib/stockage.js";
import { TEXTES_MESURES as T } from "../lib/textes-ecrans.js";

/** « Mon poids » : la derniere pesee, et celle du jour en deux gestes. */
function PoidsDuJour({ bodyApi }) {
  const dernier = dernierPoids(bodyApi.items);
  const [saisie, setSaisie] = useState("");
  const [message, setMessage] = useState(null);
  const enregistrer = async (e) => {
    e.preventDefault();
    const kg = lirePoids(saisie);
    if (kg == null) {
      setMessage({ ok: false, texte: T.invalide });
      return;
    }
    await bodyApi.upsert(todayISO(), { weightKg: kg });
    // Memoire pleine ou ecriture refusee : relire plutot que d'annoncer « C'est note »
    const garde = (charger(STORAGE_KEYS.bodyLogs, []) || []).find((e) => e.date === todayISO());
    if (!garde || garde.weightKg !== kg) {
      setMessage({ ok: false, texte: T.nonEnregistre });
      return;
    }
    setSaisie("");
    setMessage({ ok: true, texte: T.enregistre });
  };
  return (
    <section data-poids-du-jour>
      <h2 className="titre-groupe" style={{ marginBottom: 10 }}>
        {T.dernier}
      </h2>
      {dernier ? (
        <>
          <div data-dernier-poids style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1, color: COLORS.text }}>
            {fmtNombre(dernier.kg, 1)}
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.textMuted }}> kg</span>
          </div>
          <p style={{ fontSize: 14, color: COLORS.textMuted, margin: "6px 0 0" }}>
            {T.leJour(fmtDateShort(dernier.date))}
            {dernier.ecart != null ? ` · ${T.semaine(ecartSigne(dernier.ecart))}` : ""}
            {dernier.avant ? ` · ${T.depuis(ecartSigne(dernier.avant.ecart), fmtDateShort(dernier.avant.date))}` : ""}
          </p>
        </>
      ) : (
        <p style={{ fontSize: 14, color: COLORS.textMuted, margin: 0 }}>{T.aucun}</p>
      )}
      <form onSubmit={enregistrer} noValidate style={{ marginTop: 20 }}>
        <Field label={T.saisie} pour="poids-du-jour">
          <div style={{ display: "flex", gap: 8 }}>
            <TextInput
              inputMode="decimal"
              enterKeyHint="done"
              id="poids-du-jour"
              data-saisie-poids
              placeholder={dernier ? fmtNombre(dernier.kg, 1) : "Ex : 72,5"}
              value={saisie}
              onChange={(e) => {
                setSaisie(e.target.value);
                setMessage(null);
              }}
              style={{ flex: 1 }}
            />
            <Btn disabled={!saisie.trim()}>{T.enregistrer}</Btn>
          </div>
        </Field>
        {message && (
          <p role="status" style={{ fontSize: 14, margin: 0, color: message.ok ? COLORS.good : COLORS.warn }}>
            {message.texte}
          </p>
        )}
      </form>
    </section>
  );
}

export function Mensurations({ api, bodyApi, objectif, profil }) {
  const [modalOuverte, setModalOuverte] = useState(false);
  const [edition, setEdition] = useState(null);
  const [champCourbe, setChampCourbe] = useState("taille");

  const triees = parDateCroissante(api.items);
  const derniere = triees.length ? triees[triees.length - 1] : null;
  const precedente = triees.length > 1 ? triees[triees.length - 2] : null;

  // Ajout du 6 octobre 2026 : le poids s'affiche avec les mesures et a sa
  // courbe, et la progression depuis la premiere prise vient en tete.
  const progression = useMemo(
    () => progressionCorps({ mesures: api.items, corps: bodyApi.items, objectif }),
    [api.items, bodyApi.items, objectif]
  );
  const poidsLe = (prise) => (prise ? bodyApi.getForDate(prise.date)?.weightKg ?? null : null);
  const valeurDe = (prise, id) => (id === "poids" ? poidsLe(prise) : prise?.[id] ?? null);

  // Une nouvelle prise part des dernieres valeurs connues : on ne remesure
  // pas forcement tout a chaque fois, et repartir de zero ferait perdre les
  // mesures inchangees.
  const nouvelleP = () => {
    const base = { id: null, date: todayISO(), poids: "" };
    MEASUREMENT_FIELDS.forEach((f) => {
      base[f.id] = derniere?.[f.id] ?? "";
    });
    const corpsDuJour = bodyApi.getForDate(todayISO());
    if (corpsDuJour?.weightKg != null) base.poids = corpsDuJour.weightKg;
    setEdition(base);
    setModalOuverte(true);
  };

  const modifier = (m) => {
    const corpsCeJour = bodyApi.getForDate(m.date);
    setEdition({ ...m, poids: corpsCeJour?.weightKg ?? "" });
    setModalOuverte(true);
  };

  const enregistrer = async () => {
    const payload = { date: edition.date };
    MEASUREMENT_FIELDS.forEach((f) => {
      payload[f.id] = edition[f.id] === "" || edition[f.id] == null ? null : parseFloat(edition[f.id]);
    });
    if (edition.id) await api.update(edition.id, payload);
    else await api.add(payload);
    if (edition.poids !== "" && edition.poids != null) {
      await bodyApi.upsert(edition.date, { weightKg: parseFloat(edition.poids) });
    }
    setModalOuverte(false);
  };

  const serieDuChamp = (champ) =>
    champ === "poids"
      ? serieCorporelle(bodyApi.items, "weightKg")
      : triees.filter((m) => m[champ] != null).map((m) => ({ label: fmtWeekShort(m.date), value: m[champ] }));
  // Une mesure jamais reprise n'a pas de courbe : on montre alors la
  // premiere qui en a une, plutot que de cacher toute la carte.
  const champAffiche =
    serieDuChamp(champCourbe).length > 1 ? champCourbe : progression.lignes[0]?.id || champCourbe;

  return (
    <div className="pile" data-mesures>
      <PoidsDuJour bodyApi={bodyApi} />

      {!derniere ? (
        <EmptyState
          icon={Ruler}
          message="Aucune mensuration enregistrée. Prends tes mesures (poitrine, taille, hanches, bras, cuisses, mollets) et suis leur évolution mois après mois."
          ctaLabel="Première prise de mesures"
          onCta={nouvelleP}
          iconeCta={Plus}
        />
      ) : (
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <SectionTitle>Mensurations</SectionTitle>
            <Btn variant="ghost" icon={Plus} onClick={nouvelleP}>
              Nouvelle prise
            </Btn>
          </div>
          <p style={{ fontSize: 13, color: COLORS.textMuted, margin: "0 0 6px" }}>
            Dernière prise · {fmtDateShort(derniere.date)}
          </p>
          <div className="lignes-nues">
            {GRANDEURS_SUIVIES.filter((f) => f.id !== "poids").map((f) => {
              const v = valeurDe(derniere, f.id);
              if (v == null) return null;
              const delta = ecart(v, valeurDe(precedente, f.id));
              return (
                <div key={f.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "12px 0", fontSize: 14 }}>
                  <span style={{ color: COLORS.textMuted }}>{f.label}</span>
                  <span style={{ color: COLORS.text, fontWeight: 600 }}>
                    {fmtNombre(v, 1)} {f.unite}
                    {delta != null && delta !== 0 && (
                      <span style={{ color: COLORS.textMuted, fontWeight: 400 }}> ({ecartSigne(delta)})</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <TuilesSousPages
        titre={T.loin}
        disposition="lignes"
        tuiles={[
          derniere && progression && progression.lignes.length > 0 && {
            id: "progression",
            icone: <TrendingUp size={20} />,
            titre: T.progression,
            detail: T.progressionDetail,
            // Toucher une mesure montre sa courbe, juste en dessous.
            contenu: (
              <>
                <ProgressionCorps progression={progression} choisie={champAffiche} onChoisir={setChampCourbe} />
                <MonEvolution
                  donnees={{ measurements: api.items, bodyLogs: bodyApi.items }}
                  profil={{ goal: objectif }}
                  aujourdhui={todayISO()}
                  groupes={["Corps", "Mensurations"]}
                  initial={{ id: champAffiche, periode: "A" }}
                  cleStockage="cn_explorateur_corps"
                  idChoisi={champCourbe}
                  onChoisirId={setChampCourbe}
                />
              </>
            )
          },
          {
            id: "transformation",
            icone: <Camera size={20} />,
            titre: T.transformation,
            detail: T.transformationDetail,
            // Ma transformation (reprise de l'app Neiram, 24/10/2026) : d'apres les pesees.
            contenu: <CarteTransformation bodyLogs={bodyApi.items} profil={profil} date={todayISO()} />
          },
          derniere && {
            id: "historique",
            icone: <Ruler size={20} />,
            titre: T.historique,
            detail: T.historiqueDetail(triees.length),
            contenu: (
              <div className="lignes-nues">
                {[...triees].reverse().map((m) => {
                  const remplis = MEASUREMENT_FIELDS.filter((f) => m[f.id] != null);
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 0"
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 14.5, fontWeight: 600, color: COLORS.text }}>{fmtDateShort(m.date)}</div>
                        <div style={{ fontSize: 13, color: COLORS.textMuted, marginTop: 3 }}>
                          {remplis.length} mesure{remplis.length > 1 ? "s" : ""}
                          {remplis.length
                            ? " · " + remplis.slice(0, 3).map((f) => `${f.label.split(" ")[0]} ${fmtNombre(m[f.id], 1)}`).join(" · ")
                            : ""}
                          {remplis.length > 3 ? " …" : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", marginRight: -12 }}>
                        <IconBtn libelle="Modifier" onClick={() => modifier(m)}>
                          <Pencil size={17} />
                        </IconBtn>
                        <IconBtn danger libelle="Supprimer" onClick={() => api.remove(m.id)}>
                          <Trash2 size={17} />
                        </IconBtn>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          }
        ]}
      />

      <Modal
        open={modalOuverte}
        onClose={() => setModalOuverte(false)}
        title={edition?.id ? "Modifier la prise" : "Nouvelle prise de mesures"}
        iconeFermer={X}
      >
        {edition && (
          <div>
            <Field label="Date">
              <TextInput
                type="date"
                value={edition.date}
                onChange={(e) => setEdition({ ...edition, date: e.target.value })}
              />
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {MEASUREMENT_FIELDS.map((f) => (
                <Field key={f.id} label={`${f.label} (cm)`}>
                  <NumberInput
                    step="0.1"
                    value={edition[f.id] ?? ""}
                    onChange={(e) => setEdition({ ...edition, [f.id]: e.target.value })}
                  />
                </Field>
              ))}
              <Field label="Poids (kg)">
                <NumberInput
                  step="0.1"
                  value={edition.poids ?? ""}
                  onChange={(e) => setEdition({ ...edition, poids: e.target.value })}
                />
              </Field>
            </div>
            <p style={{ fontSize: 13, color: COLORS.textMuted, margin: "0 0 14px", lineHeight: 1.5 }}>
              Les champs vides sont ignorés. Le poids est synchronisé avec le Journal (Corps & composition).
            </p>
            <Btn onClick={enregistrer} style={{ width: "100%" }}>
              Enregistrer
            </Btn>
          </div>
        )}
      </Modal>
    </div>
  );
}
