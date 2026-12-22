/**
 * Sous-pages, tuiles et « En savoir plus » (version 1.3.2).
 *
 * Retour d'un createur (19/12/2026) sur les captures de la fiche : « trop
 * d'infos, je comprends pas ». Les ecrans les plus charges (Journal,
 * Seances, Menu) gardent l'essentiel ; le reste s'ouvre en tapant :
 *  - <TuilesSousPages> : une grille de tuiles (icone, titre, une ligne
 *    d'etat) ; chaque tuile ouvre une <SousPage> plein ecran ;
 *  - <SousPage> : page plein ecran avec un bouton retour. Elle s'inscrit
 *    dans la pile des fenetres : le retour Android et Echap la ferment ;
 *  - <EnSavoirPlus> : un paragraphe d'explication replie derriere un lien.
 *
 * Aucune donnee n'est deplacee : les cartes affichees dans une sous-page
 * sont les memes composants qu'avant, avec les memes cles de stockage.
 *
 * Pas de transform residuel sur la sous-page : un parent transforme
 * deviendrait le repere des fenetres modales (position: fixed) qu'elle
 * contient, et elles defileraient avec le contenu.
 *
 * 2e passe (meme version) : la sous-page sort aussi en glissant (160 ms),
 * sauf si le systeme demande de reduire les animations (lib/mouvement.js) ;
 * elle est alors retiree tout de suite.
 */

/**
 * Garde un element monte le temps de son animation de sortie.
 * Rend { monte, sortie } : `monte` tant qu'il faut l'afficher, `sortie`
 * pendant l'animation de fermeture.
 */
export function usePresence(open, duree = MOUVEMENT.sortie) {
  const [monte, setMonte] = useState(open);
  useEffect(() => {
    if (open) {
      setMonte(true);
      return undefined;
    }
    const d = dureeSortie(duree);
    if (!d) {
      setMonte(false);
      return undefined;
    }
    const t = setTimeout(() => setMonte(false), d);
    return () => clearTimeout(t);
  }, [open, duree]);
  return { monte: open || monte, sortie: !open && monte };
}

import { useEffect, useRef, useState } from "react";
import { COLORS, ESPACE, MOUVEMENT, POLICES } from "../tokens.js";
import { dureeSortie } from "../lib/mouvement.js";
import { inscrireFenetre } from "./pile-fenetres.js";
import { ChevronLeft, ChevronRight } from "./icones.jsx";

let ouvertes = 0;
let avantOuverture = "";

