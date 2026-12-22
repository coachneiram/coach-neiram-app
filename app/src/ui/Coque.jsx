/**
 * Coque de l'application : menu, en-tete mobile et barre du bas.
 *
 * Portage fidele de la structure de App (index.html, ligne 4940) et de la
 * liste TABS (216).
 *
 * Deux dispositions coexistent plutot qu'une seule adaptee : menu lateral
 * sur ordinateur, barre en bas sur telephone. C'est le CSS qui choisit,
 * a 760 px. Les libelles different eux aussi — « Entraînements » en toutes
 * lettres a gauche, « Séances » dans la barre du bas, ou la place manque.
 */

import { COLORS, POLICES } from "../tokens.js";
import { groupesPour, ONGLETS as LISTE_ONGLETS } from "../lib/onglets.js";
import { Apple, BookOpen, Dumbbell, HelpCircle, Moon, Ruler, Settings, TrendingUp, UtensilsCrossed, X } from "./icones.jsx";
import { Menu } from "./icones-refonte.jsx";
import { FeuTricolore } from "./icones-feu-vert.jsx";
import { TEXTES_TUTOS } from "../lib/tutos.js";
import { TEXTES_MENU_APP } from "../lib/textes-ecrans.js";
import { PageMenu } from "./PageMenu.jsx";

/** Icone de chaque onglet. La liste elle-meme vit dans lib/onglets.js. */
const ICONES = {
  entrainements: Dumbbell,
  repas: UtensilsCrossed,
  nutrition: Apple,
  sommeil: Moon,
  mensurations: Ruler,
  journal: BookOpen,
  tendances: TrendingUp,
  feuvert: FeuTricolore
};

export const ONGLETS = LISTE_ONGLETS.map((o) => ({ ...o, icon: ICONES[o.id] }));

/** Onglets d'une liste (lib/onglets.js, ongletsPour) avec leurs icones. */
export const avecIcones = (liste) => liste.map((o) => ({ ...o, icon: ICONES[o.id] }));

function Marque({ taille, tailleTitre, tailleSurtitre }) {
  return (
    <>
      <Dumbbell size={taille} color={COLORS.gold} style={{ transform: "rotate(-20deg)", flexShrink: 0 }} />
      <div>
        <div style={{ fontFamily: POLICES.titre, fontWeight: 800, fontSize: tailleTitre, lineHeight: 1.05 }}>
          Coach Neiram
        </div>
        <div
          style={{
            fontFamily: POLICES.titre,
            fontSize: tailleSurtitre,
            letterSpacing: 2.2,
            color: COLORS.textMuted,
            marginTop: 2,
            fontWeight: 600,
            textTransform: "uppercase"
          }}
        >
          Coaching Sportif
        </div>
      </div>
    </>
  );
}

