/**
 * Icones ajoutees par la refonte du 22 decembre 2026 : elles remplacent les
 * emojis decoratifs des tuiles et du menu. Memes traits que icones.jsx,
 * mais aucune n'existe dans index.html, d'ou ce fichier a part (icones.jsx
 * est compare trace pour trace a l'original).
 */

import { mkIcon } from "./icones.jsx";

/** Trois lignes : le bouton Menu de l'en-tete. */
export const Menu = mkIcon(<path d={'M4 7h16M4 12h16M4 17h16'} />);

export const Bell = mkIcon(
  <>
    <path d={'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8'} />
    <path d={'M10.3 20a2 2 0 0 0 3.4 0'} />
  </>
);

export const User = mkIcon(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d={'M4 21a8 8 0 0 1 16 0'} />
  </>
);

export const Users = mkIcon(
  <>
    <circle cx="9" cy="8" r="4" />
    <path d={'M2 21a7 7 0 0 1 14 0'} />
    <path d={'M16 4.2a4 4 0 0 1 0 7.6'} />
    <path d={'M18.5 15a7 7 0 0 1 3.5 6'} />
  </>
);

export const Calendar = mkIcon(
  <>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d={'M3 10h18M8 3v4M16 3v4'} />
  </>
);

/** Deux silhouettes de cadre : comparaison avant / apres. */
export const Images = mkIcon(
  <>
    <rect x="3" y="4" width="8" height="16" rx="2" />
    <rect x="13" y="4" width="8" height="16" rx="2" />
  </>
);

export const Wind = mkIcon(
  <>
    <path d={'M3 8h11a3 3 0 1 0-3-3'} />
    <path d={'M3 12h15a3 3 0 1 1-3 3'} />
    <path d={'M3 16h7a2.5 2.5 0 1 1-2.5 2.5'} />
  </>
);

export const Key = mkIcon(
  <>
    <circle cx="7.5" cy="15.5" r="4.5" />
    <path d={'m11 12 9-9M16 7l3 3'} />
  </>
);

export const Cart = mkIcon(
  <>
    <circle cx="9" cy="20" r="1.4" />
    <circle cx="18" cy="20" r="1.4" />
    <path d={'M2 3h3l2.6 12h11L21 7H6'} />
  </>
);

export const Check = mkIcon(<path d={'m5 12.5 4.5 4.5L19 7.5'} />);

export const Lightbulb = mkIcon(
  <>
    <path d={'M9 18h6M10 21.5h4'} />
    <path d={'M8.5 14.5a6 6 0 1 1 7 0c-.6.5-.9 1.2-1 2h-5c-.1-.8-.4-1.5-1-2Z'} />
  </>
);

export const Flag = mkIcon(<path d={'M5 22V3h13l-2.5 4.5L18 12H5'} />);

export const ChefHat = mkIcon(
  <>
    <path d={'M6 13.9A4.5 4.5 0 1 1 7.5 5.4a5 5 0 0 1 9 0A4.5 4.5 0 1 1 18 13.9V21H6Z'} />
    <path d={'M6 17h12'} />
  </>
);

export const Mic = mkIcon(
  <>
    <rect x="9" y="2.5" width="6" height="12" rx="3" />
    <path d={'M5 11a7 7 0 0 0 14 0M12 18v4'} />
  </>
);

export const BarChart = mkIcon(<path d={'M5 20V11M12 20V4M19 20v-6M3 20h18'} />);

export const Trophy = mkIcon(
  <>
    <path d={'M7 4h10v5a5 5 0 0 1-10 0ZM12 14v4M8 21h8M9.5 21c0-2 .8-3 2.5-3s2.5 1 2.5 3'} />
    <path d={'M7 5.5H4v1.5a3 3 0 0 0 3 3M17 5.5h3v1.5a3 3 0 0 1-3 3'} />
  </>
);

export const AlertTriangle = mkIcon(<path d={'M12 4 2.8 20h18.4ZM12 10v4M12 17h.01'} />);

export const Target = mkIcon(
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </>
);

export const Smile = mkIcon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d={'M8 14.5a5 5 0 0 0 8 0M9 9.5h.01M15 9.5h.01'} />
  </>
);

export const Pill = mkIcon(
  <>
    <rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)" />
    <path d={'M9.2 9.2l5.6 5.6'} />
  </>
);
