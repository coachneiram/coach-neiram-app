/**
 * Ecran Journal — vue du jour.
 *
 * Portage de JournalTab (index.html, ligne 2331), sans le sélecteur de
 * repas ni l'enregistrement des repas types, qui suivront.
 *
 * C'est l'ecran le plus utilise de l'application : le client l'ouvre
 * plusieurs fois par jour. Tout y est saisi au fil de l'eau et enregistre
 * immediatement — il n'y a pas de bouton « valider », parce que personne
 * ne pense a l'appuyer avant de fermer son telephone.
 */

import { CarteSauvegarde } from "../ui/CarteSauvegarde.jsx";
import { CarteDefi } from "../ui/CarteDefi.jsx";
import { CarteDefisAmis } from "../ui/CarteDefisAmis.jsx";
import { CarteHabitudes } from "../ui/CarteHabitudes.jsx";
import { CarteLecon } from "../ui/CarteLecon.jsx";
import { CarteAujourdhui } from "../ui/CarteAujourdhui.jsx";
import { lignesAujourdhui, semaineNotee } from "../lib/aujourdhui.js";
import { CLE_BILAN_ENVOYE } from "../lib/rappel-dimanche.js";
import { charger } from "../lib/stockage.js";
import { premierJourSuivi } from "../lib/rappel-sauvegarde.js";
import { useEffect, useMemo, useReducer, useState } from "react";
import { COLORS, ESPACE, POLICES } from "../tokens.js";
import { addDays, fmtDateShort, num, todayISO } from "../lib/dates.js";
import { useDateDuJour } from "../lib/use-jour-courant.js";
import { getMonday } from "../lib/semaine.js";
import { SECTIONS_REPAS } from "../lib/onglets.js";
import { repasDeLHeure } from "../lib/raccourcis.js";
import { EVENEMENT_INTENTION, poserIntention, prendreIntention } from "../lib/reception-raccourcis.js";
import { composantesDuScore, fmtL, libelleDuScore, scoreDuJour, totauxDuJour } from "../lib/score-jour.js";
import { choisirSuggestions } from "../lib/suggestions.js";
import { basisMacros, fmtPortion } from "../lib/portions.js";
import { construireMotivation } from "../lib/motivation.js";
import { contexteDuJour, motDuCoach } from "../lib/mot-du-coach.js";
import { MotDuCoach } from "./MotDuCoach.jsx";
import { dureeDeSommeil } from "../lib/sommeil.js";
import { scaleMacros } from "../lib/portions.js";
import {
  definirPoidsAliment,
  enregistrerRepasType,
  lireRepasTypes,
  supprimerRepasType,
  totauxRepasType
} from "../lib/repas-types.js";
import { repasSelonHeure } from "../lib/suggestions.js";
import { entreesACopier, resumeCopie, veille } from "../lib/copier-jour.js";
import {
  OBJECTIF_FRUITS_LEGUMES,
  OBJECTIF_PORTIONS_PROTEINES,
  PORTIONS,
  ajusterPortion,
  fruitsEtLegumes,
  lirePortion
} from "../lib/portions-jour.js";
import { serieDuJour } from "../lib/resume-semaine.js";
import { CLE_DEFIS } from "../lib/defis.js";
import { defisPossibles, invitationEnAttente, synchroniserDefis } from "../lib/defis-amis.js";
import { CLE_HABITUDES } from "../lib/habitudes.js";
import { CLE_LECONS } from "../lib/lecons.js";
import { ligneCorps, ligneDefi, ligneHabitudes, lignePortions, ligneProgression, ligneRepas, ligneSommeil, TEXTES_JOURNAL as T } from "../lib/textes-journal.js";
import { Cible, ListeCochee } from "../ui/icones-seances.jsx";
import { Repli, TuilesSousPages } from "../ui/SousPage.jsx";
import { AjoutAliment } from "./AjoutAliment.jsx";

import {
  Btn,
  Card,
  DateNav,
  Field,
  IconBtn,
  LienTuto,
  MiniBar,
  Modal,
  MotivationCard,
  NumberInput,
  ProgressRing,
  ScaleField,
  STYLE_LIGNE_TUTO,
  SectionTitle,
  TextArea,
  TextInput
} from "../ui/primitives.jsx";
import { Apple, ChevronDown, ChevronLeft, ChevronRight, Flame, Moon, Pencil, Plus, Scale, Star, Trash2, TrendingUp } from "../ui/icones.jsx";
import {
  CHAMPS_MACROS,
  ajusterQuantite,
  entreeCorrigee,
  porteUneQuantite,
  saisieDepuis,
  saisieValide
} from "../lib/edition-aliment.js";

/**
 * Volumes proposes en un geste, en millilitres.
 *
 * Ce sont des contenants reels : un verre, une canette, une petite
 * bouteille, une grande. Proposer « +100 ml » obligerait a compter.
 */
const VOLUMES_ML = [250, 330, 500, 750];

/** En deca, proposer une collation n'a pas de sens. */
const SEUIL_SUGGESTIONS_KCAL = 150;

/* TEXTE-NOUVEAU
   Fonctions ajoutees au Journal apres la bascule, a la demande du coach,
   d'apres ce que proposent MyFitnessPal, Yazio et Lifesum. Aucune n'existe
   dans index.html : leurs libelles sont donc nouveaux, et tous regroupes
   ici plutot que disperses dans l'ecran. */

/**
 * Reprendre les repas de la veille : toute la journee (grand bouton en tete
 * de liste) ou un seul repas (lien sous « Rien enregistre »). Le resume
 * annonce ce qui sera ajoute, pour qu'on ne le decouvre pas apres coup.
 */
