/**
 * Fiche d'un exercice (refonte du 22 décembre 2026) : le mouvement en 3D
 * avec les muscles qui travaillent en rouge, puis comment le faire.
 *
 * Ordre voulu : on REGARDE d'abord, on lit ensuite, et seulement ce dont on
 * a besoin (réglages et erreurs repliés). Les textes et le corps 3D se
 * chargent à l'ouverture. Si la 3D échoue (vieux téléphone, hors ligne),
 * la fiche reste lisible.
 *
 * La fiche s'ouvre par-dessus les fenêtres (séance, bibliothèque) : voir
 * .fiche-exercice dans styles.css.
 */

import { Component, lazy, Suspense, useEffect, useState } from "react";
import { COLORS, POLICES } from "../tokens.js";
import { LIBELLES_MUSCLES } from "../anatomie/correspondance.js";
import { aUneFiche, chargerFiche, mouvementDe, nomPourMouvement, TEXTES_FICHE as T, videoDe, modelesDe } from "../lib/fiches-exercices.js";
import { REL_LIEN_EXTERNE } from "../lib/passeport-plateforme.js";
import { charger } from "../lib/stockage.js";
import { ChevronRight } from "./icones.jsx";
import { Personne } from "./icones-seances.jsx";
import { Repli, SousPage } from "./SousPage.jsx";

const Mouvement3D = lazy(() => import("../anatomie/Mouvement3D.jsx"));

/** Une erreur dans la 3D ne doit jamais emporter les explications. */
class FiletCorps extends Component {
  constructor(props) {
    super(props);
    this.state = { panne: false };
  }

  static getDerivedStateFromError() {
    return { panne: true };
  }

  render() {
    return this.state.panne ? (
      <>
        <p data-corps-indisponible className="fiche-note">
          {T.sansCorps}
        </p>
        {this.props.secours}
      </>
    ) : (
      this.props.children
    );
  }
}

const sexeDuProfil = () => ((charger("coach_profile", null) || {}).sex === "femme" ? "femme" : "homme");

function Muscles({ titre, cles, principal }) {
  const noms = (cles || []).map((c) => LIBELLES_MUSCLES[c]).filter(Boolean);
  if (!noms.length) return null;
  return (
    <div data-muscles={principal ? "principaux" : "secondaires"}>
      <h4 className="fiche-soustitre">{titre}</h4>
      <div className="fiche-muscles">
        {noms.map((n) => (
          <span key={n} className={principal ? "muscle principal" : "muscle"}>
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Corps 3D et muscles d'un exercice. Rien si le mouvement n'est pas connu. */
export function CorpsExercice({ exercice, sexe }) {
  const mouvement = mouvementDe(exercice);
  if (!mouvement) return null;
  // Le corps 3D porte déjà sa légende : la liste des muscles ne sert que s'il manque.
  const secours = (
    <>
      <Muscles titre={T.principaux} cles={mouvement.principaux} principal />
      <Muscles titre={T.secondaires} cles={mouvement.secondaires} />
    </>
  );
  return (
    <section data-corps-exercice={mouvement.id} className="fiche-corps">
      <FiletCorps key={exercice} secours={secours}>
        <Suspense
          fallback={
            <p className="fiche-note" style={{ minHeight: 320, display: "grid", placeItems: "center" }}>
              {T.chargement}
            </p>
          }
        >
          <Mouvement3D exercice={nomPourMouvement(exercice)} sexe={sexe || sexeDuProfil()} />
        </Suspense>
      </FiletCorps>
    </section>
  );
}

function Lignes({ lignes }) {
  return (
    <ul className="fiche-liste">
      {lignes.map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ul>
  );
}

function ContenuFiche({ nom }) {
  // undefined : en cours de chargement ; null : pas de fiche.
  const [fiche, setFiche] = useState(undefined);
  useEffect(() => {
    let actif = true;
    chargerFiche(nom)
      .catch(() => null)
      .then((f) => actif && setFiche(f));
    return () => {
      actif = false;
    };
  }, [nom]);
  const video = videoDe(nom);
  const modeles = modelesDe(nom);
  return (
    <div data-fiche-exercice={nom} className="fiche-contenu">
      <h3 className="fiche-nom">{nom}</h3>
      <CorpsExercice exercice={nom} />
      {fiche && (
        <section>
          <h3 className="fiche-titre">{T.commentFaire}</h3>
          <ol data-fiche-etapes className="fiche-etapes">
            {fiche.execution.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ol>
          <div style={{ marginTop: 16 }}>
            {fiche.machine && (
              <Repli titre={T.materiel} detail={fiche.materiel} attribut="fiche-materiel">
                <p className="fiche-texte">{fiche.machine}</p>
              </Repli>
            )}
            {modeles.length > 0 && (
              <Repli titre={T.modeles} detail={modeles.map((m) => m.marque).join(", ")} attribut="fiche-modeles">
                <Lignes lignes={modeles.map((m) => `${m.marque} : ${m.modeles.join(", ")}`)} />
              </Repli>
            )}
            {(fiche.reglages || []).length > 0 && (
              <Repli titre={T.reglages} detail={T.points(fiche.reglages.length)} attribut="fiche-reglages">
                <Lignes lignes={fiche.reglages} />
              </Repli>
            )}
            {(fiche.erreurs || []).length > 0 && (
              <Repli titre={T.erreurs} detail={T.combien(fiche.erreurs.length)} attribut="fiche-erreurs">
                <Lignes lignes={fiche.erreurs} />
              </Repli>
            )}
          </div>
        </section>
      )}
      {video && (
        <a data-fiche-video href={video} target="_blank" rel={REL_LIEN_EXTERNE} className="fiche-video">
          {T.video}
          <ChevronRight size={16} />
        </a>
      )}
      {fiche && <p className="fiche-note">{T.avertissement}</p>}
    </div>
  );
}

/** Sous-page de la fiche. `nom` vide : fermée. */
export function FicheExercice({ nom, onFermer }) {
  return (
    <div className="fiche-exercice">
      <SousPage open={!!nom} onClose={onFermer} titre={T.titre}>
        {nom ? <ContenuFiche key={nom} nom={nom} /> : null}
      </SousPage>
    </div>
  );
}

/**
 * Bouton « Voir le mouvement ». Rien si l'exercice n'a ni fiche, ni
 * mouvement, ni vidéo : un bouton qui ouvre une page vide n'aide personne.
 */
export function BoutonMouvement({ nom, onVoir, court = false, style }) {
  if (!aUneFiche(nom)) return null;
  return (
    <button
      type="button"
      data-voir-mouvement={nom}
      aria-label={T.ariaOuvrir(nom)}
      onClick={(e) => {
        e.stopPropagation();
        onVoir(nom);
      }}
      className="bouton-mouvement"
      style={{ fontFamily: POLICES.texte, color: COLORS.text, ...style }}
    >
      <Personne size={18} />
      <span>{court ? T.ouvrirCourt : T.ouvrir}</span>
    </button>
  );
}
