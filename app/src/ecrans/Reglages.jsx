/**
 * Ecran Reglages.
 *
 * Portage fidele de SettingsModal (index.html, ligne 2152).
 *
 * Deux choses s'y jouent qui depassent le simple reglage :
 *
 * 1. La SAUVEGARDE. Il n'existe aucune copie serveur des donnees d'un
 *    client : son telephone est la seule source. L'export est donc le seul
 *    filet avant un changement d'appareil, et la restauration demande une
 *    confirmation explicite parce qu'elle remplace tout.
 *
 * 2. La CLE IA. Depuis la mise en place du proxy, la cle vit cote serveur
 *    et le champ n'a plus lieu d'etre : l'afficher inviterait le client a
 *    coller une cle personnelle dans son navigateur, ce que toute la
 *    phase 1 a servi a eviter. Un test verifie que le champ reste masque.
 */

import { profilTailleEnCm } from "../lib/saisie-decimale.js";
import { useEffect, useRef, useState } from "react";
import { COLORS } from "../tokens.js";
import { PROXY_BASE_URL } from "../lib/config.js";
import {
  construireSauvegarde,
  estCleDePhoto,
  occupationStockage,

  supprimerPhotos
} from "../lib/stockage.js";
import { TEXTES_EFFACEMENT, effacerServeur, effacerToutesDonnees } from "../lib/effacement.js";
import { exporterSauvegarde } from "../lib/sauvegarde.js";
import { afficherDecimal } from "../lib/saisie-decimale.js";
import { todayISO } from "../lib/dates.js";
import { CLE_DERNIERE_SAUVEGARDE, exportReussi, marquerSauvegarde } from "../lib/rappel-sauvegarde.js";
import { enLigne } from "../lib/semaine.js";
import { TEXTE_SANS_PHOTOS, messageErreurRestauration, restaurerDepuisFichier, restaurerSansPhotos } from "../lib/sauvegarde-fichier.js";
import { ChampsProfil } from "./ChampsProfil.jsx";
import { avecAllergiesDeclarees } from "../lib/consigne-coach.js";
import { Btn, Field, LienTuto, Modal, STYLE_ENTETE_TUTO, SelectInput, TextInput } from "../ui/primitives.jsx";
import { Repli } from "../ui/SousPage.jsx";
import {
  etatAlimentation,
  etatCodes,
  etatIa,
  etatMoi,
  etatObjectif,
  etatQuotidien,
  etatRappels,
  etatSauvegarde,
  etatSeances
} from "../lib/etat-reglages.js";
import { TEXTES_REGLAGES as TR } from "../lib/textes-ecrans.js";
import { MSG_ACTIVATION, TEXTES_ACCES, accesActuel, activerCode, oublierAcces } from "../lib/acces.js";
import { profilApresActivation } from "../lib/feu-vert.js";
import { TEXTES_PLATEFORME, enregistrerCodePlateforme, lireCodePlateforme, oublierCodePlateforme } from "../lib/plateforme.js";
import { LienAide, LienNouveautes, RappelsAppFermee, TestNotifications } from "../ui/Annonces.jsx";
import { TEXTES_TUTOS } from "../lib/tutos.js";
import { TEXTES_SERIES } from "../lib/series.js";
import { CasePhotosCorps } from "../ui/EcranConsentementIa.jsx";
import { accordDonne, definirPhotosCorps, enregistrerAccord, TEXTES_ACCORD } from "../lib/consentement.js";
import { Download, Dumbbell, HelpCircle, Moon, Sparkles, Star, Upload, UtensilsCrossed, X } from "../ui/icones.jsx";
import { Bell, Key, User } from "../ui/icones-refonte.jsx";