function RepriseVeille({ journee = false, resume, deLaVeille, onReprendre }) {
  const detail = `${resume.aliments} aliment${resume.aliments > 1 ? "s" : ""} · ${resume.kcal} kcal`;
  return journee ? (
    <div style={{ ...STYLE_LIGNE_TUTO, marginBottom: 14 }}>
      <Btn variant="ghost" icon={Plus} onClick={onReprendre} style={{ flex: 1 }}>
        Reprendre toute la journée {deLaVeille} · {detail}
      </Btn>
      <LienTuto id="reprendre" />
    </div>
  ) : (
    <button
      onClick={onReprendre}
      style={{
        background: "none",
        border: "none",
        padding: "6px 0 0",
        color: COLORS.gold,
        fontSize: 12,
        fontWeight: 600,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        gap: 5
      }}
    >
      <Plus size={11} />
      Reprendre celui {deLaVeille} · {detail}
    </button>
  );
}

/**
 * Portions du jour : un appui sur + par fruit, par poignee de legumes, par
 * paume de proteines. Pour apprendre a mieux manger sans rien peser.
 */
export function PortionsDuJour({ form, onChanger }) {
  const fl = fruitsEtLegumes(form);
  const prot = lirePortion(form, "proteinPortions");
  const bouton = (cle, delta) => {
    const valeur = lirePortion(form, cle);
    const inactif = delta < 0 && valeur <= 0;
    return (
      <button
        aria-label={`${delta > 0 ? "Ajouter" : "Retirer"} une portion`}
        disabled={inactif}
        onClick={() => onChanger(cle, ajusterPortion(valeur, delta))}
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          border: `1px solid ${COLORS.border}`,
          background: delta > 0 ? COLORS.bgAlt : "transparent",
          color: delta > 0 ? COLORS.text : COLORS.textMuted,
          fontSize: 18,
          fontWeight: 700,
          cursor: inactif ? "default" : "pointer",
          opacity: inactif ? 0.4 : 1
        }}
      >
        {delta > 0 ? "+" : "−"}
      </button>
    );
  };
  return (
    <Card style={{ marginBottom: 16 }}>
      <SectionTitle tuto="portions">Portions du jour</SectionTitle>
      <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 12px", lineHeight: 1.45 }}>
        Un fruit, une poignée de légumes, une paume de viande, poisson, œufs ou tofu = 1 portion.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {PORTIONS.map((p) => (
          <div key={p.cle} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13, color: COLORS.text, fontWeight: 600 }}>
              {p.icone} {p.label}
            </span>
            {bouton(p.cle, -1)}
            <span
              data-portion={p.cle}
              style={{ minWidth: 26, textAlign: "center", fontFamily: POLICES.titre, fontSize: 17, fontWeight: 700 }}
            >
              {lirePortion(form, p.cle)}
            </span>
            {bouton(p.cle, 1)}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <MiniBar
          label={fl >= OBJECTIF_FRUITS_LEGUMES ? "Fruits & légumes : objectif atteint 💪" : `Fruits & légumes : ${fl} / ${OBJECTIF_FRUITS_LEGUMES}`}
          pct={(fl / OBJECTIF_FRUITS_LEGUMES) * 100}
          valueLabel={`${Math.round(Math.min(1, fl / OBJECTIF_FRUITS_LEGUMES) * 100)}%`}
          color={COLORS.good}
        />
        <MiniBar
          label={prot >= OBJECTIF_PORTIONS_PROTEINES ? "Protéines : objectif atteint 💪" : `Protéines : ${prot} / ${OBJECTIF_PORTIONS_PROTEINES} (une par repas)`}
          pct={(prot / OBJECTIF_PORTIONS_PROTEINES) * 100}
          valueLabel={`${Math.round(Math.min(1, prot / OBJECTIF_PORTIONS_PROTEINES) * 100)}%`}
          color={COLORS.gold}
        />
      </div>
    </Card>
  );
}

/**
 * Serie de jours notes et paliers (7, 14, 30, 60, 100 jours). Le palier
 * n'est celebre que le jour ou il tombe ; le matin, avant toute saisie,
 * la serie d'hier s'affiche avec l'invitation a la prolonger.
 */
function BandeauSerie({ serie }) {
  if (!serie || serie.jours < 2) return null;
  const s = serie.jours > 1 ? "s" : "";
  return (
    <div
      data-serie=""
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "9px 12px",
        marginBottom: 16,
        borderRadius: 10,
        border: `1px solid ${serie.atteint ? COLORS.gold : COLORS.border}`,
        background: serie.atteint ? `${COLORS.gold}1A` : COLORS.bgAlt,
        fontSize: 12.5,
        color: COLORS.text
      }}
    >
      <span style={{ fontSize: 16 }}>{serie.atteint ? "🎉" : "🔥"}</span>
      <span>
        {serie.atteint ? (
          <strong style={{ color: COLORS.gold }}>Palier des {serie.atteint} jours atteint ! </strong>
        ) : (
          <strong>
            {serie.jours} jour{s} de suite{" "}
          </strong>
        )}
        {serie.prochain ? (
          <span style={{ color: COLORS.textMuted }}>
            · prochain palier : {serie.prochain} jours (encore {serie.reste})
          </span>
        ) : null}
        {!serie.aujourdhuiNote ? (
          <span style={{ color: COLORS.textMuted }}> · note quelque chose aujourd'hui pour la prolonger.</span>
        ) : null}
      </span>
    </div>
  );
}

/* FIN-TEXTE-NOUVEAU */

