/**
 * Corps en 3D qui execute l'exercice, muscles cibles en rouge.
 * Charge a la demande : lazy(() => import("../anatomie/Mouvement3D.jsx")).
 * Props : exercice (nom affiche), sexe ("homme" | "femme").
 * Ne rend rien si l'exercice n'est pas reconnu : jamais un faux mouvement.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { COLORS, CIBLE, POLICES } from "../tokens.js";
import { mouvementReduit } from "../lib/mouvement.js";
import { LIBELLES_MUSCLES, mouvementPour } from "./correspondance.js";
import { CREDIT_CORPS, chargerCorps } from "./corps.js";
import { creerMoteur } from "./moteur.js";
import { creerSquelette, palette } from "./squelette.js";
import { camera, etat, instantCle, objets, phase, preparer } from "./animation.js";

const ROUGE = "#EB1F22", ROSE = "#E59A93"; // teintes de la scene, reprises dans la legende
const HAUTEUR_MAX = 400;
const modulo = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

const Trait = ({ children }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{children}</svg>
);
const IconeLecture = () => <Trait><path d="M7 4.6v14.8a1 1 0 0 0 1.5.86l12-7.4a1 1 0 0 0 0-1.72l-12-7.4A1 1 0 0 0 7 4.6Z" /></Trait>;
const IconePause = () => <Trait><rect x="5.5" y="4" width="4.6" height="16" rx="1.2" /><rect x="13.9" y="4" width="4.6" height="16" rx="1.2" /></Trait>;

/** Boucle d'image : tout ce qui bouge vit ici, hors de React. */
function creerScene(hote, corps, { onPhase, onPerte, onTourne }) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
  const moteur = creerMoteur(canvas);
  moteur.poserCorps(corps);
  hote.prepend(canvas);
  const S = creerSquelette(corps);
  let A = null, t = 0, vitesse = 1, joue = false, vu = true, onglet = !document.hidden, id = 0, avant = 0;
  let lacet = 0, tangage = 8, but = null, w = 1, h = 1, libelle = "";
  let plafond = 2, lents = 0, images = 0;

  const tailler = () => {
    const r = hote.getBoundingClientRect();
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    moteur.redimensionner(w, h, Math.min(plafond, window.devicePixelRatio || 1));
  };
  const peindre = () => {
    if (!A) return;
    const J = etat(A, t);
    moteur.dessiner({ os: palette(S, J), objets: objets(A, J, t), camera: camera(A, lacet, tangage, w / h) });
    const l = phase(A, t) || "";
    if (l !== libelle) { libelle = l; onPhase(l); }
  };
  const image = (n) => {
    id = 0;
    const dt = Math.min(100, avant ? n - avant : 16) / 1000;
    // Telephone lent : on baisse la finesse de l'image plutot que la fluidite.
    if (avant && joue) { images++; if (n - avant > 24) lents++; if (images === 45) { if (lents > 22 && plafond > 1) { plafond = plafond > 1.5 ? 1.5 : 1; tailler(); } images = lents = 0; } }
    avant = n;
    if (joue) t = (t + dt * vitesse) % A.duree;
    if (but !== null) {
      const e = modulo(but - lacet);
      if (Math.abs(e) < 0.3 || mouvementReduit()) { lacet = but; but = null; } else lacet += e * (1 - Math.exp(-dt * 11));
    }
    peindre();
    relancer();
  };
  function relancer() {
    if (!id && A && vu && onglet && (joue || but !== null)) id = requestAnimationFrame(image);
    if (!id) avant = 0;
  }
  const uneFois = () => { if (!id && vu && onglet) peindre(); };

  const ro = new ResizeObserver(() => { tailler(); uneFois(); });
  ro.observe(hote);
  const io = new IntersectionObserver((e) => { vu = e[e.length - 1].isIntersecting; if (!vu && id) { cancelAnimationFrame(id); id = 0; } uneFois(); relancer(); });
  io.observe(hote);
  const surOnglet = () => { onglet = !document.hidden; if (!onglet && id) { cancelAnimationFrame(id); id = 0; } uneFois(); relancer(); };
  document.addEventListener("visibilitychange", surOnglet);
  const surPerte = (e) => { e.preventDefault(); onPerte(); };
  canvas.addEventListener("webglcontextlost", surPerte);

  // Tourner au doigt : le geste vertical reste au defilement de la page (touch-action: pan-y).
  let doigt = null;
  const bas = (e) => { if (doigt || e.button) return; doigt = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { hote.setPointerCapture(e.pointerId); } catch (x) { /* pointeur deja parti */ } };
  const bouge = (e) => {
    if (!doigt || e.pointerId !== doigt.id) return;
    const dx = e.clientX - doigt.x; if (!dx) return;
    doigt.x = e.clientX; but = null; lacet = modulo(lacet - dx * 0.55); onTourne(); uneFois();
  };
  const haut = (e) => { if (doigt && e.pointerId === doigt.id) doigt = null; };
  hote.addEventListener("pointerdown", bas); hote.addEventListener("pointermove", bouge);
  hote.addEventListener("pointerup", haut); hote.addEventListener("pointercancel", haut);

  tailler();
  return {
    exercice(m, femme) {
      A = preparer(S, m.id);
      moteur.cibler(m.principaux, m.secondaires, femme);
      lacet = A.lacet; tangage = A.tangage; but = null; t = joue ? 0 : instantCle(A); libelle = "";
      uneFois(); relancer();
    },
    jouer(x) { joue = x; relancer(); },
    vitesse(x) { vitesse = x; },
    vue(v) { but = v === "face" ? 0 : v === "dos" ? 180 : A.lacet < 0 ? -90 : 90; relancer(); },
    detruire() {
      if (id) cancelAnimationFrame(id);
      A = null; ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", surOnglet);
      canvas.removeEventListener("webglcontextlost", surPerte);
      hote.removeEventListener("pointerdown", bas); hote.removeEventListener("pointermove", bouge);
      hote.removeEventListener("pointerup", haut); hote.removeEventListener("pointercancel", haut);
      moteur.detruire(); canvas.remove();
    }
  };
}