/** Reglages des rappels, avec leurs valeurs par defaut d'origine. */
const RAPPELS = {
  hydratation: {
    champActif: "hydrationRemindersEnabled",
    titre: "Rappels d'hydratation",
    intervalles: [
      { id: 60, label: "1 h" },
      { id: 90, label: "1 h 30" },
      { id: 120, label: "2 h" },
      { id: 180, label: "3 h" }
    ],
    champIntervalle: "hydrationIntervalMin",
    intervalleDefaut: 90,
    debuts: [7, 8, 9, 10, 11],
    champDebut: "hydrationStartHour",
    debutDefaut: 9,
    fins: [18, 19, 20, 21, 22],
    champFin: "hydrationEndHour",
    finDefaut: 21,
    aide:
      "Bannière dans l'app quand elle est ouverte ; notification système en arrière-plan sur ordinateur et Android (si autorisée). Safari iPhone ne permet pas les notifications pour ce type d'app : garde l'app ouverte."
  },
  nutrition: {
    champActif: "nutritionRemindersEnabled",
    titre: "Rappels nutrition (calories & macros restantes)",
    intervalles: [
      { id: 120, label: "2 h" },
      { id: 180, label: "3 h" },
      { id: 240, label: "4 h" }
    ],
    champIntervalle: "nutritionIntervalMin",
    intervalleDefaut: 180,
    debuts: [9, 10, 11, 12],
    champDebut: "nutritionStartHour",
    debutDefaut: 10,
    fins: [19, 20, 21, 22],
    champFin: "nutritionEndHour",
    finDefaut: 21,
    aide:
      "Chaque rappel indique les calories et macros restantes du jour, avec des idées d'aliments compatibles avec ton régime et tes allergies."
  }
};

const styleSection = { marginBottom: 16 };
const styleCase = { width: 20, height: 20, flexShrink: 0, accentColor: COLORS.gold };
const styleLigneCase = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  minHeight: 44,
  cursor: "pointer"
};
const styleAide = { fontSize: 12.5, color: COLORS.textMuted, margin: 0, lineHeight: 1.5 };
/** « ? » pose dans le coin du contenu deplie, sans prendre de ligne. */
const styleCoin = { float: "right", margin: "4px 0 0 12px" };
const styleTitreBloc = { fontSize: 14, fontWeight: 600, color: COLORS.text, marginBottom: 4 };
const styleLien = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 44,
  background: "none",
  border: "none",
  padding: 0,
  color: COLORS.textMuted,
  fontSize: 13,
  textDecoration: "underline",
  textUnderlineOffset: 3,
  cursor: "pointer"
};

/**
 * Demande l'autorisation de notifier au moment ou le client active le
 * rappel, pas au chargement de l'application. Demander a froid, sans
 * contexte, fait refuser — et un refus est definitif.
 */
function demanderAutorisation() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    Notification.requestPermission();
  }
}

