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
    if (boutonRetour.current) boutonRetour.current.focus({ preventScroll: true });
    return () => {
      if (origine && origine.isConnected && typeof origine.focus === "function") origine.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    // La page d'en dessous ne defile plus pendant que la sous-page est ouverte.
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (zone.current) zone.current.scrollTop = 0;
    const desinscrire = inscrireFenetre(() => fermerRef.current && fermerRef.current());
    return () => {
      document.body.style.overflow = avant;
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
        <span aria-hidden="true" style={{ width: 86, flexShrink: 0 }} />
      </div>
      <div className="sous-page-contenu" style={{ display: "flex", flexDirection: "column", gap: ESPACE.entreCartes }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Grille de tuiles. `tuiles` : [{ id, icone (emoji), titre, detail, contenu }]
 * — `contenu` est rendu dans la sous-page ouverte par la tuile. Une tuile
 * sans contenu (null, false) n'est pas affichee.
 */
export function TuilesSousPages({ titre, tuiles }) {
  const [ouverte, setOuverte] = useState(null);
  // Derniere tuile ouverte : son contenu reste affiche pendant l'animation de sortie.
  const derniere = useRef(null);
  const visibles = tuiles.filter((t) => t && t.contenu);
  if (!visibles.length) return null;
  const active = visibles.find((t) => t.id === ouverte);
  if (active) derniere.current = active.id;
  const affichee = active || visibles.find((t) => t.id === derniere.current);
  return (
    <section data-tuiles={titre || ""} style={{ marginBottom: ESPACE.entreCartes }}>
      {titre && (
        <h2
          style={{
            fontFamily: POLICES.titre,
            fontSize: 13.5,
            fontWeight: 600,
            color: COLORS.gold,
            textTransform: "uppercase",
            letterSpacing: 1,
            margin: `0 0 ${ESPACE.titre}px`
          }}
        >
          {titre}
        </h2>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
        {visibles.map((t) => (
          <button
            key={t.id}
            type="button"
            data-tuile={t.id}
            onClick={() => setOuverte(t.id)}
            className="tuile"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 8,
              minHeight: 104,
              padding: "16px 14px",
              borderRadius: 16,
              border: `1px solid ${COLORS.border}`,
              background: COLORS.surface,
              color: COLORS.text,
              textAlign: "left",
              cursor: "pointer",
              fontFamily: POLICES.texte
            }}
          >
            <span style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center" }}>
              <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>
                {t.icone}
              </span>
              <ChevronRight size={16} style={{ color: COLORS.textFaint }} />
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.25 }}>{t.titre}</span>
            {t.detail && <span style={{ fontSize: 12, color: COLORS.textMuted, lineHeight: 1.35 }}>{t.detail}</span>}
          </button>
        ))}
      </div>
      <SousPage open={!!active} onClose={() => setOuverte(null)} titre={affichee ? affichee.titre : ""}>
        {affichee ? affichee.contenu : null}
      </SousPage>
    </section>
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
          fontSize: 12.5,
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
        <div style={{ fontSize: 12.5, color: COLORS.textMuted, lineHeight: 1.6, marginTop: 6 }}>{children}</div>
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
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1, width: 24, textAlign: "center" }}>
              {icone}
            </span>
          )}
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14.5, fontWeight: 600 }}>{titre}</span>
            {detail && <span style={{ display: "block", fontSize: 12, color: COLORS.textMuted, marginTop: 3 }}>{detail}</span>}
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
