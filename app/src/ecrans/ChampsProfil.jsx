/**
 * Champs du profil client.
 *
 * Portage fidele de ProfileFields (index.html) et CoachingFields.
 *
 * Ces valeurs pilotent tout le reste : les objectifs caloriques, le score
 * du jour, le filtrage des aliments, le bilan hebdomadaire. Un champ mal
 * enregistre ne se voit pas ici — il se voit trois ecrans plus loin, dans
 * un conseil qui ne correspond plus a personne.
 */

import { tailleEnCm } from "../lib/saisie-decimale.js";
import { useState } from "react";
import { COLORS } from "../tokens.js";
import { todayISO } from "../lib/dates.js";
import { JOURS_SEMAINE, uid } from "../lib/semaine.js";
import { ACTIVITY_LEVELS, GOALS, PERFORMANCE_DIRECTIONS } from "../lib/nutrition.js";
import {
  alerteRegime,
  descriptionRegime,
  REPARTITIONS,
  repartitionDuProfil,
  RESTRICTIONS,
  restrictionDuProfil,
  CONTRAINTES_ALIM
} from "../lib/regimes.js";
import { regimeOk } from "../lib/aliments.js";
import { HABITUDES_PESEE } from "../lib/fibres.js";
import { COACHING_MODES, TRAINING_MODES } from "../lib/catalogues.js";
import { TOUS_LES_ALLERGENES } from "../lib/allergenes.js";
import { TEXTES_REGLAGES } from "../lib/textes-ecrans.js";
import { TEXTES_CONTRAINTES_ALIM } from "../lib/textes-nutrition-perso.js";
import { Btn, Field, IconBtn, NumberInput, SelectInput, TextInput } from "../ui/primitives.jsx";
import { Plus, Trash2 } from "../ui/icones.jsx";
// Feu Vert : la formule ne se choisit plus ici (25/11/2026). Un profil Feu
// Vert naît du code d'un membre inscrit (accueil, « J'ai un code Feu Vert »)
// et a ses propres réglages (ReglagesFeuVert.jsx). Les champs de poids
// restent masqués pour un profil Feu Vert restauré d'une sauvegarde.
import { FORMULE_FEU_VERT } from "../lib/feu-vert.js";

/** Types de metier : l'activite professionnelle entre dans la depense. */
const TYPES_METIER = [
  { id: "sedentaire", label: "Sédentaire (bureau, assis)" },
  { id: "actif", label: "Actif (debout, déplacements)" },
  { id: "tres-actif", label: "Très actif (physique, ex. maçon)" }
];

const styleAide = { fontSize: 12.5, color: COLORS.textMuted, margin: "6px 0 0", lineHeight: 1.45 };

const styleContraintes = {
  display: "flex",
  gap: 7,
  flexWrap: "wrap"
};

/** Puce d'une contrainte alimentaire, cochee ou non. */
const stylePuceContrainte = (coche) => ({
  background: coche ? `${COLORS.gold}22` : COLORS.bgAlt,
  border: `1px solid ${coche ? COLORS.gold : COLORS.border}`,
  color: coche ? COLORS.gold : COLORS.textMuted,
  borderRadius: 999,
  minHeight: 44,
  padding: "0 14px",
  fontSize: 13.5,
  cursor: "pointer",
  fontFamily: "inherit"
});

/** Groupes de champs, dans l'ordre des etapes de l'accueil. */
export const SECTIONS_PROFIL = ["moi", "objectif", "seances", "quotidien", "alimentation"];

