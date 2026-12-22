/**
 * Page Menu de l'en-tete mobile (22 decembre 2026) : tout ce qui n'est pas
 * un ecran du quotidien. L'en-tete n'a plus que « ? » et ce bouton.
 *
 * `actions` : fonctions d'ouverture fournies par App.jsx ; une ligne sans
 * action n'est pas affichee.
 */

import { useEffect, useState } from "react";
import { CLE_DERNIERE_SAUVEGARDE } from "../lib/rappel-sauvegarde.js";
import { etatSauvegarde } from "../lib/etat-reglages.js";
import { TEXTES_MENU_APP as T } from "../lib/textes-ecrans.js";
import { LigneAction, SousPage } from "./SousPage.jsx";
import { BookOpen, Download, HelpCircle, Settings, Sparkles } from "./icones.jsx";
import { Users } from "./icones-refonte.jsx";

function lireDerniereSauvegarde() {
  try {
    return localStorage.getItem(CLE_DERNIERE_SAUVEGARDE);
  } catch (e) {
    return null;
  }
}

export function PageMenu({ open, onClose, actions = {} }) {
  const [derniere, setDerniere] = useState(null);
  useEffect(() => {
    if (open) setDerniere(lireDerniereSauvegarde());
  }, [open]);

  const lignes = [
    { id: "reglages", icone: Settings, titre: T.reglages, detail: T.reglagesDetail, action: actions.reglages, nom: "Réglages" },
    { id: "sauvegarde", icone: Download, titre: T.sauvegarde, detail: etatSauvegarde(derniere), action: actions.sauvegarde },
    { id: "communaute", icone: Users, titre: T.communaute, detail: T.communauteDetail, action: actions.communaute },
    { id: "guide", icone: BookOpen, titre: T.guide, detail: T.guideDetail, action: actions.guide },
    { id: "aide", icone: HelpCircle, titre: T.aide, detail: T.aideDetail, action: actions.aide },
    { id: "nouveautes", icone: Sparkles, titre: T.nouveautes, detail: T.nouveautesDetail, action: actions.nouveautes }
  ].filter((l) => l.action);

  return (
    <SousPage open={open} onClose={onClose} titre={T.titre}>
      <nav className="liste-lignes" data-page-menu>
        {lignes.map((l) => (
          <LigneAction
            key={l.id}
            icone={<l.icone size={20} />}
            titre={l.titre}
            detail={l.detail}
            aria-label={l.nom}
            data-menu={l.id}
            {...(l.id === "reglages" ? { "data-bouton-reglages": "" } : {})}
            onClick={() => {
              onClose();
              l.action();
            }}
          />
        ))}
      </nav>
    </SousPage>
  );
}
