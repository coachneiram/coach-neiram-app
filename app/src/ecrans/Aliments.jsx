/**
 * Section « Aliments » de l'ecran Repas.
 *
 * Portage fidele de AlimentsSection (index.html, ligne 2704).
 *
 * L'ecran suggere quoi manger selon ce qu'il reste a couvrir dans la
 * journee. Toutes les listes sont filtrees par regimeOk : un aliment
 * incompatible avec les allergies du client ne doit apparaitre nulle part,
 * ni dans les familles, ni dans les equivalences.
 */

import { useMemo } from "react";
import { COLORS } from "../tokens.js";
import { computeRemainingToday } from "../lib/nutrition.js";
import { ordreRecommandation, regimeOk, trierPourObjectif } from "../lib/aliments.js";
import { EQUIV_FRUITS, EQUIV_GLUCIDES, EQUIV_LIPIDES, EQUIV_PROTEINES, FOOD_CATS, FOOD_DB, GOAL_FOOD_NOTES } from "../lib/catalogues.js";
import { LienTuto, STYLE_ENTETE_TUTO } from "../ui/primitives.jsx";
import { Repli, TuilesSousPages } from "../ui/SousPage.jsx";
import { Scale } from "../ui/icones.jsx";
import { fmtNombre } from "../lib/explorateur.js";
import { titreRayon } from "../lib/rayons.js";
import { TEXTES_ALIMENTS as T } from "../lib/textes-ecrans.js";

/** Nombre d'aliments proposes par famille. Au-dela, la liste n'est plus lue. */
const PAR_FAMILLE = 6;

const styleEnTete = {
  fontSize: 15,
  fontWeight: 600,
  color: COLORS.text,
  marginBottom: 6
};

function TableEquivalences({ titre, lignes, profil }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <div style={styleEnTete}>{titre}</div>
      <div className="lignes-nues">
        {lignes
          // Les equivalences passent par le meme filtre que les aliments :
          // proposer « 2 œufs » a quelqu'un d'allergique aux œufs serait
          // exactement l'erreur que le filtre existe pour empecher.
          .filter((r) => regimeOk({ contains: r[2] || [], c: 0 }, profil))
          .map(([aliment, quantite], i) => (
            <div
              key={i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                padding: "10px 0"
              }}
            >
              {/*
                Les deux colonnes peuvent retrecir et revenir a la ligne.
                Sans cela, une equivalence longue — « 10 g huile = 12 g
                beurre = 30 g creme fraiche » — depassait la carte sur un
                telephone : la fin de la ligne sortait de l'ecran, et c'est
                justement la partie qui porte l'information.
              */}
              <span style={{ fontSize: 14, color: COLORS.text, minWidth: 0 }}>{aliment}</span>
              <span
                style={{
                  fontSize: 13,
                  color: COLORS.textMuted,
                  fontVariantNumeric: "tabular-nums",
                  textAlign: "right",
                  minWidth: 0
                }}
              >
                {quantite}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

export function Aliments({ profile, targets, logEntries }) {
  const restant = useMemo(() => computeRemainingToday(logEntries, targets), [logEntries, targets]);
  const { ordre, accroche } = useMemo(() => ordreRecommandation(restant, targets), [restant, targets]);

  const alimentsDe = (idFamille) =>
    trierPourObjectif(
      FOOD_DB.filter((f) => f.cat === idFamille && regimeOk(f, profile)),
      idFamille,
      profile.goal
    ).slice(0, PAR_FAMILLE);

  const conseilObjectif = GOAL_FOOD_NOTES[profile.goal];

  return (
    <div className="pile">
      <div>
        <div style={{ ...STYLE_ENTETE_TUTO, marginBottom: 8 }}>
          <h2 className="titre-groupe" style={{ margin: 0 }}>
            {T.suggestions}
          </h2>
          <LienTuto id="idees-aliments" />
        </div>
        {accroche && <p style={{ fontSize: 14, color: COLORS.text, margin: 0, lineHeight: 1.5 }}>{accroche}</p>}
        {conseilObjectif && (
          <p style={{ fontSize: 13, color: COLORS.textMuted, margin: accroche ? "8px 0 0" : 0, lineHeight: 1.55 }}>
            {conseilObjectif}
          </p>
        )}
      </div>

      <div>
        {ordre.map((idFamille, rang) => {
          const famille = FOOD_CATS.find((c) => c.id === idFamille);
          const aliments = alimentsDe(idFamille);
          if (!aliments.length) return null;
          const { nom, icone } = titreRayon(famille.label);

          return (
            <Repli
              key={idFamille}
              icone={icone}
              titre={`${nom} — à privilégier`}
              detail={rang === 0 && accroche ? `Priorité · ${T.choix(aliments.length)}` : T.choix(aliments.length)}
              ouvertParDefaut={rang === 0}
              attribut={`aliments-${idFamille}`}
            >
              <div className="lignes-nues">
                {aliments.map((f) => (
                  <div key={f.name} style={{ padding: "10px 0" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, color: COLORS.text }}>
                      <span>{f.name}</span>
                      <span style={{ flexShrink: 0 }}>{fmtNombre(f.kcal)} kcal</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: COLORS.textFaint, marginTop: 3 }}>
                      {f.conseil} · P {fmtNombre(f.p, 1)} · G {fmtNombre(f.c, 1)} · L {fmtNombre(f.f, 1)}
                    </div>
                  </div>
                ))}
              </div>
            </Repli>
          );
        })}
        <p style={{ fontSize: 12.5, color: COLORS.textFaint, margin: "14px 0 0" }}>
          Valeurs pour 100 g. Listes filtrées selon ton régime et tes allergies.
        </p>
      </div>

      <TuilesSousPages
        disposition="lignes"
        tuiles={[
          {
            id: "equivalences",
            icone: <Scale size={20} />,
            titre: "Équivalences pour varier",
            detail: T.equivalencesDetail,
            contenu: (
              <div>
                <TableEquivalences titre="Glucides — pour une portion de 150 g cuits" lignes={EQUIV_GLUCIDES} profil={profile} />
                <TableEquivalences titre="Fruits — 1 portion" lignes={EQUIV_FRUITS} profil={profile} />
                <TableEquivalences
                  titre="Protéines — portion équivalente à ~120 g de viande/poisson"
                  lignes={EQUIV_PROTEINES}
                  profil={profile}
                />
                <TableEquivalences titre="Lipides — matières grasses" lignes={EQUIV_LIPIDES} profil={profile} />
                <p style={{ fontSize: 12.5, color: COLORS.textFaint, margin: 0, lineHeight: 1.5 }}>
                  Rappel : protéines 4 kcal/g · glucides 4 kcal/g · lipides 9 kcal/g · alcool 7 kcal/g.
                </p>
              </div>
            )
          }
        ]}
      />
    </div>
  );
}
