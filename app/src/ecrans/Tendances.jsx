/**
 * Ecran Tendances.
 *
 * Portage de TendancesTab (index.html, ligne 4399) : bilan de la semaine,
 * photos de progression, bilan mensuel et courbes d'evolution.
 *
 * Le choix du graphique n'est pas decoratif et a ete verifie sur
 * l'application reelle : COURBE pour les grandeurs continues (calories
 * moyennes, poids, muscle), HISTOGRAMME pour ce qui se cumule sur une
 * semaine (sommeil, hydratation, pas). Chaque graphique porte la ligne de
 * reference de l'objectif du client — sans elle, on voit une evolution
 * mais pas si elle va dans le bon sens.
 */

import { useEffect, useMemo, useState } from "react";
import { COLORS } from "../tokens.js";
import { addDays, fmtDateShort, todayISO } from "../lib/dates.js";
import { moisLong } from "../lib/bilan-ia.js";
import { historiqueHebdo, historiqueMensuel } from "../lib/historique-bilans.js";
import { resumeNutritionSemaine } from "../lib/resume-semaine.js";
import { CarteProgres, Parrainage } from "./CarteProgres.jsx";
import { fmtL } from "../lib/score-jour.js";
import { serieCorporelle, serieHebdomadaire } from "../lib/tendances.js";
import { Btn, Card, LienTuto, ProgressRing, STYLE_ENTETE_TUTO, SectionTitle } from "../ui/primitives.jsx";
import { Courbe, Histogramme } from "../ui/Courbe.jsx";
import { BilanSections } from "../ui/BilanSections.jsx";
import { HistoriqueBilans } from "../ui/HistoriqueBilans.jsx";
import { EvolutionDuMois, ProgressionCorps } from "../ui/ProgressionCorps.jsx";
import { progressionCorps } from "../lib/progression-corps.js";
import { MonEvolution } from "../ui/Explorateur.jsx";
import { Camera, Flame, Loader2, Scale, Send, Share, Sparkles, TrendingUp } from "../ui/icones.jsx";
import { BarChart, Calendar, Flag, Lightbulb, Trophy } from "../ui/icones-refonte.jsx";
import { ChiffresCles } from "../ui/ChiffresCles.jsx";
import { SousPage, TuilesSousPages } from "../ui/SousPage.jsx";
import { chiffresTendances, ecartSigne } from "../lib/chiffres-cles.js";
import { fmtNombre } from "../lib/explorateur.js";
import { EVENEMENT_INTENTION, intentionEnAttente } from "../lib/reception-raccourcis.js";
import { TEXTES_TENDANCES as T } from "../lib/textes-ecrans.js";
import { ComparateurPhotos } from "../ui/ComparateurPhotos.jsx";
import { PhotosDuMois } from "../ui/PhotosDuMois.jsx";
import { etatPhotosMois, semainesPhotographiees } from "../lib/photos-mensuelles.js";
import { CarteDeclics } from "../ui/CarteDeclics.jsx";
import { BilanPlateforme } from "../ui/BilanPlateforme.jsx";
import { TEXTES_PLATEFORME, envoiDeLaSemaine } from "../lib/plateforme.js";

/** Attente et erreur de generation, communes aux deux bilans. */
const styleAttente = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  fontSize: 13,
  color: COLORS.textMuted,
  margin: "0 0 14px"
};

const styleErreur = {
  fontSize: 12.5,
  color: COLORS.bad,
  textAlign: "center",
  lineHeight: 1.5,
  margin: "0 0 12px"
};

/** Nombre de semaines affichees sur les graphiques. */
const SEMAINES_AFFICHEES = 8;

/** Les trois prises de vue proposees, dans l'ordre de l'application. */
const POSES = [
  { id: "face", label: "Face" },
  { id: "profil", label: "Profil" },
  { id: "dos", label: "Dos" }
];

const styleDates = { fontSize: 13, color: COLORS.textFaint, margin: "4px 0 0" };

