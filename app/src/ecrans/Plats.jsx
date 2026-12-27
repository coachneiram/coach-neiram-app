/**
 * Section « Mes plats » de l'ecran Repas.
 *
 * Portage fidele de PlatsSection (index.html, ligne 2505).
 *
 * Ces plats sont les repas habituels du client, enregistres une fois pour
 * etre re-saisis en un geste depuis le Journal. C'est ce qui fait qu'un
 * suivi alimentaire tient dans la duree : personne ne retape les macros de
 * son petit-dejeuner tous les matins.
 *
 * Refonte du 22 decembre 2026 : les plats d'abord, une seule action jaune
 * (« Ajouter un plat », qui demande ensuite comment), et les recettes dans
 * leurs propres pages.
 *
 * L'import ouvre le meme selecteur d'aliments que le Journal : recherche
 * par nom, photo de l'assiette, ou code-barres. C'est ce qui evite de
 * retaper les macros d'une etiquette a la main.
 *
 * REGRESSION DE LA BASCULE : ce bouton avait ete laisse en attente, sans
 * rien derriere. Il annoncait « recherche, photo IA ou code-barres » et
 * n'ouvrait rien du tout.
 */

import { useMemo, useState } from "react";
import { COLORS } from "../tokens.js";
import { num } from "../lib/dates.js";
import {
  Btn,
  EmptyState,
  Field,
  IconBtn,
  Modal,
  NumberInput,
  TextInput
} from "../ui/primitives.jsx";
import { BookOpen, Pencil, Plus, Search, Trash2, UtensilsCrossed, X } from "../ui/icones.jsx";
import { ChefHat } from "../ui/icones-refonte.jsx";
import { LigneAction, TuilesSousPages } from "../ui/SousPage.jsx";
import { fmtNombre } from "../lib/explorateur.js";
import { filtrerContraintes } from "../lib/plan-repas.js";
import { RECETTES_COACH } from "../lib/recettes-coach-catalogue.js";
import { recettesPourClient } from "../lib/recettes-coach.js";
import { lireRecettes } from "../lib/repas-types.js";
import { TEXTES_REPAS as T } from "../lib/textes-ecrans.js";
import { RechercheAliment } from "./RechercheAliment.jsx";
import { Recettes } from "./Recettes.jsx";
import { RecettesCoach } from "./RecettesCoach.jsx";
import { ZoneDictee } from "../ui/Dictee.jsx";
import { platDepuisEstimation } from "../lib/dictee-saisie.js";

/** Plats montres avant « Voir les N plats » : au-dela, on cherche. */
const PLATS_VISIBLES = 8;