function BlocRappel({ reglage, value, set }) {
  const actif = !!value[reglage.champActif];
  const heures = (liste) => liste.map((h) => ({ id: h, label: h + " h" }));

  return (
    <div style={styleSection}>
      <label style={styleLigneCase}>
        <input
          type="checkbox"
          checked={actif}
          onChange={(e) => {
            set({ [reglage.champActif]: e.target.checked });
            if (e.target.checked) demanderAutorisation();
          }}
          style={styleCase}
        />
        <span style={{ fontSize: 14, fontWeight: 600, color: COLORS.text }}>{reglage.titre}</span>
      </label>

      {actif && (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <Field label="Intervalle">
              <SelectInput
                options={reglage.intervalles}
                value={value[reglage.champIntervalle] || reglage.intervalleDefaut}
                onChange={(e) => set({ [reglage.champIntervalle]: parseInt(e.target.value) })}
              />
            </Field>
            <Field label="De">
              <SelectInput
                options={heures(reglage.debuts)}
                value={value[reglage.champDebut] ?? reglage.debutDefaut}
                onChange={(e) => set({ [reglage.champDebut]: parseInt(e.target.value) })}
              />
            </Field>
            <Field label="Jusqu'à">
              <SelectInput
                options={heures(reglage.fins)}
                value={value[reglage.champFin] ?? reglage.finDefaut}
                onChange={(e) => set({ [reglage.champFin]: parseInt(e.target.value) })}
              />
            </Field>
          </div>
          <p style={styleAide}>{reglage.aide}</p>
          {typeof Notification !== "undefined" && Notification.permission === "denied" && (
            <p style={{ fontSize: 12, color: COLORS.warn, margin: "6px 0 0" }}>
              Notifications bloquées dans les réglages du navigateur — seules les bannières dans l'app s'afficheront.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Case a cocher simple, pour les rappels sans reglage d'horaire. */
function CaseRappel({ actif, onChange, titre, aide }) {
  return (
    <div style={styleSection}>
      <label style={styleLigneCase}>
        <input
          type="checkbox"
          checked={actif}
          onChange={(e) => {
            onChange(e.target.checked);
            if (e.target.checked) demanderAutorisation();
          }}
          style={styleCase}
        />
        <span style={{ fontSize: 14, fontWeight: 600, color: COLORS.text }}>{titre}</span>
      </label>
      {aide && <p style={{ ...styleAide, margin: "6px 0 0" }}>{aide}</p>}
    </div>
  );
}

/** Occupation du stockage, en unites lisibles. */
function mesurerOccupation() {
  const { entrees, total } = occupationStockage();
  const photos = entrees.filter((e) => estCleDePhoto(e.cle)).reduce((a, e) => a + e.octets, 0);
  // Le plafond des navigateurs tourne autour de 5 Mo par site.
  const PLAFOND = 5 * 1024 * 1024;
  return {
    mo: Math.round((total / 1048576) * 10) / 10,
    photosMo: Math.round((photos / 1048576) * 10) / 10,
    pct: Math.min(100, Math.round((total / PLAFOND) * 100))
  };
}

/**
 * Version construite, injectee par Vite (voir app/vite.config.js).
 *
 * Le repli « développement » couvre les tests Node, qui importent ce
 * fichier sans passer par la construction.
 */
const VERSION_APP = typeof __VERSION_APP__ === "string" ? __VERSION_APP__ : "développement";

/**
 * Code d'acces donne par le coach (17 octobre 2026, audit P0-3 et P0-4) :
 * sans lui, le proxy refuse l'IA et l'envoi des seances. Les textes sont
 * dans lib/acces.js.
 *
 * Reprise par les Reglages Feu Vert (25/11/2026) : `textes` remplace les
 * phrases propres a l'IA, `onActive` recoit la reponse (reglages Feu Vert
 * du membre inscrit) pour mettre le profil a jour.
 */
export function CarteAcces({ textes = TEXTES_ACCES, onActive } = {}) {
  const [acces, setAcces] = useState(() => accesActuel());
  const [code, setCode] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);

  const activer = async () => {
    setEnCours(true);
    setErreur(null);
    const r = await activerCode(code);
    setEnCours(false);
    if (r.ok) {
      setAcces(accesActuel());
      setCode("");
      if (onActive) onActive(r);
    } else {
      setErreur(MSG_ACTIVATION[r.erreur] || MSG_ACTIVATION.indisponible);
    }
  };
  const retirer = () => {
    if (!window.confirm(textes.confirmationRetrait)) return;
    oublierAcces();
    setAcces(null);
  };

  return (
    <div data-carte-acces style={styleSection}>
      <div style={styleTitreBloc}>{textes.titre}</div>
      {acces ? (
        <>
          <p style={{ ...styleAide, color: COLORS.good }}>{textes.actif(acces.libelle)}</p>
          <button
            onClick={retirer}
            style={styleLien}
          >
            {textes.retirer}
          </button>
        </>
      ) : (
        <>
          <p style={styleAide}>{textes.explication}</p>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <TextInput
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={textes.champ}
              aria-label={textes.champ}
              autoCapitalize="characters"
              autoComplete="one-time-code"
            />
            <Btn variant="ghost" onClick={activer} disabled={enCours || code.replace(/[\s-]/g, "").length < 8}>
              {textes.bouton}
            </Btn>
          </div>
          {erreur && <p style={{ ...styleAide, color: COLORS.bad, marginTop: 6 }}>{erreur}</p>}
        </>
      )}
    </div>
  );
}

/**
 * Code plateforme Coach Neiram (16 novembre 2026) : sert à envoyer le bilan
 * de la semaine à la plateforme, depuis Tendances. Voir lib/plateforme.js.
 */
function CartePlateforme() {
  const [code, setCode] = useState(() => lireCodePlateforme());
  const [saisie, setSaisie] = useState("");
  const [message, setMessage] = useState(null);

  const enregistrer = () => {
    const r = enregistrerCodePlateforme(saisie);
    if (r.ok) {
      setCode(r.code);
      setSaisie("");
      setMessage(null);
    } else {
      setMessage(TEXTES_PLATEFORME.codeInvalide);
    }
  };
  const retirer = () => {
    if (!window.confirm(TEXTES_PLATEFORME.confirmationRetrait)) return;
    oublierCodePlateforme();
    setCode(null);
  };

  return (
    <div data-carte-plateforme style={styleSection}>
      <div style={styleTitreBloc}>{TEXTES_PLATEFORME.titreReglages}</div>
      <p style={styleAide}>{TEXTES_PLATEFORME.aideReglages}</p>
      {code ? (
        <>
          <p style={{ ...styleAide, color: COLORS.good }}>{TEXTES_PLATEFORME.codeActif(code)}</p>
          <button
            onClick={retirer}
            style={styleLien}
          >
            {TEXTES_PLATEFORME.retirerCode}
          </button>
        </>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <TextInput
              data-code-plateforme
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              placeholder={TEXTES_PLATEFORME.champCode}
              aria-label={TEXTES_PLATEFORME.titreReglages}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <Btn variant="ghost" onClick={enregistrer} disabled={saisie.trim().length < 6}>
              {TEXTES_PLATEFORME.enregistrerCode}
            </Btn>
          </div>
          {message && <p style={{ ...styleAide, color: COLORS.bad, marginTop: 6 }}>{message}</p>}
        </>
      )}
    </div>
  );
}

/** Accord pour l'IA : date, et retrait possible (lib/consentement.js). */
function BlocAccordIa() {
  const [accord, setAccord] = useState(() => accordDonne());
  if (!accord) return null;
  return (
    <div style={styleSection} data-bloc-accord-ia>
      <div style={{ ...STYLE_ENTETE_TUTO, marginBottom: 4 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text }}>{TEXTES_ACCORD.blocTitre}</div>
        <LienTuto id="donnees-ia" />
      </div>
      <p style={{ ...styleAide, margin: "0 0 8px" }}>{TEXTES_ACCORD.blocTexte(new Date(accord.le).toLocaleDateString("fr-FR"), accord.photosCorps)}</p>
      <div style={{ margin: "0 0 12px" }}>
        <CasePhotosCorps coche={accord.photosCorps} onChange={(permises) => setAccord(definirPhotosCorps(permises))} />
      </div>
      <Btn
        variant="ghost"
        onClick={() => {
          enregistrerAccord(false);
          setAccord(accordDonne());
        }}
      >
        {TEXTES_ACCORD.retirer}
      </Btn>
    </div>
  );
}

/** Titre d'un groupe de sections, dans la fenêtre des réglages. */
function Groupe({ titre, children }) {
  return (
    <section style={{ marginBottom: 24 }}>
      <h2 className="titre-groupe" style={{ marginBottom: 6 }}>
        {titre}
      </h2>
      {children}
    </section>
  );
}

const lireDerniereSauvegarde = () => {
  try {
    return localStorage.getItem(CLE_DERNIERE_SAUVEGARDE);
  } catch (e) {
    return null;
  }
};

/**
 * `section` : identifiant de la section a deplier a l'ouverture (« donnees »
 * depuis le menu, « codes » depuis l'envoi du bilan). Sinon tout est replie :
 * chaque ligne dit deja son etat (lib/etat-reglages.js), et Enregistrer
 * reste en bas de la fenetre, quel que soit le defilement.
 */
export function Reglages({ open, section = null, onClose, profile, onSave, onRestaurer, onVoirNouveautes, onOuvrirAide, onOuvrirGuide, seances }) {
  const [occupation, setOccupation] = useState(mesurerOccupation);
  const [messageStockage, setMessageStockage] = useState(null);
  const [derniere, setDerniere] = useState(lireDerniereSauvegarde);

  useEffect(() => {
    if (!open) return;
    setOccupation(mesurerOccupation());
    setDerniere(lireDerniereSauvegarde());
  }, [open]);
  const [value, setValue] = useState(profile);
  const [message, setMessage] = useState(null);
  // Un echec ne s'affiche pas en vert, comme une reussite.
  const [echec, setEchec] = useState(false);
  const [effacement, setEffacement] = useState(false);
  // Fichier qui ne tient pas a cause de ses photos : second essai propose.
  const [tropGros, setTropGros] = useState(null);
  const fichierRef = useRef(null);

  useEffect(() => setValue(profile), [profile, open]);

  const set = (modif) => setValue((v) => ({ ...v, ...modif }));

  // Retour, croix ou toucher a cote : on previent si rien n'est enregistre.
  const fermer = () => {
    if (value && JSON.stringify(value) !== JSON.stringify(profile) && !window.confirm(TEXTES_SERIES.quitterModifs)) return;
    onClose();
  };

  const exporter = async () => {
    setEchec(false);
    setTropGros(null);
    try {
      const resultat = await exporterSauvegarde(construireSauvegarde(), value.name);
      // Le rappel de sauvegarde du Journal repart de zero (lib/rappel-sauvegarde.js).
      if (exportReussi(resultat)) marquerSauvegarde(localStorage, todayISO());
      setDerniere(lireDerniereSauvegarde());
      setMessage(
        resultat === "downloaded"
          ? "Sauvegarde téléchargée — garde ce fichier en lieu sûr (Drive, mail...)."
          : resultat === "shared"
            ? "Sauvegarde partagée."
            : null
      );
    } catch (e) {
      /*
       * DIVERGENCE ASSUMEE avec l'application d'origine, qui n'affichait
       * rien ici.
       *
       * L'echec etait silencieux : le client appuyait sur « Exporter »,
       * ne voyait aucun fichier arriver, et pouvait croire qu'il avait
       * une sauvegarde alors qu'il n'en avait aucune. Or c'est son SEUL
       * filet — il n'existe aucune copie serveur de ses donnees.
       *
       * Ce silence a ete conserve pendant toute la migration pour ne pas
       * melanger portage et amelioration. La migration est terminee : la
       * raison de le garder a disparu, celle de le corriger reste.
       */
      setEchec(true);
      /* TEXTE-NOUVEAU
         Ce message n'existe pas dans l'application d'origine, qui restait
         muette quand l'export echouait. Le client pouvait donc croire
         qu'il avait une sauvegarde alors qu'il n'en avait aucune — et
         c'est son seul filet, il n'existe aucune copie serveur de ses
         donnees. Le silence a ete conserve pendant toute la migration
         pour ne pas melanger portage et amelioration ; la migration est
         terminee, la raison de le garder a disparu. */
      setMessage(
        "L'export a échoué : aucune sauvegarde n'a été créée. Réessaie, " +
          "et si ça recommence, libère de la place puis reprends."
      );
      /* FIN-TEXTE-NOUVEAU */
    }
  };

  const toutEffacer = async () => {
    if (!window.confirm(TEXTES_EFFACEMENT.confirmation) || !window.confirm(TEXTES_EFFACEMENT.derniere)) return;
    setEffacement(true);
    setEchec(false);
    setMessage(null);
    try {
      const restes = await effacerServeur();
      if (restes.length && !window.confirm(TEXTES_EFFACEMENT.serveurEnEchec(restes))) {
        setEffacement(false);
        setMessage(TEXTES_EFFACEMENT.annule);
        return;
      }
      effacerToutesDonnees();
      // Tout de suite : l'ecran encore ouvert ne doit rien reecrire.
      window.location.reload();
    } catch (e) {
      setEffacement(false);
      setEchec(true);
      setMessage(TEXTES_EFFACEMENT.echec);
    }
  };

  const restaurer = async (evenement) => {
    const fichier = evenement.target.files[0];
    evenement.target.value = "";
    if (!fichier) return;

    // Confirmation explicite : ici, il y a des donnees a perdre. La
    // restauration remplace tout, et il n'existe aucune copie serveur pour
    // revenir en arriere. (L'ecran de bienvenue, lui, ne demande rien :
    // il n'y a encore rien a ecraser.)
    if (!window.confirm("Restaurer cette sauvegarde ? Les données actuelles de cet appareil seront remplacées.")) {
      return;
    }

    await lancerRestauration(fichier, restaurerDepuisFichier);
  };

  const lancerRestauration = async (fichier, restaurerFichier) => {
    setEchec(false);
    setTropGros(null);
    try {
      const nombre = await restaurerFichier(fichier);
      await onRestaurer?.(nombre);
      setMessage(`Sauvegarde restaurée (${nombre} éléments). Rechargement...`);
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      setEchec(true);
      setTropGros(e.photos ? fichier : null);
      setMessage(messageErreurRestauration(e.code, e.photos));
    }
  };

  return (
    <Modal open={open} onClose={fermer} title="Réglages" iconeFermer={X}>
      {value && (
        <>
          <Groupe titre={TR.profil}>
            <Repli icone={<User size={20} />} titre={TR.moi} detail={etatMoi(value)} attribut="moi" ouvertParDefaut={section === "moi"}>
              <div style={styleCoin}>
                <LienTuto id="profil-objectifs" />
              </div>
              <ChampsProfil value={value} onChange={setValue} sections={["moi"]} />
            </Repli>
            <Repli icone={<Star size={20} />} titre={TR.objectif} detail={etatObjectif(value)} attribut="objectif">
              <ChampsProfil value={value} onChange={setValue} sections={["objectif"]} />
            </Repli>
            <Repli icone={<Dumbbell size={20} />} titre={TR.seances} detail={etatSeances(value)} attribut="seances">
              <ChampsProfil value={value} onChange={setValue} sections={["seances"]} />
            </Repli>
            <Repli icone={<Moon size={20} />} titre={TR.quotidien} detail={etatQuotidien(value)} attribut="quotidien">
              <ChampsProfil value={value} onChange={setValue} sections={["quotidien"]} />
            </Repli>
            <Repli icone={<UtensilsCrossed size={20} />} titre={TR.alimentation} detail={etatAlimentation(value)} attribut="alimentation">
              <ChampsProfil value={value} onChange={setValue} sections={["alimentation"]} />
            </Repli>
          </Groupe>

          <Groupe titre={TR.application}>
            <Repli icone={<Download size={20} />} titre={TR.donnees} detail={etatSauvegarde(derniere)} attribut="donnees" ouvertParDefaut={section === "donnees"}>
              <div style={{ ...STYLE_ENTETE_TUTO, alignItems: "flex-start", marginBottom: 12 }}>
                <p style={styleAide}>
                  Le fichier contient tout ton suivi, photos comprises. Exporte régulièrement, et avant de changer de
                  téléphone : Restaurer sur le nouvel appareil remet tout en place.
                </p>
                <LienTuto id="sauvegarde" style={{ margin: "-10px -10px 0 0" }} />
              </div>

            {/* TEXTE-NOUVEAU
                Occupation du stockage et suppression des photos. Ajoute apres
                un signalement client : « on ne peut meme plus enregistrer de
                repas ». La memoire du navigateur etait pleine — les photos de
                progression pesent ~180 Ko chacune pour un plafond de 5 Mo —
                et rien ne le disait ni ne permettait de faire de la place.
            */}
            <div
              style={{
                background: COLORS.bgAlt,
                border: `1px solid ${occupation.pct >= 80 ? COLORS.warn : COLORS.border}`,
                borderRadius: 10,
                padding: 12,
                marginBottom: 12
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                <span style={{ color: COLORS.textMuted }}>Mémoire utilisée</span>
                <span
                  style={{
                    fontVariantNumeric: "tabular-nums",
                    color: occupation.pct >= 80 ? COLORS.warn : COLORS.textMuted
                  }}
                >
                  {afficherDecimal(occupation.mo)} Mo{occupation.photosMo > 0 ? ` · dont ${afficherDecimal(occupation.photosMo)} Mo de photos` : ""}
                </span>
              </div>
              {occupation.pct >= 80 && (
                <p style={{ fontSize: 12, color: COLORS.warn, margin: "0 0 8px", lineHeight: 1.45 }}>
                  La mémoire est presque pleine. Au-delà, plus rien ne s'enregistre. Exporte tes données, puis
                  libère de la place.
                </p>
              )}
              {occupation.photosMo > 0 && (
                <Btn
                  variant="ghost"
                  onClick={() => {
                    if (!window.confirm("Supprimer les photos de progression de cet appareil ? Exporte tes données avant : elles ne seront plus récupérables ici.")) return;
                    const liberes = supprimerPhotos();
                    setOccupation(mesurerOccupation());
                    setMessageStockage(`${Math.round(liberes / 1048576 * 10) / 10} Mo libérés.`);
                  }}
                  style={{ width: "100%", padding: "8px 12px", fontSize: 12.5 }}
                >
                  Supprimer les photos de cet appareil
                </Btn>
              )}
              {messageStockage && (
                <p style={{ fontSize: 12, color: COLORS.good, margin: "8px 0 0" }}>{messageStockage}</p>
              )}
            </div>
            {/* FIN-TEXTE-NOUVEAU */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Btn variant="ghost" icon={Download} onClick={exporter} style={{ flex: 1 }}>
                Exporter mes données
              </Btn>
              <input
                type="file"
                accept=".json,application/json"
                ref={fichierRef}
                style={{ display: "none" }}
                onChange={restaurer}
              />
              <Btn variant="ghost" icon={Upload} onClick={() => fichierRef.current?.click()} style={{ flex: 1 }}>
                Restaurer
              </Btn>
            </div>
            {message && (
              <p role={echec ? "alert" : undefined} style={{ fontSize: echec ? 13 : 12, lineHeight: 1.45, color: echec ? COLORS.bad : COLORS.good, margin: "8px 0 0" }}>
                {message}
              </p>
            )}
            {tropGros && (
              <Btn variant="ghost" icon={Upload} onClick={() => lancerRestauration(tropGros, restaurerSansPhotos)} style={{ width: "100%", marginTop: 8 }}>
                {TEXTE_SANS_PHOTOS}
              </Btn>
            )}
              <div style={{ marginTop: 20 }} data-effacer-tout>
                <div style={styleTitreBloc}>{TEXTES_EFFACEMENT.titre}</div>
                <p style={{ ...styleAide, margin: "0 0 10px" }}>{TEXTES_EFFACEMENT.aide}</p>
                <Btn
                  variant="ghost"
                  disabled={effacement}
                  onClick={toutEffacer}
                  style={{ width: "100%", color: COLORS.bad, borderColor: `${COLORS.bad}66` }}
                >
                  {effacement ? TEXTES_EFFACEMENT.enCours : TEXTES_EFFACEMENT.titre}
                </Btn>
              </div>
            </Repli>

            <Repli icone={<Bell size={20} />} titre={TR.rappels} detail={etatRappels(value)} attribut="rappels">
              <div style={styleCoin}>
                <LienTuto id="rappels" />
              </div>
              <BlocRappel reglage={RAPPELS.hydratation} value={value} set={set} />
              <BlocRappel reglage={RAPPELS.nutrition} value={value} set={set} />

              <CaseRappel
                actif={value.reportReminderEnabled !== false}
                onChange={(on) => set({ reportReminderEnabled: on })}
                titre="Rappel du dimanche — envoyer mon bilan au coach"
              />

              {enLigne(value) && (
                <CaseRappel
                  actif={value.creneauReminderEnabled !== false}
                  onChange={(on) => set({ creneauReminderEnabled: on })}
                  titre="Rappel de créneau (coaching en ligne)"
                  aide="Une notification 1 h avant ton créneau du jour, si tu ne l'as pas encore pointé."
                />
              )}

              <TestNotifications />
              {open && <RappelsAppFermee profil={value} seances={seances} enLigne={enLigne(value)} />}
            </Repli>

            <Repli
              icone={<Key size={20} />}
              titre={TR.codes}
              detail={etatCodes({ coach: !!accesActuel(), plateforme: !!lireCodePlateforme() })}
              attribut="codes"
              ouvertParDefaut={section === "codes"}
            >
              {/* Code d'un membre Feu Vert entré ici : le profil bascule en Feu Vert verrouillé. */}
              {PROXY_BASE_URL && (
                <CarteAcces
                  onActive={(r) => {
                    const suivant = profilApresActivation(profile, r);
                    if (suivant) onSave(suivant);
                  }}
                />
              )}
              <CartePlateforme />
            </Repli>

            {/*
             * Le champ « Clé IA » n'apparait que si aucun proxy n'est
             * configure. Avec le proxy, la cle vit cote serveur : afficher ce
             * champ inviterait le client a coller une cle personnelle dans
             * son navigateur, ce que la phase 1 a precisement supprime.
             */}
            {open && (accordDonne() || !PROXY_BASE_URL) && (
              <Repli icone={<Sparkles size={20} />} titre={TR.ia} detail={etatIa(accordDonne())} attribut="ia">
                <BlocAccordIa />
                {!PROXY_BASE_URL && (
                  <div style={styleSection}>
                    <Field label="Clé IA (fournie par ton coach)">
                      <p style={styleAide}>
                        Active la photo de repas, le chatbot nutrition, la lecture des codes-barres et le bilan IA
                        optionnel.
                      </p>
                    </Field>
                  </div>
                )}
              </Repli>
            )}

            <Repli icone={<HelpCircle size={20} />} titre={TR.aide} detail={TR.aideDetail} attribut="aide">
              <div style={{ display: "flex", flexDirection: "column" }}>
                {onOuvrirAide && <LienAide onOuvrir={onOuvrirAide} />}
                {onOuvrirGuide && (
                  <Btn variant="ghost" onClick={onOuvrirGuide} style={{ width: "100%" }}>
                    {TEXTES_TUTOS.lienGuide}
                  </Btn>
                )}
                {onVoirNouveautes && (
                  <div style={{ marginTop: 14, display: "grid" }}>
                    <LienNouveautes onVoir={onVoirNouveautes} />
                  </div>
                )}
              </div>
            </Repli>
          </Groupe>

          <div className="barre-enregistrer">
          <Btn
            onClick={() => {
              onSave(profilTailleEnCm(avecAllergiesDeclarees(value)));
              onClose();
            }}
            style={{ width: "100%" }}
          >
            Enregistrer
          </Btn>
          </div>

          {/* TEXTE-NOUVEAU
              Version de l'application, absente de l'application d'origine.
              Sans elle, impossible de savoir ce qu'un telephone execute
              vraiment : un client signale un bug deja corrige, on cherche
              dans le code, et c'etait un ancien paquet garde en cache.
              C'est arrive deux fois pendant la migration, et a chaque fois
              il a fallu un aller-retour pour s'en apercevoir. */}
          <p
            style={{
              fontSize: 12,
              color: COLORS.textFaint,
              textAlign: "center",
              fontVariantNumeric: "tabular-nums",
              margin: "14px 0 0"
            }}
          >
            Version {VERSION_APP}
          </p>
          {/* FIN-TEXTE-NOUVEAU */}
        </>
      )}
    </Modal>
  );
}