function LigneChiffre({ libelle, valeur, suite }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, padding: "12px 0" }}>
      <span style={{ color: COLORS.textMuted }}>{libelle}</span>
      <span style={{ color: COLORS.text, fontWeight: 600 }}>
        {valeur}
        {suite ? <span style={{ color: COLORS.textFaint, fontWeight: 400 }}>{suite}</span> : null}
      </span>
    </div>
  );
}

/* TEXTE-NOUVEAU
   Resume nutrition des 7 derniers jours, ajoute apres la bascule d'apres
   Lifesum et Foodvisor. Le bilan de la semaine est ecrit pour le coach ;
   celui-ci parle au client, a tout moment : moyennes, meilleur jour, et un
   seul axe de travail. Absent de index.html, donc libelles nouveaux. */
function ResumeNutrition({ resume, objectifs }) {
  const m = resume.moyennes;
  const ligne = (libelle, valeur, cible, unite) => (
    <LigneChiffre
      libelle={libelle}
      valeur={valeur != null ? `${fmtNombre(valeur, 1)}${unite}` : "—"}
      suite={cible ? ` / ${fmtNombre(cible)}${unite}` : null}
    />
  );
  return (
    <Card>
      <SectionTitle>Ma nutrition — 7 derniers jours</SectionTitle>
      <p style={styleDates}>
        {fmtDateShort(resume.debut)} — {fmtDateShort(resume.fin)}
      </p>
      <div style={{ fontSize: 14, color: COLORS.textMuted, margin: "12px 0 8px", lineHeight: 1.5 }}>
        {resume.joursSaisis} jour{resume.joursSaisis > 1 ? "s" : ""} noté{resume.joursSaisis > 1 ? "s" : ""} sur 7
        {resume.joursDansLaCible != null && resume.joursSaisis > 0
          ? ` · ${resume.joursDansLaCible} dans la cible calorique (±10 %)`
          : ""}
      </div>
      {resume.joursSaisis > 0 && (
        <div className="lignes-nues">
          {ligne("Calories moy./jour", m.kcal, objectifs?.calories, " kcal")}
          {ligne("Protéines moy./jour", m.p, objectifs?.protein, " g")}
          {ligne("Glucides moy./jour", m.c, objectifs?.carbs, " g")}
          {ligne("Lipides moy./jour", m.f, objectifs?.fat, " g")}
          {resume.avgFruitsVeg != null && ligne("Fruits & légumes moy./jour", resume.avgFruitsVeg, 5, "")}
          {resume.meilleurJour && (
            <div style={{ fontSize: 14, color: COLORS.good, padding: "12px 0" }}>
              Meilleur jour : {fmtDateShort(resume.meilleurJour.date)} ({fmtNombre(resume.meilleurJour.kcal)} kcal)
            </div>
          )}
        </div>
      )}
      <div
        style={{
          marginTop: 20,
          background: COLORS.bgAlt,
          borderRadius: 12,
          padding: "14px 16px",
          fontSize: 14,
          color: COLORS.text,
          lineHeight: 1.5
        }}
      >
        <strong>À travailler : </strong>
        {resume.axe.texte}
      </div>
    </Card>
  );
}
/* FIN-TEXTE-NOUVEAU */

/** Un graphique dans sa carte, avec son titre. */
function CarteGraphique({ titre, children }) {
  return (
    <Card>
      <SectionTitle>{titre}</SectionTitle>
      <div style={{ marginTop: 12 }}>{children}</div>
    </Card>
  );
}

/**
 * « Généré le … » sous un bilan IA (index.html, TendancesTab). Un bilan
 * enregistre sans date de generation n'affiche simplement rien.
 */
function GenereLe({ bilan }) {
  if (!bilan || typeof bilan.generatedAt !== "string") return null;
  return (
    <div style={{ fontSize: 12, color: COLORS.textFaint, marginTop: 10 }}>
      Généré le {fmtDateShort(bilan.generatedAt.slice(0, 10))}
    </div>
  );
}

/** Libelle d'un bilan hebdomadaire passe : ses dates, comme dans index.html. */
const periodeSemaine = (r) => `${fmtDateShort(r.start || r.weekKey)} — ${fmtDateShort(r.end || addDays(r.weekKey, 6))}`;