const bouton = {
  minWidth: CIBLE, height: CIBLE, padding: 0, border: "none", borderRadius: 22, cursor: "pointer",
  display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  background: "rgba(40,40,45,0.82)", color: COLORS.text, fontFamily: POLICES.texte, fontSize: 14, fontWeight: 600
};
const VUES = [["face", "Face"], ["profil", "Profil"], ["dos", "Dos"]];

function Legende({ couleur, titre, cles }) {
  if (!cles.length) return null;
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 5, background: couleur, flexShrink: 0 }} />
      <span style={{ minWidth: 0 }}>
        <span style={{ color: COLORS.textMuted }}>{titre} </span>
        <span style={{ color: COLORS.text }}>{cles.map((c, i) => (i ? LIBELLES_MUSCLES[c].toLowerCase() : LIBELLES_MUSCLES[c])).join(", ")}</span>
      </span>
    </div>
  );
}

export default function Mouvement3D({ exercice, sexe = "homme" }) {
  const m = useMemo(() => mouvementPour(exercice), [exercice]);
  const id = m ? m.id : null;
  const hote = useRef(null), scene = useRef(null), pertes = useRef(0);
  const [statut, setStatut] = useState("charge"); // charge, pret, hors-ligne, impossible
  const [essai, setEssai] = useState(0);
  const [joue, setJoue] = useState(() => !mouvementReduit());
  const [lent, setLent] = useState(false);
  const [vue, setVue] = useState(null);
  const [libelle, setLibelle] = useState("");
  const [credits, setCredits] = useState(false);

  useEffect(() => {
    if (!id) return undefined;
    let vivant = true;
    setStatut("charge");
    chargerCorps(sexe).then((corps) => {
      if (!vivant || !hote.current) return;
      try {
        scene.current = creerScene(hote.current, corps, {
          onPhase: setLibelle,
          onTourne: () => setVue(null),
          // Le telephone a repris la memoire graphique : on refait la scene, trois fois au plus.
          onPerte: () => { if (vivant) { if (++pertes.current > 3) setStatut("impossible"); else setEssai((n) => n + 1); } }
        });
        setStatut("pret");
      } catch (e) { setStatut("impossible"); }
    }, () => { if (vivant) setStatut("hors-ligne"); });
    return () => { vivant = false; if (scene.current) { scene.current.detruire(); scene.current = null; } };
  }, [sexe, essai, !id]);

  useEffect(() => { if (statut === "pret" && scene.current) scene.current.jouer(joue); }, [statut, joue, essai]);
  useEffect(() => { if (statut === "pret" && scene.current) scene.current.vitesse(lent ? 0.5 : 1); }, [statut, lent, essai]);
  useEffect(() => {
    if (statut !== "pret" || !scene.current || !m) return;
    setVue(null);
    try { scene.current.exercice(m, sexe === "femme"); } catch (e) { setStatut("impossible"); }
  }, [statut, id, sexe, essai]);

  if (!m) return null;
  const pret = statut === "pret";
  const noms = m.principaux.map((c) => LIBELLES_MUSCLES[c]).join(", ").toLowerCase();

  return (
    <section aria-label={"Mouvement en 3D : " + exercice} style={{ fontFamily: POLICES.texte }}>
      <div
        ref={hote}
        role="img"
        aria-label={"Corps en 3D qui exécute l'exercice " + exercice + ". Muscles principaux : " + noms + "."}
        style={{
          position: "relative", overflow: "hidden", width: "100%", aspectRatio: "1 / 1", maxHeight: HAUTEUR_MAX,
          background: COLORS.bg, borderRadius: 16, touchAction: "pan-y", cursor: pret ? "grab" : "default", userSelect: "none", WebkitUserSelect: "none"
        }}
      >
        {!pret && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center", color: COLORS.textMuted, fontSize: 14, lineHeight: 1.5 }}>
            {statut === "charge" && <span>Chargement du corps en 3D…</span>}
            {statut === "impossible" && <span>L'animation 3D ne s'affiche pas sur ce téléphone. Les muscles ciblés sont juste en dessous.</span>}
            {statut === "hors-ligne" && (
              <>
                <span>Le corps en 3D se charge une seule fois, avec du réseau. Ensuite, il marche hors ligne.</span>
                <button type="button" onClick={() => setEssai((n) => n + 1)} style={{ ...bouton, padding: "0 20px" }}>Réessayer</button>
              </>
            )}
          </div>
        )}
      </div>

      {pret && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
            <button type="button" aria-label={joue ? "Mettre en pause" : "Lire le mouvement"} onClick={() => setJoue(!joue)} style={bouton}>
              {joue ? <IconePause /> : <IconeLecture />}
            </button>
            <span data-phase style={{ flex: 1, minWidth: 0, textAlign: "center", color: COLORS.text, fontSize: 15, fontWeight: 600, lineHeight: 1.3, minHeight: 39, display: "flex", alignItems: "center", justifyContent: "center" }}>{libelle}</span>
            <button type="button" aria-pressed={lent} aria-label={lent ? "Vitesse 0,5. Revenir à la vitesse normale" : "Vitesse normale. Passer au ralenti"} onClick={() => setLent(!lent)} style={{ ...bouton, minWidth: 52 }}>
              {lent ? "0,5×" : "1×"}
            </button>
          </div>
          <div role="group" aria-label="Angle de vue" style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {VUES.map(([cle, nom]) => (
              <button
                key={cle} type="button" aria-pressed={vue === cle}
                onClick={() => { setVue(cle); if (scene.current) scene.current.vue(cle); }}
                style={{ ...bouton, flex: 1, borderRadius: 12, background: vue === cle ? COLORS.borderLight : COLORS.surface, color: vue === cle ? COLORS.text : COLORS.textMuted }}
              >
                {nom}
              </button>
            ))}
          </div>
        </>
      )}

      <div style={{ display: "grid", gap: 8, marginTop: 20, fontSize: 14, lineHeight: 1.45 }}>
        <Legende couleur={ROUGE} titre="Principal" cles={m.principaux} />
        <Legende couleur={ROSE} titre="Secondaire" cles={m.secondaires} />
      </div>
      <button type="button" aria-expanded={credits} onClick={() => setCredits(!credits)} style={{ minHeight: CIBLE, padding: 0, border: "none", background: "none", color: COLORS.textFaint, fontFamily: POLICES.texte, fontSize: 12, textAlign: "left", lineHeight: 1.5, cursor: "pointer" }}>
        {credits ? CREDIT_CORPS : "Crédits du corps en 3D"}
      </button>
    </section>
  );
}