/** Champs propres au coaching en ligne : creneaux et lien de synchro. */
function ChampsCoaching({ value, set }) {
  const enLigne = value.coachingMode === "enligne";
  // Le coaching en ligne se suit sur la plateforme, sans l'appli (Marien,
  // 22/12/2026) : le choix n'apparait que pour un client deja en ligne, et
  // reste visible tant que l'ecran est ouvert pour pouvoir y revenir.
  // Des creneaux gardes signalent un ancien client en ligne : il peut y revenir.
  const creneaux = value.slots || [];
  const [dejaEnLigne] = useState(enLigne || creneaux.length > 0);

  const majCreneau = (id, modif) =>
    set({ slots: creneaux.map((s) => (s.id === id ? { ...s, ...modif } : s)) });

  // createdAt est pose a la creation : sans lui, un creneau ajoute
  // aujourd'hui serait compte comme manque sur toutes les semaines
  // passees.
  const ajouterCreneau = () =>
    set({ slots: [...creneaux, { id: uid(), day: "mon", time: "18:30", place: "", createdAt: todayISO() }] });

  const supprimerCreneau = (id) => set({ slots: creneaux.filter((s) => s.id !== id) });

  if (!dejaEnLigne) return null;
  return (
    <>
      <Field label="Type de coaching">
        <SelectInput
          options={COACHING_MODES}
          value={value.coachingMode || "presentiel"}
          onChange={(e) => set({ coachingMode: e.target.value })}
        />
        <p style={styleAide}>
          {enLigne
            ? "Mode en ligne : créneaux, pointage comparé au créneau, bouton semaine difficile et alerte coach activés."
            : "Mode présentiel : l'application fonctionne comme avant."}
        </p>
      </Field>

      {enLigne && (
        <div
          style={{
            borderTop: `1px solid ${COLORS.border}`,
            paddingTop: 14,
            marginBottom: 14
          }}
        >
          <div
            style={{
              fontSize: 14.5,
              fontWeight: 600,
              color: COLORS.text,
              marginBottom: 4
            }}
          >
            Mes créneaux d'entraînement
          </div>
          <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "0 0 10px", lineHeight: 1.45 }}>
            Jour, heure et lieu de chaque séance de la semaine. C'est la référence à laquelle ton pointage est
            comparé.
          </p>

          {creneaux.length === 0 && (
            <p style={{ fontSize: 12, color: COLORS.textMuted, margin: "0 0 10px" }}>Aucun créneau pour l'instant.</p>
          )}

          {creneaux.map((s) => (
            <div key={s.id} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 14 }}>
              <SelectInput
                options={JOURS_SEMAINE.map((d) => ({ id: d.id, label: d.label }))}
                value={s.day}
                onChange={(e) => majCreneau(s.id, { day: e.target.value })}
                style={{ flex: "1 1 96px", minWidth: 0, padding: "9px 8px", fontSize: 13 }}
              />
              <TextInput
                type="time"
                value={s.time || ""}
                onChange={(e) => majCreneau(s.id, { time: e.target.value })}
                style={{ flex: "0 0 104px", padding: "9px 8px", fontSize: 13 }}
              />
              <IconBtn danger libelle={TEXTES_REGLAGES.supprimerCreneau} onClick={() => supprimerCreneau(s.id)}>
                <Trash2 size={17} />
              </IconBtn>
              <TextInput
                value={s.place || ""}
                placeholder="Lieu"
                onChange={(e) => majCreneau(s.id, { place: e.target.value })}
                style={{ flex: "1 1 100%", padding: "9px 12px" }}
              />
            </div>
          ))}

          <Btn
            variant="ghost"
            icon={Plus}
            onClick={ajouterCreneau}
            style={{ width: "100%", padding: "9px 12px", fontSize: 13 }}
          >
            Ajouter un créneau
          </Btn>
        </div>
      )}

      {enLigne && (
        /* TEXTE-NOUVEAU
           Synchro activee d'office pour le coaching en ligne (4 octobre
           2026) : le champ « lien de synchro » disparait, le client doit
           savoir ce qui part chez son coach. */
        <p data-synchro-coach style={styleAide}>
          Coaching en ligne : tes pointages, tes séances (durée, RPE, note) et les alertes de créneaux sont envoyés
          automatiquement au tableau de bord de ton coach, qui est prévenu si deux séances sont manquées.
        </p>
        /* FIN-TEXTE-NOUVEAU */
      )}
    </>
  );
}

