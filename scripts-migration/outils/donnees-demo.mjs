/**
 * Donnees de demonstration pour les captures des stores.
 *
 * Six semaines de suivi plausibles (perte de poids moderee, 3 seances par
 * semaine, sommeil et hydratation reguliers). Tout est invente : aucune
 * donnee reelle d'utilisateur.
 *
 * La fonction est injectee dans la page (addInitScript) : elle ne doit
 * dependre d'aucune variable exterieure.
 */

export function remplirDemo(jour) {
  const d = (decalage) => {
    const x = new Date(jour + "T12:00:00Z");
    x.setUTCDate(x.getUTCDate() + decalage);
    return x.toISOString().slice(0, 10);
  };
  const set = (cle, valeur) => localStorage.setItem(cle, JSON.stringify(valeur));
  // Generateur pseudo-aleatoire fixe : les captures sont identiques d'une fois sur l'autre.
  let graine = 7;
  const hasard = () => {
    graine = (graine * 16807) % 2147483647;
    return (graine - 1) / 2147483646;
  };

  set("coach_profile", {
    name: "Alex", sex: "homme", age: 32, heightCm: 178, startWeightKg: 84,
    activityLevel: "modere", goal: "perte", sessionsPerWeek: 3, trainingMode: "app", coachingMode: "enligne", firstName: "Alex", targetWeightKg: 78,
    dietType: "aucun", allergies: [], allergiesDeclarees: true,
    avertissementAccepteLe: d(-45)
  });

  // Poids : de 84 a ~80,1 kg en 6 semaines, avec le bruit d'une vraie balance.
  const poids = [];
  for (let i = -42; i <= 0; i++) {
    if (i % 2 !== 0 && i !== 0) continue;
    const tendance = 84 - (3.9 * (i + 42)) / 42;
    poids.push({ id: "p" + i, date: d(i), weightKg: Math.round((tendance + (hasard() - 0.5) * 0.6) * 10) / 10 });
  }
  set("coach_body_logs", poids);

  // Mensurations hebdomadaires.
  const mesures = [];
  for (let s = 6; s >= 0; s--) {
    const k = 6 - s;
    mesures.push({
      id: "m" + s, date: d(-7 * s),
      poitrine: 104 - k * 0.3, taille: 93 - k * 0.8, hanches: 101 - k * 0.4,
      brasD: 36.5, brasG: 36.2, cuisseD: 58 - k * 0.2, cuisseG: 57.8 - k * 0.2, molletD: 38, molletG: 37.8
    });
  }
  set("coach_measurements", mesures);

  // Journal du jour : sommeil, energie, eau, pas.
  const journal = [];
  for (let i = -42; i <= 0; i++) {
    const h = 6.6 + hasard() * 1.4;
    // Le lever suit le coucher et la duree : 23 h plus m minutes plus la nuit.
    const sleepHours = Math.round(h * 4) / 4;
    const m = Math.floor(hasard() * 3) * 15;
    const lever = m + sleepHours * 60 - 60;
    const deux = (n) => String(n).padStart(2, "0");
    journal.push({
      id: "j" + i, date: d(i),
      sleepHours,
      bedTime: "23:" + deux(m),
      wakeTime: deux(Math.floor(lever / 60)) + ":" + deux(lever % 60),
      sleepQuality: 3 + Math.round(hasard() * 2),
      energy: 3 + Math.round(hasard() * 2),
      stress: 2 + Math.round(hasard() * 3),
      waterMl: i === 0 ? 1500 : 1750 + Math.round(hasard() * 6) * 125,
      steps: i === 0 ? 7840 : 6500 + Math.round(hasard() * 50) * 100
    });
  }
  set("coach_daily_form", journal);

  // Repas : aujourd'hui (petit-dejeuner, dejeuner, collation ; le diner reste a venir)
  // et les jours precedents pour les tendances.
  const repasTypes = [
    { meal: "petit-dejeuner", name: "Flocons d'avoine, banane, skyr", calories: 455, protein: 28, carbs: 66, fat: 8, fiber: 7 },
    { meal: "dejeuner", name: "Poulet, riz basmati, brocolis", calories: 640, protein: 52, carbs: 72, fat: 14, fiber: 6 },
    { meal: "collation", name: "Pomme et amandes", calories: 210, protein: 6, carbs: 22, fat: 12, fiber: 5 },
    { meal: "diner", name: "Saumon, patate douce, haricots verts", calories: 590, protein: 40, carbs: 48, fat: 24, fiber: 8 }
  ];
  const entrees = [];
  for (let i = -42; i <= 0; i++) {
    repasTypes.forEach((r, n) => {
      if (i === 0 && r.meal === "diner") return;
      const f = i === 0 ? 1 : 0.9 + hasard() * 0.25;
      entrees.push({
        id: "e" + i + "_" + n, date: d(i), mealType: r.meal, name: r.name,
        calories: Math.round(r.calories * f), protein: Math.round(r.protein * f),
        carbs: Math.round(r.carbs * f), fat: Math.round(r.fat * f), fiber: Math.round(r.fiber * f)
      });
    });
  }
  set("coach_log_entries", entrees);

  set("coach_dishes", [
    { id: "pl1", name: "Bowl poulet teriyaki", calories: 610, protein: 45, carbs: 68, fat: 15 },
    { id: "pl2", name: "Omelette 3 œufs, épinards, feta", calories: 380, protein: 27, carbs: 4, fat: 28 },
    { id: "pl3", name: "Pâtes complètes, bolognaise maison", calories: 690, protein: 41, carbs: 82, fat: 19 },
    { id: "pl4", name: "Skyr, fruits rouges, granola", calories: 290, protein: 22, carbs: 38, fat: 5 }
  ]);

  // Seances : 3 par semaine, charges en progression.
  set("coach_routines", [
    { id: "r1", name: "Haut du corps", description: "Pectoraux, dos, épaules", color: "#F8D040" },
    { id: "r2", name: "Bas du corps", description: "Quadriceps, ischios, fessiers", color: "#5B9FEF" },
    { id: "r3", name: "Full body", description: "Séance complète", color: "#4ADE80" }
  ]);
  const seances = [];
  const plan = [
    { routineId: "r1", exos: [["Développé couché", 4, 8, 60], ["Tractions", 4, 6, 0], ["Développé militaire", 3, 10, 35], ["Rowing barre", 3, 10, 50]] },
    { routineId: "r2", exos: [["Squat", 4, 6, 80], ["Soulevé de terre roumain", 3, 10, 70], ["Fentes marchées", 3, 12, 16]] },
    { routineId: "r3", exos: [["Soulevé de terre", 3, 5, 100], ["Pompes lestées", 3, 10, 10], ["Gainage", 3, 1, 0]] }
  ];
  // Lundi, mercredi, vendredi de chacune des 6 dernieres semaines.
  const lundi = -((new Date(jour + "T12:00:00Z").getUTCDay() + 6) % 7);
  for (let s = 5; s >= 0; s--) {
    [0, 2, 4].forEach((j, n) => {
      const date = d(lundi - 7 * s + j);
      if (date > jour) return;
      const p = plan[n];
      seances.push({
        id: "s" + s + n, date, routineId: p.routineId, durationMin: 50 + Math.round(hasard() * 15), rpe: 7 + Math.round(hasard() * 2) / 2,
        exercises: p.exos.map(([name, sets, reps, w], k) => ({
          id: "x" + s + n + k, name, mode: "muscu", sets, reps,
          weight: w ? String(w + (5 - s) * (w >= 60 ? 2.5 : 1)) : "", rpe: "7"
        }))
      });
    });
  }
  set("coach_sessions", seances);

  // Accord IA deja donne : pas d'ecran d'accord au milieu d'une capture.
  localStorage.setItem("cn_consentement_ia", JSON.stringify({ accepte: true, version: 2, le: d(-40) + "T09:00:00.000Z" }));
}
