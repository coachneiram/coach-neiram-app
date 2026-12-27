/**
 * Recettes : composer un plat cuisine ingredient par ingredient.
 *
 * Demande du coach : la cliente prepare une quiche ou une pizza, entre
 * 200 g de lardons, 100 g de lait, et l'application calcule les calories —
 * de la recette entiere, puis d'une part.
 *
 * Une recette est enregistree comme un repas type (voir enregistrerRecette
 * dans lib/repas-types.js) : elle se reprend depuis le Journal, onglet
 * Repas, avec l'editeur qui demande combien de parts on mange. Cet ecran ne
 * fait que la COMPOSER, sans passer par le journal du jour — c'est ce qui
 * manquait : saisir la quiche entiere dans son dejeuner pour l'enregistrer
 * la comptait dans la journee.
 *
 * Les ingredients passent par le meme selecteur que le Journal : recherche
 * par nom, photo ou code-barres, quantite en grammes.
 */

import { useEffect, useState } from "react";
import { COLORS } from "../tokens.js";
import { num } from "../lib/dates.js";
import {
  enregistrerRecette,
  estRecette,
  lignesParParts,
  lireRecettes,
  lireRepasTypes,
  supprimerRepasType,
  totauxParPortion,
  totauxRepasType
} from "../lib/repas-types.js";
import { Btn, EmptyState, Field, IconBtn, LienTuto, Modal, NumberInput, STYLE_LIGNE_TUTO, TextInput } from "../ui/primitives.jsx";
import { BookOpen, Pencil, Plus, Trash2, X } from "../ui/icones.jsx";
import { RechercheAliment } from "./RechercheAliment.jsx";
import { ZoneDictee } from "../ui/Dictee.jsx";
import { TEXTES_REPAS } from "../lib/textes-ecrans.js";
import { completerRecette } from "../lib/dictee-saisie.js";

const macros = (t) => `${Math.round(t.kcal)} kcal · P ${Math.round(t.p)} · G ${Math.round(t.c)} · L ${Math.round(t.f)}`;

/* TEXTE-NOUVEAU
   Ecran ajoute apres la bascule, a la demande du coach : composer une
   recette (quiche, pizza, gateau) a partir de ses ingredients et de son
   nombre de parts, et voir ce que coutent 1, 2, 3 parts ou la recette
   entiere. Aucun de ces libelles n'existe dans index.html, qui n'avait pas
   cette fonction. Tout le texte des recettes est dans ce bloc, y compris le
   tableau des parts que reprend l'editeur du Journal. */

/**
 * Calories et macros pour 1, 2, 3 parts et la recette entiere.
 *
 * Avec `onChoisir`, chaque ligne se touche pour choisir ce qu'on mange
 * (editeur du Journal) ; sans, c'est un simple tableau (editeur de
 * recette). `choisi` met en valeur la ligne qui correspond a la saisie.
 */
export function TableauParts({ total, parts, choisi, onChoisir }) {
  const lignes = lignesParParts(total, parts);
  if (!lignes.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {lignes.map((l) => {
        const actif = choisi != null && Math.abs(num(choisi) - l.parts) < 1e-9;
        const libelle = l.entiere ? `Recette entière (${l.parts} parts)` : `${l.parts} part${l.parts > 1 ? "s" : ""}`;
        const contenu = (
          <>
            <span style={{ fontWeight: 600, color: actif ? COLORS.gold : COLORS.text }}>{libelle}</span>
            <span style={{ fontVariantNumeric: "tabular-nums", color: actif ? COLORS.gold : COLORS.textMuted, textAlign: "right" }}>
              {macros(l)}
            </span>
          </>
        );
        const style = {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          minHeight: 44,
          padding: "7px 12px",
          borderRadius: 10,
          fontSize: 13,
          border: `1px solid ${actif ? COLORS.gold : COLORS.border}`,
          background: actif ? `${COLORS.gold}1A` : "none",
          width: "100%",
          textAlign: "left"
        };
        return onChoisir ? (
          <button key={l.parts} onClick={() => onChoisir(l.parts)} style={{ ...style, cursor: "pointer" }}>
            {contenu}
          </button>
        ) : (
          <div key={l.parts} style={style}>
            {contenu}
          </div>
        );
      })}
    </div>
  );
}