/** Bandeau de notification passagere (hydratation, enregistrement...). */
export function Toast({ message, onClose, icone: Icone }) {
  if (!message) return null;
  return (
    <div className="toast" role="status">
      {Icone && <Icone size={15} color={COLORS.blue} style={{ flexShrink: 0 }} />}
      <span style={{ flex: 1 }}>{message}</span>
      <button
        onClick={onClose}
        aria-label="Fermer"
        style={{
          background: "none",
          border: "none",
          color: COLORS.textMuted,
          cursor: "pointer",
          padding: 0,
          width: 44,
          height: 44,
          margin: "-10px -12px -10px 0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center"
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

const styleBoutonEntete = {
  background: "none",
  border: "none",
  borderRadius: 12,
  padding: 0,
  color: COLORS.textMuted,
  cursor: "pointer",
  display: "flex"
};

/** Classe de la coque sans barre d'onglets (styles.css). */
const CLASSE_ONGLET_UNIQUE = "onglet-unique";

export function Coque({ ongletActif, onChangerOnglet, onOuvrirReglages, onOuvrirTuto, toast, onFermerToast, iconeToast, onglets = ONGLETS, menu, children }) {
  // Un seul onglet (Feu Vert, 25/11/2026) : ni barre du bas ni menu d'onglets,
  // il n'y aurait rien a choisir. L'en-tete et les Reglages restent.
  const plusieurs = onglets.length > 1;
  const groupes = groupesPour(onglets);
  // Rubriques du groupe affiche : Repas | Nutrition, Tendances | Mesures | Sommeil.
  const rubriques = (groupes.find((g) => g.ecrans.some((o) => o.id === ongletActif)) || { ecrans: [] }).ecrans;
  // `menu` : { ouvert, onOuvrir, onFermer, actions }. Sans lui
  // (Feu Vert, DÉCLIC : rien d'autre a proposer), l'en-tete garde Réglages.
  const classeCoque = plusieurs ? "app-shell" : "app-shell " + CLASSE_ONGLET_UNIQUE;
  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, fontFamily: POLICES.texte, color: COLORS.text }}>
      <Toast message={toast} onClose={onFermerToast} icone={iconeToast} />

      <div className={classeCoque}>
        <aside className="sidebar">
          <div className="brand">
            <Marque taille={22} tailleTitre={14.5} tailleSurtitre={9} />
          </div>

          <nav className="nav-list">
            {plusieurs && onglets.map((o) => (
              <button
                key={o.id}
                onClick={() => onChangerOnglet(o.id)}
                className={`nav-item ${ongletActif === o.id ? "active" : ""}`}
              >
                <o.icon size={17} />
                <span>{o.label}</span>
              </button>
            ))}
          </nav>

          <button className="profile-link" onClick={onOuvrirReglages}>
            <Settings size={16} />
            <span>Mon profil &amp; réglages</span>
          </button>
        </aside>

        <div style={{ flex: 1, minWidth: 0 }}>
          <header className="mobile-header">
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <Dumbbell size={20} color={COLORS.gold} style={{ transform: "rotate(-20deg)", flexShrink: 0 }} />
              <span style={{ fontFamily: POLICES.titre, fontWeight: 700, fontSize: 15.5 }}>Coach Neiram</span>
            </div>
            <div style={{ display: "flex", gap: 4, marginRight: -8 }}>
            {onOuvrirTuto && (
              <button onClick={onOuvrirTuto} aria-label={TEXTES_TUTOS.aria} data-bouton-tuto className="entete-bouton" style={styleBoutonEntete}>
                <HelpCircle size={20} />
              </button>
            )}
            {menu ? (
              <button onClick={menu.onOuvrir} aria-label={TEXTES_MENU_APP.ouvrir} aria-haspopup="dialog" data-bouton-menu className="entete-bouton" style={styleBoutonEntete}>
                <Menu size={22} />
              </button>
            ) : (
              <button onClick={onOuvrirReglages} aria-label="Réglages" className="entete-bouton" style={styleBoutonEntete}>
                <Settings size={20} />
              </button>
            )}
            </div>
          </header>

          <main className="main-content">
            {rubriques.length > 1 && (
              <div className="rubriques" data-rubriques>
                {rubriques.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onChangerOnglet(o.id)}
                    className={ongletActif === o.id ? "active" : ""}
                    aria-current={ongletActif === o.id ? "page" : undefined}
                  >
                    {o.short}
                  </button>
                ))}
              </div>
            )}
            {children}
          </main>
        </div>

        {menu && <PageMenu open={menu.ouvert} onClose={menu.onFermer} actions={menu.actions} />}

        {plusieurs && (
          <nav className="bottom-nav">
            {groupes.map((g) => {
              const Icone = g.ecrans[0].icon;
              const actif = g.ecrans.some((o) => o.id === ongletActif);
              return (
                <button
                  key={g.id}
                  onClick={() => onChangerOnglet(g.ecrans[0].id)}
                  className={actif ? "active" : ""}
                  aria-current={actif ? "page" : undefined}
                  data-groupe={g.id}
                >
                  <Icone size={22} />
                  <span>{g.libelle}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