export function Plats({ api, habitudePesee, profile }) {
  // Une recette du coach ajoutee doit apparaitre tout de suite dans « Mes
  // recettes », qui lit sa liste a l'ouverture : on la fait relire.
  const [versionRecettes, setVersionRecettes] = useState(0);
  const [modalOuverte, setModalOuverte] = useState(false);
  const [importOuvert, setImportOuvert] = useState(false);
  const [edition, setEdition] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [toutVoir, setToutVoir] = useState(false);
  // « Ajouter un plat » : une question (comment ?), puis l'ecran qui convient.
  const [choixOuvert, setChoixOuvert] = useState(false);
  // Un nouvel objet ouvre la page « Mes recettes » sur une recette vide.
  const [demandeTuile, setDemandeTuile] = useState(null);
  // Relit le nombre de recettes apres un ajout ou une suppression.
  const [, setVersionListe] = useState(0);

  /**
   * Un aliment choisi devient un plat.
   *
   * L'aliment est repris TEL QUEL, comme dans l'application d'origine :
   * le nom porte deja la quantite (« Riz basmati (100 g) ») et le champ
   * grams va avec. J'avais d'abord retire grams en pensant bien faire —
   * ca laissait un plat dont le nom annonce 100 g sans que l'app le
   * sache, donc impossible a re-echelonner ensuite.
   */
  const importer = async (aliment) => {
    await api.add(aliment);
    setImportOuvert(false);
  };

  const nouveau = () => {
    setEdition({ id: null, name: "", calories: "", protein: "", carbs: "", fat: "" });
    setModalOuverte(true);
  };

  // Plat dicte : la fiche s'ouvre remplie, le client verifie et enregistre.
  const dicte = (estimation) => {
    setChoixOuvert(false);
    setEdition(platDepuisEstimation(estimation));
    setModalOuverte(true);
  };

  const modifier = (plat) => {
    setEdition(plat);
    setModalOuverte(true);
  };

  const enregistrer = async () => {
    const payload = {
      ...edition,
      calories: num(edition.calories),
      protein: num(edition.protein),
      carbs: num(edition.carbs),
      fat: num(edition.fat)
    };
    delete payload.id;
    if (edition.id) await api.update(edition.id, payload);
    else await api.add(payload);
    setModalOuverte(false);
  };

  // Tri alphabetique avec localeCompare : sans lui, « Œufs » et « Épinards »
  // se retrouveraient apres « Zucchini ».
  const plats = [...api.items]
    .filter((d) => d.name.toLowerCase().includes(recherche.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Une recherche montre tout ; sinon la liste s'arrete a huit plats.
  const affiches = toutVoir || recherche ? plats : plats.slice(0, PLATS_VISIBLES);

  const nbRecettesCoach = useMemo(() => filtrerContraintes(recettesPourClient(RECETTES_COACH, profile, "pour-toi"), profile).length, [profile]);
  const nbRecettes = lireRecettes().length;

  // Le choix d'une voie ferme la fenetre « Ajouter un plat ».
  const choisir = (suite) => () => {
    setChoixOuvert(false);
    suite();
  };

  return (
    <div className="pile" data-mes-plats>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {api.items.length > 0 && (
          <Btn icon={Plus} onClick={() => setChoixOuvert(true)} style={{ width: "100%" }}>
            {T.ajouterPlat}
          </Btn>
        )}
        {api.items.length > 0 && (
          <div style={{ position: "relative" }}>
            <Search size={17} color={COLORS.textFaint} style={{ position: "absolute", left: 13, top: 14, pointerEvents: "none" }} />
            <TextInput
              type="search"
              placeholder={T.chercherPlat}
              aria-label={T.chercherPlat}
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              style={{ paddingLeft: 40 }}
            />
          </div>
        )}
      </div>

      {api.items.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          message="Aucun plat enregistré. Ajoute tes plats habituels pour les retrouver rapidement dans ton journal."
          ctaLabel={T.ajouterPlat}
          onCta={() => setChoixOuvert(true)}
          iconeCta={Plus}
        />
      ) : plats.length === 0 ? (
        <p style={{ fontSize: 14, color: COLORS.textMuted, margin: 0 }}>{T.aucunResultat(recherche)}</p>
      ) : (
        <div>
          <ul className="liste-lignes" style={{ listStyle: "none", margin: 0 }}>
            {affiches.map((d) => (
              <li key={d.id} style={{ display: "flex", alignItems: "center", minHeight: 64 }}>
                <div style={{ flex: 1, minWidth: 0, padding: "10px 0" }}>
                  <div style={{ fontSize: 14.5, color: COLORS.text, fontWeight: 600, lineHeight: 1.3 }}>{d.name}</div>
                  <div style={{ fontSize: 12.5, color: COLORS.textMuted, marginTop: 4 }}>
                    {fmtNombre(d.calories)} kcal · P {fmtNombre(d.protein, 1)} · G {fmtNombre(d.carbs, 1)} · L {fmtNombre(d.fat, 1)}
                  </div>
                </div>
                <div style={{ display: "flex", marginRight: -12 }}>
                  <IconBtn libelle="Modifier le plat" onClick={() => modifier(d)}>
                    <Pencil size={17} />
                  </IconBtn>
                  <IconBtn libelle="Supprimer" onClick={() => api.remove(d.id)}>
                    <Trash2 size={17} />
                  </IconBtn>
                </div>
              </li>
            ))}
          </ul>
          {affiches.length < plats.length && (
            <Btn variant="ghost" onClick={() => setToutVoir(true)} style={{ width: "100%", marginTop: 12 }}>
              {T.voirTout(plats.length)}
            </Btn>
          )}
        </div>
      )}

      <TuilesSousPages
        demande={demandeTuile}
        tuiles={[
          {
            id: "recettes-coach",
            icone: <ChefHat size={21} />,
            titre: T.recettesCoach,
            detail: T.recettesCoachDetail(nbRecettesCoach),
            contenu: <RecettesCoach profile={profile} onAjoutee={() => setVersionRecettes((v) => v + 1)} />
          },
          {
            id: "mes-recettes",
            icone: <BookOpen size={21} />,
            titre: T.mesRecettes,
            detail: T.mesRecettesDetail(nbRecettes),
            contenu: (
              <Recettes
                key={versionRecettes}
                habitudePesee={habitudePesee}
                nouvelle={demandeTuile}
                onChange={() => setVersionListe((v) => v + 1)}
              />
            )
          }
        ]}
      />

      <Modal open={choixOuvert} onClose={() => setChoixOuvert(false)} title={T.ajouterPlat} iconeFermer={X}>
        <div className="lignes-nues" data-ajouter-plat>
          <LigneAction
            icone={<Search size={20} />}
            titre="Importer un aliment"
            aria-label="Importer un aliment — recherche, photo IA ou code-barres"
            detail={T.importerDetail}
            onClick={choisir(() => setImportOuvert(true))}
          />
          <LigneAction icone={<Pencil size={20} />} titre="Nouveau plat" detail={T.aLaMainDetail} onClick={choisir(nouveau)} />
          <LigneAction
            icone={<BookOpen size={20} />}
            titre={T.nouvelleRecette}
            detail={T.parRecetteDetail}
            onClick={choisir(() => setDemandeTuile({ id: "mes-recettes" }))}
          />
        </div>
        <div style={{ borderTop: `1px solid ${COLORS.border}`, paddingTop: 16 }}>
          <ZoneDictee type="plat" onResultat={dicte} />
        </div>
      </Modal>

      <Modal
        open={importOuvert}
        onClose={() => setImportOuvert(false)}
        title="Importer un aliment"
        iconeFermer={X}
      >
        <RechercheAliment onChoisir={importer} habitudePesee={habitudePesee} />
      </Modal>

      <Modal
        open={modalOuverte}
        onClose={() => setModalOuverte(false)}
        title={edition?.id ? "Modifier le plat" : "Nouveau plat"}
        iconeFermer={X}
      >
        {edition && (
          <div>
            <Field label="Nom">
              <TextInput value={edition.name} onChange={(e) => setEdition({ ...edition, name: e.target.value })} />
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "0 12px" }}>
              <Field label="Kcal">
                <NumberInput decimal
                  value={edition.calories}
                  onChange={(e) => setEdition({ ...edition, calories: e.target.value })}
                />
              </Field>
              <Field label="P (g)">
                <NumberInput decimal
                  value={edition.protein}
                  onChange={(e) => setEdition({ ...edition, protein: e.target.value })}
                />
              </Field>
              <Field label="G (g)">
                <NumberInput decimal value={edition.carbs} onChange={(e) => setEdition({ ...edition, carbs: e.target.value })} />
              </Field>
              <Field label="L (g)">
                <NumberInput decimal value={edition.fat} onChange={(e) => setEdition({ ...edition, fat: e.target.value })} />
              </Field>
            </div>
            <Btn onClick={enregistrer} style={{ width: "100%", marginTop: 8 }}>
              Enregistrer
            </Btn>
          </div>
        )}
      </Modal>
    </div>
  );
}