export function SousPage({ open, onClose, titre, children }) {
  const fermerRef = useRef(onClose);
  fermerRef.current = onClose;
  const zone = useRef(null);
  const boutonRetour = useRef(null);
  const { monte, sortie } = usePresence(open);
  // Focus (accessibilite, QA du 19/12/2026) : a l'ouverture, il passe sur
  // le bouton Retour ; a la fermeture, il revient a l'element qui a ouvert
  // la sous-page (la tuile), s'il est encore dans la page.
  useEffect(() => {
    if (!open) return undefined;
    const origine = typeof document !== "undefined" ? document.activeElement : null;
    // Un contenu qui a deja pose le focus (rappel du dimanche) le garde.
    const dejaDedans = zone.current && zone.current.contains(document.activeElement);
    if (boutonRetour.current && !dejaDedans) boutonRetour.current.focus({ preventScroll: true });
    return () => {
      if (origine && origine.isConnected && typeof origine.focus === "function") origine.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    // La page d'en dessous ne defile plus pendant que la sous-page est ouverte.
    // Compteur commun : deux sous-pages fermees d'un coup rendent le defilement.
    if (ouvertes++ === 0) {
      avantOuverture = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    if (zone.current) zone.current.scrollTop = 0;
    const desinscrire = inscrireFenetre(() => fermerRef.current && fermerRef.current());
    return () => {
      if (--ouvertes === 0) document.body.style.overflow = avantOuverture;
      desinscrire();
    };
  }, [open]);
  if (!monte) return null;
  return (
    <div ref={zone} className={sortie ? "sous-page sortie" : "sous-page"} role="dialog" aria-modal="true" aria-label={titre} data-sous-page={titre}>
      <div className="sous-page-entete">
        <button ref={boutonRetour} type="button" onClick={onClose} className="sous-page-retour" aria-label="Retour" data-sous-page-retour>
          <ChevronLeft size={20} />
          {/* TEXTE-NOUVEAU : sous-pages de la refonte du 22 decembre 2026,
              absentes de index.html, ou tout tenait sur un seul ecran. */}
          <span>Retour</span>
          {/* FIN-TEXTE-NOUVEAU */}
        </button>
        <h2
          style={{
            fontFamily: POLICES.titre,
            fontSize: 16,
            fontWeight: 600,
            color: COLORS.text,
            margin: 0,
            flex: 1,
            textAlign: "center",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}
        >
          {titre}
        </h2>
        {/* Contrepoids du bouton retour : le titre reste centre. */}
        <span aria-hidden="true" className="sous-page-contrepoids" />
      </div>
      <div className="sous-page-contenu" style={{ display: "flex", flexDirection: "column", gap: ESPACE.entreCartes }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Tuiles ou lignes qui ouvrent chacune une sous-page.
 * `tuiles` : [{ id, icone (element ou emoji), titre, detail, contenu }] —
 * `contenu` est rendu dans la sous-page (ou `({ fermer }) => …`). Une tuile sans contenu (null,
 * false) n'est pas affichee.
 *
 * `disposition` : « grille » (deux colonnes, par defaut) ou « lignes » (une
 * liste, quand les lignes d'etat sont longues).
 * `demande` : { id } ouvre cette tuile sans qu'on la touche (notification,
 * raccourci) ; un nouvel objet redemande l'ouverture.
 */
export function TuilesSousPages({ titre, tuiles, disposition = "grille", demande }) {
  const [ouverte, setOuverte] = useState(demande ? demande.id : null);
  useEffect(() => {
    if (demande) setOuverte(demande.id);
  }, [demande]);
  // Derniere tuile ouverte : son contenu reste affiche pendant l'animation de sortie.
  const derniere = useRef(null);
  const visibles = tuiles.filter((t) => t && t.contenu);
  if (!visibles.length) return null;
  const active = visibles.find((t) => t.id === ouverte);
  if (active) derniere.current = active.id;
  const affichee = active || visibles.find((t) => t.id === derniere.current);
  const enLignes = disposition === "lignes";
  return (
    <section data-tuiles={titre || ""}>
      {titre && <h2 className="titre-groupe">{titre}</h2>}
      <div className={enLignes ? "liste-lignes" : "grille-tuiles"}>
        {visibles.map((t) => (
          <button key={t.id} type="button" data-tuile={t.id} onClick={() => setOuverte(t.id)} className={enLignes ? "ligne-tuile" : "tuile"}>
            {t.icone && (
              <span aria-hidden="true" className="tuile-icone">
                {t.icone}
              </span>
            )}
            <span className="tuile-textes">
              <span className="tuile-titre">{t.titre}</span>
              {t.detail && <span className="tuile-detail">{t.detail}</span>}
            </span>
            <ChevronRight className="tuile-chevron" size={16} />
          </button>
        ))}
      </div>
      <SousPage open={!!active} onClose={() => setOuverte(null)} titre={affichee ? affichee.titre : ""}>
        {affichee ? (typeof affichee.contenu === "function" ? affichee.contenu({ fermer: () => setOuverte(null) }) : affichee.contenu) : null}
      </SousPage>
    </section>
  );
}

/** Une ligne a toucher dans une `.liste-lignes` : icone, titre, precision. */
export function LigneAction({ icone, titre, detail, onClick, chevron = true, ...attributs }) {
  return (
    <button type="button" className="ligne-tuile" onClick={onClick} {...attributs}>
      {icone && (
        <span aria-hidden="true" className="tuile-icone">
          {icone}
        </span>
      )}
      <span className="tuile-textes">
        <span className="tuile-titre">{titre}</span>
        {detail && <span className="tuile-detail">{detail}</span>}
      </span>
      {chevron && <ChevronRight className="tuile-chevron" size={16} />}
    </button>
  );
}

/**
 * Explication repliee : un lien « En savoir plus » ouvre le paragraphe.
 * Le texte reste dans la page (lecteurs d'ecran, recherche) une fois ouvert.
 */
export function EnSavoirPlus({ children, libelle = "En savoir plus", style }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div data-en-savoir-plus style={{ marginTop: 10, ...style }}>
      <button
        type="button"
        aria-expanded={ouvert}
        onClick={() => setOuvert(!ouvert)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          minHeight: 44,
          background: "none",
          border: "none",
          padding: "0",
          color: COLORS.textMuted,
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          fontFamily: "inherit",
          textDecoration: "underline",
          textUnderlineOffset: 3
        }}
      >
        {ouvert ? "Masquer" : libelle}
      </button>
      {ouvert && (
        <div style={{ fontSize: 13, color: COLORS.textMuted, lineHeight: 1.6, marginTop: 6 }}>{children}</div>
      )}
    </div>
  );
}

/**
 * Section repliable (2e passe 1.3.2) : une ligne de 56 px au moins (titre,
 * une ligne d'etat, chevron) ; le contenu s'ouvre en dessous, en place.
 * Sert la ou une sous-page plein ecran passerait sous une fenetre modale
 * (Reglages) ou couperait une liste (Courses).
 */
export function Repli({ titre, detail, icone, ouvertParDefaut = false, children, attribut, droite }) {
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  return (
    <section className={ouvert ? "repli repli-ouvert" : "repli"} data-repli={attribut || titre}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          aria-expanded={ouvert}
          onClick={() => setOuvert(!ouvert)}
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 12,
            minHeight: 56,
            padding: "10px 4px",
            background: "none",
            border: "none",
            color: COLORS.text,
            textAlign: "left",
            cursor: "pointer",
            fontFamily: POLICES.texte
          }}
        >
          {icone && (
            <span aria-hidden="true" style={{ display: "inline-flex", justifyContent: "center", fontSize: 18, lineHeight: 1, width: 24, flexShrink: 0, color: COLORS.textMuted }}>
              {icone}
            </span>
          )}
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{titre}</span>
            {detail && <span style={{ display: "block", fontSize: 13, lineHeight: 1.35, color: COLORS.textMuted, marginTop: 3 }}>{detail}</span>}
          </span>
          <ChevronRight className="repli-chevron" size={16} style={{ color: COLORS.textFaint, flexShrink: 0 }} />
        </button>
        {droite}
      </div>
      {ouvert && (
        <div className="apparition" style={{ padding: "4px 0 16px" }}>
          {children}
        </div>
      )}
    </section>
  );
}