/**
 * `sections` : les groupes a afficher (tous par defaut). L'accueil en montre
 * un par etape, les Réglages un par section repliee ; les champs, leurs
 * libelles et ce qu'ils enregistrent sont les memes partout.
 */
export function ChampsProfil({ value, onChange, sections = SECTIONS_PROFIL }) {
  const montre = (id) => sections.includes(id);
  const set = (modif) => onChange({ ...value, ...modif });

  /*
   * Toute modification d'un des deux axes ecrit les DEUX champs.
   *
   * Sans cela, un client passe en keto AVANT la scission — dont le keto
   * vit encore dans l'ancien champ `dietType` — perdrait sa repartition
   * en choisissant simplement « végétarien » : le nouveau `dietType`
   * ecraserait l'ancien. Normaliser a la premiere modification evite ce
   * cas, et il n'est pas rattrapable apres coup.
   */
  const poserRegime = (modif) =>
    set({
      dietType: modif.dietType ?? restrictionDuProfil(value),
      repartitionMacros: modif.repartitionMacros ?? repartitionDuProfil(value)
    });

  /** Un champ vide redevient vide, pas zero : « 0 kg » serait un mensonge. */
  const nombre = (transforme) => (e) => (e.target.value ? transforme(e.target.value) : "");

  return (
    <div>
      {montre("moi") && (
        <>
          <Field label="Prénom (optionnel)">
            <TextInput value={value.name || ""} onChange={(e) => set({ name: e.target.value })} />
          </Field>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Sexe">
              <SelectInput
                options={[
                  { id: "homme", label: "Homme" },
                  { id: "femme", label: "Femme" }
                ]}
                value={value.sex || "homme"}
                onChange={(e) => set({ sex: e.target.value })}
              />
            </Field>
            <Field label="Âge">
              <NumberInput value={value.age || ""} onChange={(e) => set({ age: nombre(parseInt)(e) })} />
            </Field>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <Field label="Taille (cm)">
              <NumberInput decimal value={value.heightCm || ""} onChange={(e) => set({ heightCm: nombre(parseFloat)(e) })} onBlur={() => set({ heightCm: tailleEnCm(value.heightCm) })} />
            </Field>
            {value.formule !== FORMULE_FEU_VERT && (
              <Field label="Poids de départ (kg)">
                <NumberInput
                  step="0.1"
                  value={value.startWeightKg || ""}
                  onChange={(e) => set({ startWeightKg: nombre(parseFloat)(e) })}
                />
              </Field>
            )}
          </div>
        </>
      )}

      {montre("objectif") && (
        <>
          <Field label="Objectif">
            <SelectInput options={GOALS} value={value.goal || "maintien"} onChange={(e) => set({ goal: e.target.value })} />
          </Field>

          {/* TEXTE-NOUVEAU
              Ajoute apres la bascule, donc absent de index.html : la direction
              de l'objectif « performance ». Un pratiquant de force est en
              performance ET en prise ou en seche ; jusqu'ici il devait choisir
              entre les deux. Ce bloc ne s'affiche que sur cet objectif.
          */}
          {value.goal === "performance" && (
            <Field label="Direction">
              <SelectInput
                options={PERFORMANCE_DIRECTIONS}
                value={value.performanceDirection || "maintien"}
                onChange={(e) => set({ performanceDirection: e.target.value })}
              />
              <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 0", lineHeight: 1.45 }}>
                En sèche, le déficit reste volontairement doux et les protéines montent : l'objectif est de
                perdre du poids sans perdre de force.
              </p>
            </Field>
          )}
          {/* FIN-TEXTE-NOUVEAU */}

          {value.formule !== FORMULE_FEU_VERT && (
            <Field label="Poids objectif (kg, optionnel)">
              <NumberInput
                step="0.1"
                value={value.targetWeightKg || ""}
                onChange={(e) => set({ targetWeightKg: nombre(parseFloat)(e) })}
              />
            </Field>
          )}
          <Field label="Activité sportive (hors métier)">
            <SelectInput
              options={ACTIVITY_LEVELS}
              value={value.activityLevel || "leger"}
              onChange={(e) => set({ activityLevel: e.target.value })}
            />
          </Field>

          <Field label="Type de métier">
            <SelectInput
              options={TYPES_METIER}
              value={value.jobType || "sedentaire"}
              onChange={(e) => set({ jobType: e.target.value })}
            />
          </Field>
        </>
      )}

      {montre("seances") && (
        <>
          <Field label="Séances / semaine visées">
            <NumberInput
              value={value.weeklyWorkoutTarget || ""}
              onChange={(e) => set({ weeklyWorkoutTarget: nombre(parseInt)(e) })}
            />
          </Field>
          {value.formule !== FORMULE_FEU_VERT && (
          <Field label="Où se passent tes séances">
            <SelectInput
              options={TRAINING_MODES}
              value={value.trainingMode || "app"}
              onChange={(e) => set({ trainingMode: e.target.value })}
            />
            <p style={styleAide}>
              {value.trainingMode === "sheets"
                ? "Ton programme et tes charges se remplissent dans le Google Sheets du coach. L'appli ne garde que le pointage des séances, pour le bilan hebdo."
                : "Tu construis et remplis tes séances directement dans l'application."}
            </p>
          </Field>

          )}

          {value.formule !== FORMULE_FEU_VERT && value.trainingMode === "sheets" && (
            <Field label="Lien Google Sheets de mon programme">
              <TextInput
                value={value.sheetsUrl || ""}
                type="url"
                placeholder="https://docs.google.com/spreadsheets/..."
                onChange={(e) => set({ sheetsUrl: e.target.value.trim() })}
              />
            </Field>
          )}

          <ChampsCoaching value={value} set={set} />
        </>
      )}

      {montre("quotidien") && (
        <>
          <Field label="Objectif sommeil (h/nuit)">
            <NumberInput
              step="0.5"
              value={value.targetSleepHours || ""}
              onChange={(e) => set({ targetSleepHours: nombre(parseFloat)(e) })}
            />
          </Field>

          <Field label="Objectif pas / jour">
            <NumberInput
              step="500"
              value={value.targetSteps || ""}
              onChange={(e) => set({ targetSteps: nombre(parseInt)(e) })}
            />
          </Field>

          <Field label="Objectif hydratation (L / jour)">
            <NumberInput
              step="0.25"
              value={value.targetWaterL || ""}
              onChange={(e) => set({ targetWaterL: nombre(parseFloat)(e) })}
            />
          </Field>
        </>
      )}

      {montre("alimentation") && (
        <>
          {/* TEXTE-NOUVEAU
              Un seul menu mélangeait deux questions sans rapport : ce que le
              client ne mange pas, et comment il répartit ses macros. La moitié
              des combinaisons était donc inexprimable — un végétarien qui veut
              monter ses protéines devait choisir entre les deux. Les deux menus
              ci-dessous sont nouveaux, ainsi que les phrases qui expliquent au
              client ce que ses réglages changent pour lui et l'avertissement
              quand deux choix raisonnables se cumulent mal.
          */}
          <Field label="Régime alimentaire">
            <SelectInput
              options={RESTRICTIONS}
              value={restrictionDuProfil(value)}
              onChange={(e) => poserRegime({ dietType: e.target.value })}
            />
            <p style={styleAide}>Ce que tu ne manges pas. Filtre les aliments proposés.</p>
          </Field>

          <Field label="Répartition des macros">
            <SelectInput
              options={REPARTITIONS}
              value={repartitionDuProfil(value)}
              onChange={(e) => poserRegime({ repartitionMacros: e.target.value })}
            />
            <p style={styleAide}>
              Comment tes calories se répartissent. Ton total calorique, lui, ne change jamais : il dépend de
              ton corps et de ton objectif, pas de ta répartition.
            </p>
          </Field>

          {descriptionRegime(value).map((phrase) => (
            <p key={phrase} style={{ ...styleAide, margin: "0 0 10px" }}>
              {phrase}
            </p>
          ))}

          {alerteRegime(value, regimeOk) && (
            <p
              style={{
                fontSize: 12,
                color: COLORS.warn,
                lineHeight: 1.5,
                margin: "0 0 12px",
                padding: "9px 11px",
                border: `1px solid ${COLORS.warn}44`,
                borderRadius: 9
              }}
            >
              {alerteRegime(value, regimeOk)}
            </p>
          )}
          {/* FIN-TEXTE-NOUVEAU */}

          {/* Contraintes cumulables avec le regime (halal, casher, sans alcool,
              flexitarien), reprises de l'app Neiram le 24/10/2026
              (lib/regimes.js, CONTRAINTES_ALIM). Elles filtrent les aliments
              et la consigne du Coach IA, jamais les objectifs du coach. */}
          <Field label={TEXTES_CONTRAINTES_ALIM.titre}>
            <div data-contraintes-alim style={styleContraintes}>
              {CONTRAINTES_ALIM.map((c) => {
                const actuelles = Array.isArray(value.contraintesAlim) ? value.contraintesAlim : [];
                const coche = actuelles.includes(c.id);
                return (
                  <button
                    type="button"
                    key={c.id}
                    data-contrainte={c.id}
                    aria-pressed={coche}
                    onClick={() => set({ contraintesAlim: coche ? actuelles.filter((x) => x !== c.id) : [...actuelles, c.id] })}
                    style={stylePuceContrainte(coche)}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <p style={styleAide}>{TEXTES_CONTRAINTES_ALIM.aide}</p>
          </Field>

          <Field label="Allergies / intolérances">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
              {TOUS_LES_ALLERGENES.map((a) => {
                const coche = (value.allergies || []).includes(a.id);
                return (
                  <label
                    key={a.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      background: COLORS.bgAlt,
                      border: `1px solid ${coche ? COLORS.gold : COLORS.border}`,
                      borderRadius: 10,
                      minHeight: 46,
                      padding: "6px 10px",
                      cursor: "pointer"
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={coche}
                      onChange={(e) => {
                        const actuelles = value.allergies || [];
                        set({
                          allergies: e.target.checked
                            ? [...actuelles, a.id]
                            : actuelles.filter((x) => x !== a.id)
                        });
                      }}
                      style={{ width: 18, height: 18, flexShrink: 0, accentColor: COLORS.gold }}
                    />
                    <span style={{ fontSize: 13, color: coche ? COLORS.text : COLORS.textMuted }}>{a.label}</span>
                  </label>
                );
              })}
            </div>
          </Field>
          {/* TEXTE-NOUVEAU
              Habitude de pesee, ajoutee apres un constat en production : sur
              « pates », « riz » et « lentilles », la fiche cuite sortait en
              premier, mais la fiche crue sortait en premier sur « quinoa ». Un
              client ne pouvait prendre aucune habitude fiable, et celui qui
              prenait le premier resultat pouvait loguer moins de la moitie de
              ce qu'il mangeait.
          */}
          <Field label="Comment tu pèses tes féculents">
            <SelectInput
              options={HABITUDES_PESEE}
              value={value.weighsStaples || ""}
              onChange={(e) => set({ weighsStaples: e.target.value })}
            />
            <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 0", lineHeight: 1.45 }}>
              Riz, pâtes, lentilles : 100 g crus valent trois fois 100 g cuits. Dis-le une fois, et les bonnes
              fiches remonteront en premier dans la recherche.
            </p>
          </Field>
          {/* FIN-TEXTE-NOUVEAU */}
        </>
      )}
    </div>
  );
}