const styleEnTeteMois = {
  fontSize: 12,
  fontWeight: 600,
  color: COLORS.textMuted
};

export function Tendances({
  allData,
  profile,
  targets,
  weekStats,
  monthStats,
  photos,
  onUploadPhoto,
  onDebutCoaching,
  onSeancesAvantApp,
  onGenerate,
  onGenerateMonthly,
  onPartager,
  onConstruirePlateforme,
  onEnvoyePlateforme,
  onOuvrirReglages,
  bilanCourant,
  bilanMensuelCourant,
  bilans,
  bilansMensuels,
  enGeneration,
  enGenerationMensuelle,
  erreurGeneration,
  erreurGenerationMensuelle,
  iaDisponible = true
}) {
  // Photos du mois (26 octobre 2026) : relues quand une photo change.
  const photosMois = useMemo(
    () => (monthStats ? etatPhotosMois({ cleMois: monthStats.monthKey, profil: profile, semaines: semainesPhotographiees() }) : null),
    [monthStats && monthStats.monthKey, profile, JSON.stringify(Object.keys(photos || {})), photos]
  );
  const bloqueParPhotos = !!(photosMois && photosMois.bloque);
  const serie = useMemo(
    () => serieHebdomadaire(SEMAINES_AFFICHEES, allData, profile, targets),
    [allData, profile, targets]
  );
  const seriePoids = useMemo(() => serieCorporelle(allData.bodyLogs, "weightKg"), [allData.bodyLogs]);
  const serieMuscle = useMemo(() => serieCorporelle(allData.bodyLogs, "muscleKg"), [allData.bodyLogs]);

  // Ajout du 6 octobre 2026 : poids et mensurations depuis la premiere mesure.
  const progression = useMemo(
    () => progressionCorps({ mesures: allData.measurements, corps: allData.bodyLogs, objectif: profile.goal }),
    [allData.measurements, allData.bodyLogs, profile.goal]
  );

  const points = (champ) => serie.map((w) => ({ label: w.label, value: w[champ] }));

  const resumeNutrition = useMemo(
    () =>
      resumeNutritionSemaine({
        entrees: allData.logEntries,
        journal: allData.dailyForm,
        objectifs: targets,
        fin: todayISO()
      }),
    [allData.logEntries, allData.dailyForm, targets]
  );

  // Bilans passes (rebranches le 22 octobre 2026) : ils restaient
  // enregistres mais n'etaient plus affiches. Tout l'historique est visible.
  const historique = historiqueHebdo(bilans, { aujourdhui: todayISO() });
  const historiqueDuMois = historiqueMensuel(bilansMensuels, { aujourdhui: todayISO() });

  // Le rappel du dimanche demande le bilan : la page « Envoyer à mon
  // coach » s'ouvre d'elle-meme, BilanPlateforme prend ensuite l'intention.
  const [envoiOuvert, setEnvoiOuvert] = useState(() => intentionEnAttente("bilan"));
  useEffect(() => {
    const ecoute = (e) => {
      if (e.detail === "bilan") setEnvoiOuvert(true);
    };
    window.addEventListener(EVENEMENT_INTENTION, ecoute);
    return () => window.removeEventListener(EVENEMENT_INTENTION, ecoute);
  }, []);

  const nbPhotos = POSES.filter((p) => photos?.[p.id]).length;
  const periode = `${fmtDateShort(weekStats.start)} — ${fmtDateShort(weekStats.end)}`;
  const sansDonnees = (
    <p style={{ fontSize: 14, color: COLORS.textMuted, margin: 0, lineHeight: 1.5 }}>
      Ajoute des données cette semaine pour débloquer ton bilan.
    </p>
  );
  const chiffres = chiffresTendances({ corps: allData.bodyLogs, semaine: weekStats, prevues: profile.sessionsPerWeek, textes: T });
  const courbePoids = seriePoids.length > 1;

  const pageSemaine = (
    <>
      <Card>
        <SectionTitle tuto="bilan-ia">Bilan de la semaine</SectionTitle>
        <p style={styleDates}>{periode}</p>
        <div style={{ display: "flex", justifyContent: "center", margin: "8px 0 20px" }}>
          <ProgressRing value={weekStats.adherence} label="Adhérence" />
        </div>
        <div className="lignes-nues">
          {[
            ["Séances", weekStats.workoutsCount],
            ["Sommeil moy.", weekStats.avgSleepH ? `${fmtNombre(weekStats.avgSleepH, 1)} h` : "—"],
            ["Poids", weekStats.weightDelta != null ? `${ecartSigne(weekStats.weightDelta)} kg` : "—"],
            ["Calories moy.", weekStats.avgCalories != null ? `${fmtNombre(weekStats.avgCalories)} kcal` : "—"],
            ["Pas moy./jour", weekStats.avgSteps != null ? fmtNombre(weekStats.avgSteps) : "—"],
            ["Eau moy./jour", weekStats.avgWaterMl != null ? fmtL(weekStats.avgWaterMl) : "—"]
          ].map(([libelle, valeur]) => (
            <LigneChiffre key={libelle} libelle={libelle} valeur={valeur} />
          ))}
        </div>
        <div style={{ marginTop: 20 }}>
          {weekStats.hasAnyData ? (
            <div>
              {enGeneration ? (
                <p style={styleAttente}>
                  <Loader2 size={16} /> Génération du bilan par le coach IA...
                </p>
              ) : (
                bilanCourant && (
                  <div style={{ marginBottom: 16, textAlign: "left" }}>
                    <BilanSections sections={bilanCourant.sections} />
                    <GenereLe bilan={bilanCourant} />
                  </div>
                )
              )}

              {erreurGeneration && <p style={styleErreur}>{erreurGeneration}</p>}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {iaDisponible && (
                  <Btn icon={Sparkles} onClick={onGenerate} disabled={enGeneration} style={{ width: "100%" }}>
                    {bilanCourant ? "Régénérer" : "Bilan IA (optionnel)"}
                  </Btn>
                )}
              </div>
            </div>
          ) : (
            sansDonnees
          )}
        </div>
      </Card>

      {historique.visibles.length > 0 && (
        <Card>
          <HistoriqueBilans
            titre="hebdo"
            historique={historique}
            libelle={periodeSemaine}
            enTete={<SectionTitle>Historique des bilans</SectionTitle>}
            tuto="historique-bilans"
          />
        </Card>
      )}
    </>
  );

  const pageCoach = weekStats.hasAnyData ? (
    <>
      <BilanPlateforme
        cleSemaine={weekStats.weekKey}
        construire={onConstruirePlateforme}
        onEnvoye={onEnvoyePlateforme}
        onReglages={onOuvrirReglages}
      />
      <div style={{ borderTop: `1px solid ${COLORS.border}`, paddingTop: 24 }}>
        <Btn variant="ghost" icon={Share} onClick={onPartager} style={{ width: "100%" }}>
          {TEXTES_PLATEFORME.partagerFichier}
        </Btn>
        <p style={{ fontSize: 13, color: COLORS.textMuted, textAlign: "center", margin: "10px 0 0", lineHeight: 1.5 }}>
          {TEXTES_PLATEFORME.aideFichier}
        </p>
      </div>
    </>
  ) : (
    sansDonnees
  );

  const pageMois = monthStats ? (
    <Card>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 14,
          gap: 10,
          flexWrap: "wrap"
        }}
      >
        <SectionTitle tuto="bilan-mensuel">Bilan mensuel — {moisLong(monthStats.monthKey)}</SectionTitle>
        <span style={{ fontSize: 12, color: COLORS.textFaint }}>
          {monthStats.workoutsCount} séance{monthStats.workoutsCount > 1 ? "s" : ""}
        </span>
      </div>
      <EvolutionDuMois monthStats={monthStats} />
      <PhotosDuMois etat={photosMois} onPrendre={onUploadPhoto} />
      {enGenerationMensuelle ? (
        <p style={styleAttente}>
          <Loader2 size={16} /> Génération du bilan mensuel...
        </p>
      ) : (
        bilanMensuelCourant && (
          <div style={{ marginBottom: 16 }}>
            <BilanSections sections={bilanMensuelCourant.sections} />
            <GenereLe bilan={bilanMensuelCourant} />
          </div>
        )
      )}

      {erreurGenerationMensuelle && <p style={styleErreur}>{erreurGenerationMensuelle}</p>}

      {/* Sans donnees du mois et sans bilan, pas de bouton : le texte
          d'origine (index.html) explique comment debloquer le bilan. */}
      {iaDisponible && (bilanMensuelCourant || monthStats.hasAnyData) && (
        <div style={{ textAlign: "center" }}>
          <Btn icon={Sparkles} onClick={onGenerateMonthly} disabled={enGenerationMensuelle || bloqueParPhotos}>
            {bilanMensuelCourant ? "Régénérer" : "Générer le bilan mensuel"}
          </Btn>
        </div>
      )}
      {iaDisponible && !bilanMensuelCourant && !monthStats.hasAnyData && (
        <p style={{ fontSize: 13, color: COLORS.textMuted, textAlign: "center", margin: 0 }}>
          Ajoute des données ce mois-ci (mensurations comprises) pour débloquer le bilan mensuel.
        </p>
      )}

      {historiqueDuMois.visibles.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${COLORS.border}` }}>
          <HistoriqueBilans
            titre="mensuel"
            historique={historiqueDuMois}
            libelle={(r) => moisLong(r.monthKey)}
            tailleChevron={16}
            enTete={<span style={styleEnTeteMois}>Bilans mensuels précédents</span>}
          />
        </div>
      )}
    </Card>
  ) : null;

  return (
    <div className="pile" data-tendances>
      <section>
        <h2 className="titre-groupe" style={{ marginBottom: 18 }}>
          {T.question}
        </h2>
        <ChiffresCles chiffres={chiffres} />
      </section>

      <Card data-courbe-principale>
        <SectionTitle>{courbePoids ? T.poids : T.calories}</SectionTitle>
        <div style={{ marginTop: 12 }}>
          {courbePoids ? (
            <Courbe data={seriePoids} color={COLORS.gold} />
          ) : (
            <Courbe data={points("calories")} color={COLORS.gold} refY={targets?.calories || null} />
          )}
        </div>
      </Card>

      <div data-ouvrir-envoi>
        <Btn icon={Send} onClick={() => setEnvoiOuvert(true)} style={{ width: "100%" }}>
          {T.coach}
        </Btn>
      </div>
      {envoiDeLaSemaine(weekStats.weekKey) && <p style={{ ...styleDates, textAlign: "center", marginTop: -12 }}>{T.coachFait}</p>}
      <SousPage open={envoiOuvert} onClose={() => setEnvoiOuvert(false)} titre={T.coach}>
        {pageCoach}
      </SousPage>

      <TuilesSousPages
        titre={T.mon}
        tuiles={[
          {
            id: "semaine",
            icone: <Flag size={21} />,
            titre: T.semaine,
            detail: periode,
            contenu: pageSemaine
          },
          {
            id: "mois",
            icone: <Calendar size={21} />,
            titre: T.mois,
            detail: monthStats ? `${moisLong(monthStats.monthKey)} · ${monthStats.workoutsCount} séance${monthStats.workoutsCount > 1 ? "s" : ""}` : "",
            contenu: pageMois
          },
          {
            id: "photos",
            icone: <Camera size={21} />,
            titre: T.photos,
            detail: T.photosDetail(nbPhotos),
            contenu: (
              <div>
                <div style={STYLE_ENTETE_TUTO}>
                  <SectionTitle>Photos de progression</SectionTitle>
                  <LienTuto id="photos-progression" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginTop: 14 }}>
                  {POSES.map((pose) => (
                    <div key={pose.id}>
                      <button
                        aria-label={`Photo : ${pose.label}`}
                        onClick={() => onUploadPhoto?.(pose.id)}
                        style={{
                          width: "100%",
                          aspectRatio: "3/4",
                          borderRadius: 10,
                          border: `1px dashed ${COLORS.border}`,
                          background: photos?.[pose.id] ? `url(${photos[pose.id]}) center/cover` : COLORS.bgAlt,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: "pointer",
                          overflow: "hidden"
                        }}
                      >
                        {!photos?.[pose.id] && <Camera size={18} color={COLORS.textFaint} />}
                      </button>
                      <div style={{ fontSize: 12, color: COLORS.textFaint, textAlign: "center", marginTop: 4 }}>
                        {pose.label}
                      </div>
                    </div>
                  ))}
                </div>
                {/* Comparateur avant / apres (repris de l'app Neiram, 24/10/2026). */}
                <ComparateurPhotos version={JSON.stringify(Object.keys(photos || {}))} />
              </div>
            )
          },
          {
            id: "evolution",
            icone: <TrendingUp size={21} />,
            titre: T.evolution,
            detail: T.evolutionDetail,
            // Ajout du 14 octobre 2026 : chaque donnee au jour, a la semaine, au mois, a l'annee.
            contenu: (
              <MonEvolution
                donnees={allData}
                profil={profile}
                objectifs={targets}
                aujourdhui={todayISO()}
                routines={allData.routines || []}
              />
            )
          }
        ]}
      />

      <TuilesSousPages
        titre={T.detail}
        disposition="lignes"
        tuiles={[
          progression && progression.lignes.length > 0 && {
            id: "corps",
            icone: <Scale size={20} />,
            titre: T.corps,
            detail: T.corpsDetail(progression.lignes.length),
            contenu: <ProgressionCorps progression={progression} />
          },
          {
            id: "nutrition",
            icone: <Flame size={20} />,
            titre: T.nutrition,
            detail: T.nutritionDetail(resumeNutrition.joursSaisis),
            contenu: <ResumeNutrition resume={resumeNutrition} objectifs={targets} />
          },
          {
            id: "courbes",
            icone: <BarChart size={20} />,
            titre: T.courbes,
            detail: T.courbesDetail,
            contenu: (
              <>
                {/*
                 * Calories : COURBE. C'est une grandeur continue dont on suit la
                 * tendance. Les trois suivantes se cumulent sur la semaine et se
                 * lisent mieux en barres.
                 */}
                <CarteGraphique titre="Calories moyennes / semaine">
                  <Courbe data={points("calories")} color={COLORS.gold} refY={targets?.calories || null} />
                </CarteGraphique>

                <CarteGraphique titre="Sommeil / semaine">
                  <Histogramme data={points("sleep")} color={COLORS.gold} refY={profile.targetSleepHours || null} />
                </CarteGraphique>

                <CarteGraphique titre="Hydratation / semaine (L/jour)">
                  <Histogramme data={points("water")} color={COLORS.blue} refY={profile.targetWaterL || null} />
                </CarteGraphique>

                <CarteGraphique titre="Pas / semaine (moyenne/jour)">
                  <Histogramme data={points("steps")} color={COLORS.gold} refY={profile.targetSteps || null} />
                </CarteGraphique>

                <CarteGraphique titre="Poids">
                  <Courbe data={seriePoids} color={COLORS.gold} />
                </CarteGraphique>

                <CarteGraphique titre="Muscle (masse maigre)">
                  <Courbe data={serieMuscle} color={COLORS.amber} />
                </CarteGraphique>
              </>
            )
          },
          {
            id: "declics",
            icone: <Lightbulb size={20} />,
            titre: T.declics,
            detail: T.declicsDetail,
            // Mes déclics (repris de l'app Neiram, 24 octobre 2026).
            contenu: <CarteDeclics journal={allData.dailyForm} seances={allData.sessions} />
          },
          {
            id: "progres",
            icone: <Trophy size={20} />,
            titre: T.progres,
            detail: T.progresDetail,
            contenu: (
              <>
                <CarteProgres
                  allData={allData}
                  profile={profile}
                  onDebutCoaching={onDebutCoaching}
                  onSeancesAvantApp={onSeancesAvantApp}
                />
                <Parrainage profile={profile} />
              </>
            )
          }
        ]}
      />
    </div>
  );
}
