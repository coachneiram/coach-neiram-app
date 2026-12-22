/**
 * Ecran Repas — coque a sous-onglets.
 *
 * Portage fidele de RepasTab (index.html, ligne 2773).
 *
 * L'onglet « Coach IA » n'apparait que si l'assistant est disponible :
 * afficher un onglet qui repondrait « service indisponible » a chaque
 * question vaut moins que ne pas l'afficher du tout.
 */

import { useState } from "react";
import { Aliments } from "./Aliments.jsx";
import { Plats } from "./Plats.jsx";
import { Courses } from "./Courses.jsx";
import { MenuSemaine } from "./MenuSemaine.jsx";
import { TEXTES_MENU } from "../lib/textes-menu.js";
import { CoachIA } from "./CoachIA.jsx";

/** Sous-onglets, dans l'ordre de l'application actuelle. */
const SOUS_ONGLETS = [
  { id: "plats", label: "Mes plats" },
  // Repris de l'app Neiram le 24/10/2026, tout inclus.
  { id: "menu", label: TEXTES_MENU.onglet },
  { id: "courses", label: "Courses" },
  { id: "aliments", label: "Aliments" },
  { id: "coach", label: "Coach IA", requiertIA: true }
];

export function Repas({ api, profile, targets, logEntries, iaDisponible = true }) {
  const [sousOnglet, setSousOnglet] = useState("plats");

  const onglets = SOUS_ONGLETS.filter((o) => !o.requiertIA || iaDisponible);

  return (
    <div>
      <div className="sous-onglets" data-sous-onglets="repas">
        {onglets.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setSousOnglet(o.id)}
            className={sousOnglet === o.id ? "active" : ""}
            aria-current={sousOnglet === o.id ? "page" : undefined}
          >
            {o.label}
          </button>
        ))}
      </div>

      {sousOnglet === "plats" && <Plats api={api} habitudePesee={profile?.weighsStaples} profile={profile} />}
      {sousOnglet === "menu" && <MenuSemaine profile={profile} targets={targets} />}
      {sousOnglet === "courses" && <Courses profile={profile} />}
      {sousOnglet === "aliments" && (
        <Aliments profile={profile} targets={targets} logEntries={logEntries} />
      )}
      {sousOnglet === "coach" && (
        <CoachIA profile={profile} targets={targets} logEntries={logEntries} />
      )}
    </div>
  );
}