/**
 * `nouvelle` : un objet ouvre d'emblee l'editeur sur une recette vide
 * (« Nouvelle recette » depuis « Ajouter un plat »). `onChange` previent
 * l'ecran parent quand la liste change.
 */
export function Recettes({ habitudePesee, nouvelle, onChange }) {
  const [recettes, setRecettes] = useState(() => lireRecettes());
  const [edition, setEdition] = useState(null);
  const [choixIngredient, setChoixIngredient] = useState(false);

  const ouvrir = (recette) => {
    setEdition(
      recette
        ? { id: recette.id, nom: recette.name, portions: String(recette.portions || 1), ingredients: recette.items || [] }
        : { id: null, nom: "", portions: "", ingredients: [] }
    );
    // Une recette neuve n'a encore rien : autant ouvrir directement la
    // recherche du premier ingredient.
    setChoixIngredient(!recette);
  };

  useEffect(() => {
    if (nouvelle) ouvrir(null);
  }, [nouvelle]);

  const fermer = () => {
    setEdition(null);
    setChoixIngredient(false);
  };

  const ajouterIngredient = (aliment) => {
    setEdition((e) => ({ ...e, ingredients: [...e.ingredients, aliment] }));
    setChoixIngredient(false);
  };

  // Recette dictee : nom, parts et ingredients a verifier avant d'enregistrer.
  const dicte = (recette) => {
    setEdition((e) => completerRecette(e, recette));
    setChoixIngredient(false);
  };

  const retirerIngredient = (index) =>
    setEdition((e) => ({ ...e, ingredients: e.ingredients.filter((_, k) => k !== index) }));

  const enregistrer = () => {
    const liste = enregistrerRecette(lireRepasTypes(), {
      id: edition.id,
      nom: edition.nom,
      ingredients: edition.ingredients,
      portions: edition.portions
    });
    setRecettes(liste.filter(estRecette));
    if (onChange) onChange();
    fermer();
  };

  const supprimer = (recette) => {
    if (!window.confirm(`Supprimer la recette « ${recette.name} » ?`)) return;
    setRecettes(supprimerRepasType(lireRepasTypes(), recette.id).filter(estRecette));
    if (onChange) onChange();
  };

  const parts = edition ? Math.max(1, Math.round(num(edition.portions) || 1)) : 1;
  const total = edition ? totauxRepasType({ items: edition.ingredients }) : null;
  const valide = Boolean(edition && edition.nom.trim() && edition.ingredients.length && num(edition.portions) >= 1);

  return (
    <div data-mes-recettes>
      <div style={STYLE_LIGNE_TUTO}>
        <Btn icon={Plus} onClick={() => ouvrir(null)} style={{ flex: 1 }}>
          Nouvelle recette
        </Btn>
        <LienTuto id="recette-maison" />
      </div>

      {recettes.length === 0 ? (
        <EmptyState icon={BookOpen} message={TEXTES_REPAS.recettesVides} />
      ) : (
        <div style={{ marginTop: 20 }}>
          <ul className="liste-lignes" style={{ listStyle: "none", margin: 0 }}>
            {recettes.map((r) => (
              <li key={r.id} style={{ display: "flex", alignItems: "center", minHeight: 64 }}>
                <div style={{ flex: 1, minWidth: 0, padding: "10px 0" }}>
                  <div style={{ fontSize: 14.5, color: COLORS.text, fontWeight: 600, lineHeight: 1.3 }}>{r.name}</div>
                  <div style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 4 }}>
                    {macros(totauxParPortion(r))} par part · {r.portions} part{r.portions > 1 ? "s" : ""}
                  </div>
                </div>
                <div style={{ display: "flex", marginRight: -12 }}>
                  <IconBtn libelle="Modifier la recette" onClick={() => ouvrir(r)}>
                    <Pencil size={17} />
                  </IconBtn>
                  <IconBtn libelle="Supprimer la recette" onClick={() => supprimer(r)}>
                    <Trash2 size={17} />
                  </IconBtn>
                </div>
              </li>
            ))}
          </ul>
          <p style={{ fontSize: 12.5, color: COLORS.textMuted, margin: "12px 0 0", lineHeight: 1.5 }}>
            Pour en manger : dans le Journal, « + ajouter » puis l'onglet Repas. L'app te demande combien de parts.
          </p>
        </div>
      )}

      <Modal
        open={!!edition}
        onClose={fermer}
        title={edition?.id ? "Modifier la recette" : "Nouvelle recette"}
        iconeFermer={X}
      >
        {edition && (
          <div>
            <ZoneDictee key={edition.id || "nouvelle"} type="recette" onResultat={dicte} />
            <Field label="Nom de la recette">
              <TextInput
                placeholder="Ex : Quiche lorraine, pizza maison..."
                value={edition.nom}
                onChange={(e) => setEdition({ ...edition, nom: e.target.value })}
              />
            </Field>
            <Field label="Nombre de parts">
              <NumberInput decimal
                min="1"
                step="1"
                placeholder="Ex : 6"
                value={edition.portions}
                onChange={(e) => setEdition({ ...edition, portions: e.target.value })}
              />
              <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 0", lineHeight: 1.45 }}>
                Combien de parts donne la recette entière ? L'app divisera pour toi.
              </p>
            </Field>

            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: COLORS.textMuted,
                marginBottom: 8
              }}
            >
              Ingrédients de la recette entière
            </div>

            {edition.ingredients.length === 0 ? (
              <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "0 0 10px", lineHeight: 1.5 }}>
                Ajoute chaque ingrédient avec la quantité utilisée pour TOUTE la recette : 200 g de lardons, 100 g
                de lait...
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
                {edition.ingredients.map((it, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      background: COLORS.bgAlt,
                      borderRadius: 8,
                      padding: "8px 10px"
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: COLORS.text }}>{it.name}</div>
                      <div style={{ fontSize: 12, color: COLORS.textFaint, fontVariantNumeric: "tabular-nums" }}>
                        {macros({ kcal: num(it.calories), p: num(it.protein), c: num(it.carbs), f: num(it.fat) })}
                      </div>
                    </div>
                    <IconBtn danger libelle="Retirer l'ingrédient" onClick={() => retirerIngredient(i)}>
                      <Trash2 size={14} />
                    </IconBtn>
                  </div>
                ))}
              </div>
            )}

            {choixIngredient ? (
              <div
                style={{
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 10,
                  padding: 10,
                  marginBottom: 12
                }}
              >
                <RechercheAliment onChoisir={ajouterIngredient} habitudePesee={habitudePesee} />
                <Btn
                  variant="ghost"
                  onClick={() => setChoixIngredient(false)}
                  style={{ width: "100%", marginTop: 10 }}
                >
                  Annuler cet ingrédient
                </Btn>
              </div>
            ) : (
              <Btn variant="ghost" icon={Plus} onClick={() => setChoixIngredient(true)} style={{ width: "100%" }}>
                Ajouter un ingrédient
              </Btn>
            )}

            {edition.ingredients.length > 0 && (
              <div
                style={{
                  background: `${COLORS.gold}14`,
                  border: `1px solid ${COLORS.gold}44`,
                  borderRadius: 10,
                  padding: 12,
                  marginTop: 12,
                  fontSize: 12
                }}
              >
                {parts > 1 ? (
                  <TableauParts total={total} parts={parts} />
                ) : (
                  <div style={{ color: COLORS.textMuted, fontVariantNumeric: "tabular-nums" }}>Recette entière : {macros(total)}</div>
                )}
              </div>
            )}

            <Btn onClick={enregistrer} disabled={!valide} style={{ width: "100%", marginTop: 12 }}>
              Enregistrer la recette
            </Btn>
          </div>
        )}
      </Modal>
    </div>
  );
  /* FIN-TEXTE-NOUVEAU */
}
