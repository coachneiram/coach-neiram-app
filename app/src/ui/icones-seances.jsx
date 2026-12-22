/**
 * Icônes des tuiles Séances et Journal (refonte du 22 décembre 2026).
 * Tracés maison, même gabarit que ui/icones.jsx (24 × 24, trait de 2) : elles
 * n'existent pas dans index.html, d'où un fichier à part.
 */

/* TEXTE-NOUVEAU : aucun texte affiche ici, seulement des traces SVG que le controle prend pour des phrases. */
const icone = (enfants) =>
  function Icone({ size = 22, color = "currentColor", style }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
        {enfants}
      </svg>
    );
  };

export const Calendrier = icone(
  <>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </>
);

export const Coupe = icone(
  <>
    <path d="M7 4h10v5a5 5 0 0 1-10 0Z" />
    <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6" />
  </>
);

export const Groupe = icone(
  <>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
  </>
);

export const Cible = icone(
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </>
);

export const ListeCochee = icone(<path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17M11 6h10M11 12h10M11 18h10" />);

export const Velo = icone(
  <>
    <circle cx="5.5" cy="16.5" r="3.5" />
    <circle cx="18.5" cy="16.5" r="3.5" />
    <path d="M5.5 16.5 9 9h6l3.5 7.5M12 16.5 9 9M12 16.5 15 9M8 6h2M15 9l-1-3h3" />
  </>
);

export const Personne = icone(
  <>
    <circle cx="12" cy="4.5" r="2.5" />
    <path d="M5 9.5c2.3 1 4.5 1.4 7 1.4s4.7-.4 7-1.4M12 11v4M12 15l-3.5 6.5M12 15l3.5 6.5" />
  </>
);

export const Batterie = icone(
  <>
    <rect x="2" y="7" width="17" height="10" rx="3" />
    <path d="M22 11v2M6 10.5v3M10 10.5v3" />
  </>
);

export const Coche = icone(<path d="M4 12.5 9.5 18 20 6.5" />);
/* FIN-TEXTE-NOUVEAU */