export function Journal({
  logEntriesApi,
  dishesApi,
  bodyApi,
  formApi,
  sessionsApi,
  targets,
  profile,
  semainesDifficiles,
  routines = [],
  planSemaine = {},
  onAller = () => {},
  onToast
}) {
  const [ajoutPour, setAjoutPour] = useState(null);
  const [aCorriger, setACorriger] = useState(null);
  const [inviteEnregistrement, setInviteEnregistrement] = useState(null);
  const [date, setDate] = useDateDuJour({ saisieEnCours: !!(ajoutPour || aCorriger || inviteEnregistrement) });
  const [repasOuvert, setRepasOuvert] = useState(null);
  // Habitudes, leçon et défi gardent leur état chez eux : ce compteur
  // redessine les lignes d'état des tuiles quand ils changent.
  const [, rafraichir] = useReducer((n) => n + 1, 0);
  const [invitation] = useState(() => invitationEnAttente());
  useEffect(() => {
    // Défis entre amis : mes totaux partent à l'ouverture du Journal, même
    // si la tuile reste fermée. Hors ligne, la prochaine ouverture s'en charge.
    if (!invitation && defisPossibles()) synchroniserDefis({ journal: formApi.items, seances: sessionsApi.items }).catch(() => null);
  }, []);
  // Raccourci « Noter un repas » (lib/raccourcis.js) : l'ajout s'ouvre sur
  // le repas de l'heure, aujourd'hui.
  useEffect(() => {
    const ouvrir = () => {
      if (!prendreIntention("repas")) return;
      const section = SECTIONS_REPAS.find((x) => x.id === repasDeLHeure()) || SECTIONS_REPAS[0];
      setDate(todayISO());
      setAjoutPour({ mealType: section.id, label: section.label });
    };
    ouvrir();
    const surIntention = (e) => e.detail === "repas" && ouvrir();
    window.addEventListener(EVENEMENT_INTENTION, surIntention);
    return () => window.removeEventListener(EVENEMENT_INTENTION, surIntention);
  }, []);
  /*
   * L'aliment en cours de correction, et la saisie du formulaire.
   *
   * Deux etats plutot qu'un : la saisie doit pouvoir etre incomplete
   * pendant qu'on tape (« 12 » avant « 120 ») sans que l'entree du journal
   * en soit affectee. Rien n'est ecrit tant que « Enregistrer » n'est pas
   * touche.
   */
  const [saisieCorrection, setSaisieCorrection] = useState(null);
  const [erreurCorrection, setErreurCorrection] = useState(null);

  const ouvrirCorrection = (entree) => {
    setACorriger(entree);
    setSaisieCorrection(saisieDepuis(entree));
    setErreurCorrection(null);
  };

  const fermerCorrection = () => {
    setACorriger(null);
    setSaisieCorrection(null);
    setErreurCorrection(null);
  };

  /**
   * Changer la quantite remet les macros a l'echelle sous les doigts.
   *
   * C'est le geste le plus frequent — « 150 g et non 200 » — et le
   * recalcul evite d'avoir a corriger quatre nombres a la main. Les
   * valeurs restent ensuite modifiables une a une : la mise a l'echelle
   * propose, elle n'impose pas.
   */
  const changerQuantite = (valeur) => {
    const suivant = { ...saisieCorrection, grams: valeur };
    const ajuste = ajusterQuantite(aCorriger, valeur);
    if (ajuste) {
      for (const champ of CHAMPS_MACROS) suivant[champ] = String(ajuste[champ]);
    }
    setSaisieCorrection(suivant);
  };

  const enregistrerCorrection = async () => {
    const verdict = saisieValide(saisieCorrection);
    if (!verdict.ok) {
      setErreurCorrection(verdict.raison);
      return;
    }
    await logEntriesApi.update(aCorriger.id, entreeCorrigee(aCorriger, saisieCorrection));
    fermerCorrection();
  };

  const [repasTypes, setRepasTypes] = useState(() => lireRepasTypes());

  /** Ajoute une entree au repas ouvert, puis referme la fenetre. */
  const ajouterAuRepas = async (entree) => {
    await logEntriesApi.add({ date, mealType: ajoutPour.mealType, dishId: null, ...entree });
    setAjoutPour(null);
  };

  /**
   * Ajoute un repas type au journal, UNE ENTREE PAR ALIMENT.
   *
   * Mon portage n'ajoutait qu'une seule ligne pour tout le repas. Le client
   * perdait le detail : impossible de voir ce qui composait son dejeuner,
   * ni d'en retirer un seul element. L'application d'origine ajoute bien
   * une entree par aliment, et le guide client le decrit ainsi.
   */
  const ajouterRepasType = async (repas, lignes) => {
    const entrees = [];
    for (const { basis, qty } of lignes || []) {
      if (!(qty > 0)) continue;
      const macros = basisMacros(basis, qty);
      const libelle =
        basis.unit === "g"
          ? `${basis.label} (${fmtPortion(qty)} g)`
          : basis.label + (qty === 1 ? "" : ` (×${fmtPortion(qty)})`);
      entrees.push({
        date,
        mealType: ajoutPour.mealType,
        dishId: null,
        name: libelle,
        calories: macros.kcal,
        protein: macros.p,
        carbs: macros.c,
        fat: macros.f,
        ...(basis.unit === "g" ? { grams: qty, baseName: basis.label } : {})
      });
    }
    if (entrees.length) await logEntriesApi.addMany(entrees);
    setAjoutPour(null);
  };

  /** Retient le poids d'une portion, pour ne plus avoir a le ressaisir. */
  const memoriserPoidsRepasType = (idRepas, index, grammes) =>
    setRepasTypes(definirPoidsAliment(repasTypes, idRepas, index, grammes));

  const ajouterPlat = async (plat, facteur) => {
    const t = scaleMacros({ kcal: plat.calories, p: plat.protein, c: plat.carbs, f: plat.fat }, facteur);
    await logEntriesApi.add({
      date,
      mealType: ajoutPour.mealType,
      dishId: plat.id,
      name: plat.name + (facteur === 1 ? "" : ` (×${fmtPortion(facteur)})`),
      calories: t.kcal,
      protein: t.p,
      carbs: t.c,
      fat: t.f
    });
    setAjoutPour(null);
  };

  // Enregistrer un repas type passe par une modale : le client le nomme
  // lui-meme et dit combien de portions donne la recette. Sans elle, tous
  // les petits-dejeuners s'appellent « Petit-dejeuner » et deviennent
  // impossibles a distinguer dans la liste.

  const entreesDuRepas = (mealType) =>
    logEntriesApi.items.filter((e) => e.date === date && e.mealType === mealType);

  const confirmerEnregistrementRepas = () => {
    if (!inviteEnregistrement) return;
    const entrees = entreesDuRepas(inviteEnregistrement.mealType);
    setRepasTypes(
      enregistrerRepasType(repasTypes, {
        nom: inviteEnregistrement.nom,
        mealType: inviteEnregistrement.mealType,
        entrees,
        portions: inviteEnregistrement.portions
      })
    );
    setInviteEnregistrement(null);
  };

  const entreesDuJour = logEntriesApi.items.filter((e) => e.date === date);

  /*
   * Reprendre la veille : un repas, ou toute la journee. Le bouton n'est
   * propose que la ou il n'y a encore rien — un repas deja saisi ne se
   * double pas par megarde.
   */
  const copieDeLaVeille = (mealType = null) =>
    entreesACopier(logEntriesApi.items, { depuis: veille(date), vers: date, mealType });
  const deLaVeille = date === todayISO() ? "d'hier" : "de la veille";
  const copierLaVeille = async (mealType = null) => {
    const entrees = copieDeLaVeille(mealType);
    if (!entrees.length) return;
    await logEntriesApi.addMany(entrees);
    if (onToast) {
      const { aliments, kcal } = resumeCopie(entrees);
      onToast(`${aliments} aliment${aliments > 1 ? "s" : ""} repris ${deLaVeille} (${kcal} kcal).`);
    }
  };
  const journeeVeille = entreesDuJour.length === 0 ? resumeCopie(copieDeLaVeille()) : null;
  const totaux = totauxDuJour(entreesDuJour);
  const corps = bodyApi.getForDate(date) || {};
  const form = formApi.getForDate(date) || {};

  const composantes = composantesDuScore({
    journalDuJour: form,
    entreesDuJour,
    totaux,
    profil: profile,
    objectifs: targets,
    seances: sessionsApi.items,
    date
  });
  const score = scoreDuJour(composantes);

  const eauMl = form.waterMl || 0;
  const eauObjectifMl = (profile.targetWaterL || 2) * 1e3;
  const pas = form.steps || 0;
  const pasObjectif = profile.targetSteps || 8000;

  /**
   * Ajout d'eau. Le message n'apparait que pour la journee en cours :
   * feliciter quelqu'un qui corrige sa saisie d'avant-hier n'a pas de sens.
   */
  const ajouterEau = async (deltaMl) => {
    const suivant = Math.max(0, eauMl + deltaMl);
    await formApi.upsert(date, { waterMl: suivant });
    if (deltaMl > 0 && date === todayISO() && onToast) {
      const reste = eauObjectifMl - suivant;
      onToast(
        reste > 0
          ? `Hydratation : ${fmtL(suivant)} / ${fmtL(eauObjectifMl)} — il te reste ${fmtL(reste)} à boire aujourd'hui.`
          : `Objectif hydratation atteint : ${fmtL(suivant)} / ${fmtL(eauObjectifMl)} 💪`
      );
    }
  };

  // Les suggestions ne concernent que la journee en cours : proposer une
  // collation pour rattraper hier soir n'aurait aucun sens.
  const restantAujourdhui = useMemo(() => {
    if (!targets?.calories || date !== todayISO()) return null;
    return {
      kcal: targets.calories - totaux.calories,
      p: Math.max(0, (targets.protein || 0) - totaux.protein),
      c: Math.max(0, (targets.carbs || 0) - totaux.carbs),
      f: Math.max(0, (targets.fat || 0) - totaux.fat)
    };
  }, [targets, totaux.calories, totaux.protein, totaux.carbs, totaux.fat, date]);

  // La graine change toutes les heures, pas a chaque rendu : sinon les
  // suggestions sauteraient sous les doigts du client pendant qu'il lit.
  const graineHoraire = Math.floor(Date.now() / 36e5);

  const suggestions = useMemo(() => {
    if (!restantAujourdhui || restantAujourdhui.kcal < SEUIL_SUGGESTIONS_KCAL) return [];
    return choisirSuggestions(restantAujourdhui, profile, 3);
    // La repartition entre dans la clef au meme titre que la restriction :
    // le filtre keto des aliments depend desormais d'elle, et l'oublier
    // laisserait des suggestions perimees a l'ecran apres un changement de
    // reglage.
  }, [
    restantAujourdhui ? Math.round(restantAujourdhui.kcal / 50) : null,
    profile.dietType,
    profile.repartitionMacros,
    (profile.allergies || []).join(",")
  ]);

  const motivation = useMemo(() => {
    if (date !== todayISO()) return null;
    const lundi = getMonday(date);
    const seancesFaites = sessionsApi.items.filter((s) => s.date >= lundi && s.date <= date).length;
    const objectifSeances = profile.weeklyWorkoutTarget || 0;

    return construireMotivation({
      sessions: {
        target: objectifSeances,
        done: seancesFaites,
        left: Math.max(0, objectifSeances - seancesFaites)
      },
      proteinLeft: targets?.protein ? targets.protein - totaux.protein : null,
      proteinDone: totaux.protein,
      proteinTarget: targets?.protein || 0,
      waterLeftMl: eauObjectifMl - eauMl,
      stepsLeft: pasObjectif - pas,
      stepsDone: pas,
      stepsTarget: pasObjectif,
      // La série a son bandeau juste au-dessus : pas deux fois.
      streakDays: 0,
      weightGapKg:
        profile.targetWeightKg && corps.weightKg != null
          ? Math.abs(corps.weightKg - profile.targetWeightKg)
          : null,
      emptyToday: entreesDuJour.length === 0 && !form.sleepHours && !form.energy,
      hour: new Date().getHours(),
      seed: graineHoraire
    });
  }, [date, totaux.protein, eauMl, pas, corps.weightKg, entreesDuJour.length, graineHoraire]);

  // Le mot du coach : seulement sur la journee en cours, comme le message
  // d'encouragement.
  const contexteMot = useMemo(
    () => contexteDuJour({ seances: sessionsApi.items, profil: profile, semainesDifficiles, date }),
    [sessionsApi.items, profile, semainesDifficiles, date]
  );
  const mot = date === todayISO() ? motDuCoach({ date, contexte: contexteMot }) : null;

  const serie = useMemo(
    () =>
      date === todayISO()
        ? serieDuJour({ date, repas: logEntriesApi.items, journal: formApi.items, seances: sessionsApi.items })
        : null,
    [date, logEntriesApi.items, formApi.items, sessionsApi.items]
  );

  const majSommeil = (champ) => (e) => {
    const valeur = e.target.value || null;
    const heures = {
      bedTime: dureeDeSommeil(valeur, form.wakeTime),
      wakeTime: dureeDeSommeil(form.bedTime, valeur)
    }[champ];
    formApi.upsert(date, { [champ]: valeur, sleepHours: heures });
  };

  const carteCorps = (
    <Card style={{ marginBottom: 16 }}>
          <SectionTitle>Corps &amp; composition</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 12 }}>
            <Field label="Poids (kg)">
              <NumberInput
                step="0.1"
                value={corps.weightKg ?? ""}
                onChange={(e) => bodyApi.upsert(date, { weightKg: e.target.value === "" ? null : num(e.target.value) })}
              />
            </Field>
            <Field label="Masse grasse (%)">
              <NumberInput
                step="0.1"
                value={corps.bodyFatPct ?? ""}
                onChange={(e) => bodyApi.upsert(date, { bodyFatPct: e.target.value === "" ? null : num(e.target.value) })}
              />
            </Field>
            <Field label="Muscle (kg)">
              <NumberInput
                step="0.1"
                value={corps.muscleKg ?? ""}
                onChange={(e) => bodyApi.upsert(date, { muscleKg: e.target.value === "" ? null : num(e.target.value) })}
              />
            </Field>
          </div>
        </Card>
  );

  const carteSommeil = (
    <Card data-echelles="">
          <SectionTitle>Sommeil &amp; forme</SectionTitle>
          {/* minmax(0, 1fr) et non 1fr : un champ horaire ne se retrecit pas
              sous sa largeur naturelle. Sur un ecran de 320 px, « Coucher » et
              « Lever » poussaient la page a 362 px — tout le Journal glissait
              sur le cote et la barre d'onglets sortait de l'ecran. */}
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 10, marginTop: 12 }}>
            <Field label="Coucher">
              <TextInput type="time" value={form.bedTime ?? ""} onChange={majSommeil("bedTime")} />
            </Field>
            <Field label="Lever">
              <TextInput type="time" value={form.wakeTime ?? ""} onChange={majSommeil("wakeTime")} />
            </Field>
          </div>
  
          {form.sleepHours != null && (
            <p
              style={{
                fontSize: 12.5,
                color: COLORS.gold,
                fontFamily: POLICES.chiffres,
                margin: "0 0 12px",
                fontWeight: 600
              }}
            >
              = {String(form.sleepHours).replace(".", ",")} h de sommeil
            </p>
          )}
  
          <ScaleField
            label="Qualité du sommeil"
            max={5}
            value={form.sleepQuality}
            onChange={(v) => formApi.upsert(date, { sleepQuality: v })}
          />
  
          <Field label="Pourquoi bien / mal dormi ? (optionnel)">
            <TextArea
              rows={2}
              placeholder="Ex : couché tard, réveils, café tardif, sport le soir..."
              value={form.sleepNote ?? ""}
              onChange={(e) => formApi.upsert(date, { sleepNote: e.target.value || null })}
            />
          </Field>
  
          <ScaleField label="Énergie" max={5} value={form.energy} onChange={(v) => formApi.upsert(date, { energy: v })} />
          <ScaleField label="Stress" max={10} value={form.stress} onChange={(v) => formApi.upsert(date, { stress: v })} />
  
          <Field label="Raison du stress (optionnel)">
            <TextArea
              rows={2}
              placeholder="Ex : deadline au travail, examen, conflit, fatigue..."
              value={form.stressNote ?? ""}
              onChange={(e) => formApi.upsert(date, { stressNote: e.target.value || null })}
            />
          </Field>
        </Card>
  );

  const objectif = (valeur) => (valeur != null ? valeur : "—");

  return (
    <div className="zone-seances" data-journal="">
      <DateNav date={date} onChange={setDate} iconePrecedent={ChevronLeft} iconeSuivant={ChevronRight} />

      {/* Carte « Aujourd'hui » (idée reprise de Fallen, 25 octobre 2026) :
          séance, nutrition et bilan du jour, d'un coup d'œil. */}
      {date === todayISO() && (
        <CarteAujourdhui
          lignes={lignesAujourdhui({
            routines,
            seances: sessionsApi.items,
            plan: planSemaine,
            profil: profile,
            totaux,
            objectifs: targets,
            bilanEnvoye: charger(CLE_BILAN_ENVOYE, null),
            semainePasseeNotee: semaineNotee(addDays(date, -7), logEntriesApi.items, sessionsApi.items, bodyApi.items),
            date
          })}
          onAction={(a) => (a.onglet ? onAller(a.onglet, a.intention) : a.intention && poserIntention(a.intention))}
        />
      )}

      <MotDuCoach mot={mot} contexte={contexteMot} />

      {/* Rappel de sauvegarde (repris de l'app Neiram, 24 octobre 2026) : le
          suivi ne vit que sur le telephone. */}
      {date === todayISO() && (
        <CarteSauvegarde
          premierJour={premierJourSuivi(logEntriesApi.items, formApi.items, bodyApi.items, sessionsApi.items)}
          nomProfil={profile?.name}
        />
      )}

      {/* Un ami vient d'inviter : la carte s'affiche ici, sans la chercher. */}
      {invitation && <CarteDefisAmis journal={formApi.items} seances={sessionsApi.items} />}

      <Card style={{ marginBottom: ESPACE.entreCartes }} data-carte="repas">
        <div className="en-tete-carte">
          <SectionTitle>{T.repas}</SectionTitle>
          <span style={{ fontSize: 14, color: COLORS.textMuted }}>
            <strong style={{ color: COLORS.text }}>{Math.round(totaux.calories)}</strong>
            {" / "}
            {objectif(targets?.calories)} kcal
          </span>
        </div>

        <div className="macros">
          {[
            ["Protéines", totaux.protein, targets?.protein, COLORS.gold],
            ["Glucides", totaux.carbs, targets?.carbs, COLORS.blue],
            ["Lipides", totaux.fat, targets?.fat, COLORS.orange]
          ].map(([nom, fait, but, couleur]) => (
            <div key={nom}>
              <span>{nom}</span>
              <strong>
                {Math.round(fait)} / {objectif(but)} g
              </strong>
              <div className="macros-barre">
                <div style={{ width: `${but ? Math.min(100, (fait / but) * 100) : 0}%`, background: couleur }} />
              </div>
            </div>
          ))}
        </div>

        {journeeVeille && journeeVeille.aliments > 0 && (
          <RepriseVeille journee resume={journeeVeille} deLaVeille={deLaVeille} onReprendre={() => copierLaVeille()} />
        )}

        <div>
          {SECTIONS_REPAS.map((section) => {
            const items = entreesDuJour.filter((e) => e.mealType === section.id);
            const repasVeille = items.length === 0 ? resumeCopie(copieDeLaVeille(section.id)) : null;
            const ouvrable = items.length > 0 || repasVeille.aliments > 0;
            const ouvert = ouvrable && repasOuvert === section.id;
            return (
              <div key={section.id} data-repas={section.id} className="repas">
                <div className="repas-ligne">
                  <button
                    type="button"
                    className="repas-titre"
                    disabled={!ouvrable}
                    aria-expanded={ouvert}
                    aria-label={T.ouvrirRepas(section.label)}
                    onClick={() => setRepasOuvert(ouvert ? null : section.id)}
                  >
                    <span className="ligne-textes">
                      <span className="ligne-titre">{section.label}</span>
                      <span className="ligne-detail">{ligneRepas(items)}</span>
                    </span>
                    {ouvrable && <ChevronDown size={18} style={{ color: COLORS.textFaint, transform: ouvert ? "rotate(180deg)" : "none" }} />}
                  </button>
                  <button type="button" onClick={() => setAjoutPour({ mealType: section.id, label: section.label })} className="bouton-discret">
                    + ajouter
                  </button>
                </div>

                {ouvert && items.length === 0 && (
                  <RepriseVeille resume={repasVeille} deLaVeille={deLaVeille} onReprendre={() => copierLaVeille(section.id)} />
                )}
                {ouvert && items.length > 0 && (
                  <div style={{ paddingBottom: 12 }}>
                    <button
                      onClick={() =>
                        setInviteEnregistrement({ mealType: section.id, nom: section.label, portions: "1" })
                      }
                      style={{
                        background: "none",
                        border: "none",
                        padding: "0 0 6px",
                        color: COLORS.gold,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 5
                      }}
                    >
                      <Star size={11} />
                      Enregistrer ce repas
                    </button>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {items.map((it) => (
                        <div
                          key={it.id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            background: COLORS.bgAlt,
                            borderRadius: 8,
                            padding: "8px 10px"
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 12.5, color: COLORS.text }}>{it.name}</div>
                            <div style={{ fontSize: 12, color: COLORS.textFaint, fontFamily: POLICES.chiffres }}>
                              {Math.round(num(it.calories))} kcal · P{num(it.protein)} G{num(it.carbs)} L
                              {num(it.fat)}
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                            <IconBtn libelle="Corriger" onClick={() => ouvrirCorrection(it)}>
                              <Pencil size={14} />
                            </IconBtn>
                            <IconBtn danger libelle="Supprimer" onClick={() => logEntriesApi.remove(it.id)}>
                              <Trash2 size={14} />
                            </IconBtn>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {suggestions.length > 0 && (
          <Repli titre="Pour compléter ta journée" detail={`Reste ${Math.round(restantAujourdhui.kcal)} kcal`} attribut="idees">
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {suggestions.map((it, i) => (
                <div
                  key={i}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    background: COLORS.bgAlt,
                    borderRadius: 8,
                    padding: "8px 10px"
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, color: COLORS.text }}>{it.name}</div>
                    <div style={{ fontSize: 12, color: COLORS.textFaint, fontFamily: POLICES.chiffres }}>
                      {it.kcal} kcal · P{it.p} G{it.c} L{it.f}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      logEntriesApi.add({
                        date,
                        mealType: repasSelonHeure(new Date().getHours()),
                        dishId: null,
                        name: it.name,
                        calories: it.kcal,
                        protein: it.p,
                        carbs: it.c,
                        fat: it.f
                      })
                    }
                    style={{
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      background: "none",
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: 8,
                      padding: "5px 10px",
                      color: COLORS.gold,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    <Plus size={12} />
                    Ajouter
                  </button>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "8px 0 0" }}>
              Suggestions filtrées selon ton régime et tes allergies (réglables dans le profil).
            </p>
          </Repli>
        )}
      </Card>

      <Card style={{ marginBottom: ESPACE.entreCartes }} data-carte="eau-pas">
        <div className="en-tete-carte">
          <SectionTitle>Hydratation</SectionTitle>
          <span style={{ fontSize: 14, color: COLORS.textMuted }}>
            <strong style={{ color: eauMl >= eauObjectifMl ? COLORS.good : COLORS.text }}>{fmtL(eauMl)}</strong> / {fmtL(eauObjectifMl)}
          </span>
        </div>
        <div className="macros-barre" style={{ margin: "12px 0 6px" }}>
          <div style={{ width: `${eauObjectifMl ? Math.min(100, (eauMl / eauObjectifMl) * 100) : 0}%`, background: COLORS.blue }} />
        </div>
        <p style={{ fontSize: 13, color: eauMl >= eauObjectifMl ? COLORS.good : COLORS.textMuted, margin: "0 0 10px" }}>
          {eauMl >= eauObjectifMl ? "Objectif atteint 💪" : `Reste ${fmtL(eauObjectifMl - eauMl)}`}
        </p>
        <div className="eau">
          <button type="button" aria-label={T.retirerEau} onClick={() => ajouterEau(-250)} disabled={eauMl <= 0}>
            −
          </button>
          {VOLUMES_ML.map((ml) => (
            <button key={ml} type="button" onClick={() => ajouterEau(ml)}>
              +{ml} ml
            </button>
          ))}
        </div>

        <div className="pas">
          <label htmlFor="pas-du-jour" className="ligne-textes">
            <span className="ligne-titre">{T.pasDuJour}</span>
            <span className="ligne-detail" style={{ color: pas >= pasObjectif ? COLORS.good : undefined }}>
              {pas >= pasObjectif ? "Objectif atteint 💪" : `Reste ${(pasObjectif - pas).toLocaleString("fr-FR")} pas sur ${pasObjectif.toLocaleString("fr-FR")}`}
            </span>
          </label>
          <NumberInput
            id="pas-du-jour"
            step="500"
            placeholder="Nombre de pas"
            value={form.steps ?? ""}
            onChange={(e) => formApi.upsert(date, { steps: e.target.value ? parseInt(e.target.value) : null })}
            style={{ width: 140, minHeight: 48, textAlign: "center" }}
          />
        </div>
      </Card>

      <TuilesSousPages
        titre={T.completer}
        tuiles={[
          { id: "sommeil", icone: <Moon size={22} />, titre: T.tuiles.sommeil, detail: ligneSommeil(form), contenu: carteSommeil },
          { id: "corps", icone: <Scale size={22} />, titre: T.tuiles.corps, detail: ligneCorps(corps), contenu: carteCorps },
          {
            id: "portions",
            icone: <Apple size={22} />,
            titre: T.tuiles.portions,
            detail: lignePortions(form),
            contenu: <PortionsDuJour form={form} onChanger={(cle, valeur) => formApi.upsert(date, { [cle]: valeur })} />
          },
          {
            // Mes habitudes et la leçon du jour (24 octobre 2026). La leçon
            // ne s'affiche que le jour même.
            id: "habitudes",
            icone: <ListeCochee />,
            titre: T.tuiles.habitudes,
            detail: ligneHabitudes({ habitudes: charger(CLE_HABITUDES, null), lecons: charger(CLE_LECONS, null), date, avecLecon: date === todayISO() }),
            contenu: (
              <>
                <CarteHabitudes key={date} date={date} onChange={rafraichir} />
                {date === todayISO() && <CarteLecon onChange={rafraichir} />}
              </>
            )
          },
          {
            // Defi 30 jours et defis entre amis (24 octobre 2026).
            id: "defis",
            icone: <Cible />,
            titre: T.tuiles.defis,
            detail: ligneDefi(charger(CLE_DEFIS, null), todayISO()),
            contenu: date === todayISO() && (
              <>
                <CarteDefi journal={formApi.items} repas={logEntriesApi.items} seances={sessionsApi.items} objectifs={targets} onChange={rafraichir} />
                {!invitation && <CarteDefisAmis journal={formApi.items} seances={sessionsApi.items} />}
              </>
            )
          },
          {
            id: "score",
            icone: <TrendingUp size={22} />,
            titre: T.tuiles.score,
            detail: ligneProgression(score, serie),
            contenu: (score != null || serie || motivation) && (
              <>
                <BandeauSerie serie={serie} />
                {score != null && (
                  <Card style={{ marginBottom: 16 }}>
                    <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
                      <ProgressRing value={score} size={96} stroke={9} label={libelleDuScore(score)} />
                      <div style={{ flex: 1, minWidth: 160 }}>
                        {composantes.map((p) => (
                          <MiniBar key={p.key} label={p.label} pct={p.value} valueLabel={`${Math.round(p.value)}%`} />
                        ))}
                      </div>
                    </div>
                  </Card>
                )}
                <MotivationCard text={motivation && motivation.replace(/(\d)\.(\d)/g, "$1,$2")} icone={Flame} />
              </>
            )
          }
        ]}
      />
      <Modal
        open={!!inviteEnregistrement}
        onClose={() => setInviteEnregistrement(null)}
        title="Enregistrer ce repas"
      >
        {inviteEnregistrement && (
          <div>
            <p style={{ fontSize: 12, color: COLORS.textMuted, margin: "0 0 12px", lineHeight: 1.5 }}>
              {entreesDuRepas(inviteEnregistrement.mealType).length} aliment
              {entreesDuRepas(inviteEnregistrement.mealType).length > 1 ? "s" : ""} seront enregistrés avec
              leurs quantités et leurs macros. Tu pourras réinjecter ce repas en un clic.
            </p>

            <Field label="Nom du repas">
              <TextInput
                placeholder="Ex : Petit-déj protéiné"
                value={inviteEnregistrement.nom}
                onChange={(e) => setInviteEnregistrement({ ...inviteEnregistrement, nom: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") confirmerEnregistrementRepas();
                }}
              />
            </Field>

            <Field label="Cette recette fait combien de portions ?">
              <NumberInput decimal
                min="1"
                step="1"
                value={inviteEnregistrement.portions}
                onChange={(e) =>
                  setInviteEnregistrement({ ...inviteEnregistrement, portions: e.target.value })
                }
              />
              <p style={{ fontSize: 12, color: COLORS.textFaint, margin: "6px 0 0", lineHeight: 1.45 }}>
                Laisse 1 si tu as saisi une seule assiette. Mets 8 si tu as saisi toute la pâte à pancakes
                et qu'elle donne 8 pancakes : l'appli divisera pour toi.
              </p>
            </Field>

            <Btn
              onClick={confirmerEnregistrementRepas}
              disabled={!inviteEnregistrement.nom.trim()}
              style={{ width: "100%" }}
            >
              Enregistrer
            </Btn>
          </div>
        )}
      </Modal>

      <AjoutAliment
        open={!!ajoutPour}
        onClose={() => setAjoutPour(null)}
        titreRepas={ajoutPour && (date === todayISO() ? ajoutPour.label : `${ajoutPour.label}, ${fmtDateShort(date)}`)}
        repasTypes={repasTypes}
        plats={dishesApi?.items || []}
        onAjouterRepasType={ajouterRepasType}
        onSupprimerRepasType={(id) => setRepasTypes(supprimerRepasType(repasTypes, id))}
        onAjouterPlat={ajouterPlat}
        onAjouterLibre={ajouterAuRepas}
        onMemoriserPoidsRepasType={memoriserPoidsRepasType}
        habitudePesee={profile?.weighsStaples}
      />

      {/* TEXTE-NOUVEAU
          Cet écran n'existe pas dans l'application d'origine, qui ne
          proposait qu'une croix pour supprimer une ligne (index.html,
          ligne 2474). Corriger une valeur y demandait de tout ressaisir.
          Les libellés ci-dessous sont donc nécessairement nouveaux. Le
          titre dit « Corriger » et non « Modifier » : c'est le mot juste
          pour rectifier une estimation, et il n'accuse personne. */}
      <Modal open={!!aCorriger} onClose={fermerCorrection} title="Corriger l'aliment">
        {saisieCorrection && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ fontSize: 12, color: COLORS.textMuted, margin: 0, lineHeight: 1.5 }}>
              Ajuste ce qui ne correspond pas. Une estimation par photo donne un ordre de grandeur — tu sais
              souvent mieux qu'elle ce qu'il y avait dans l'assiette.
            </p>

            <Field label="Nom">
              <TextInput
                value={saisieCorrection.name}
                onChange={(e) => setSaisieCorrection({ ...saisieCorrection, name: e.target.value })}
              />
            </Field>

            {porteUneQuantite(aCorriger) && (
              <Field label="Quantité en grammes">
                <NumberInput decimal value={saisieCorrection.grams} onChange={(e) => changerQuantite(e.target.value)} />
              </Field>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 10 }}>
              <Field label="kcal">
                <NumberInput decimal
                  value={saisieCorrection.calories}
                  onChange={(e) => setSaisieCorrection({ ...saisieCorrection, calories: e.target.value })}
                />
              </Field>
              <Field label="P (g)">
                <NumberInput decimal
                  value={saisieCorrection.protein}
                  onChange={(e) => setSaisieCorrection({ ...saisieCorrection, protein: e.target.value })}
                />
              </Field>
              <Field label="G (g)">
                <NumberInput decimal
                  value={saisieCorrection.carbs}
                  onChange={(e) => setSaisieCorrection({ ...saisieCorrection, carbs: e.target.value })}
                />
              </Field>
              <Field label="L (g)">
                <NumberInput decimal
                  value={saisieCorrection.fat}
                  onChange={(e) => setSaisieCorrection({ ...saisieCorrection, fat: e.target.value })}
                />
              </Field>
            </div>

            {erreurCorrection && (
              <p style={{ fontSize: 12, color: COLORS.bad, margin: 0 }}>{erreurCorrection}</p>
            )}

            <Btn onClick={enregistrerCorrection} style={{ width: "100%" }}>
              Enregistrer
            </Btn>
          </div>
        )}
      </Modal>
      {/* FIN-TEXTE-NOUVEAU */}
    </div>
  );
}
