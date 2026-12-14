import type { RunSegment, RunWorkout } from "../run-workout";
import type { PlanDay, PlanDefinition, PlanExercise } from "./types";

/**
 * Preparazione Hyrox in 12 settimane, affiancata alla Multifrequenza 4x.
 * Tre sedute a settimana nei giorni liberi dalla palestra:
 * H1 corsa di qualità (+ erg), H2 corsa facile in Z2, H3 seduta specifica
 * (corsa sotto fatica + stazioni). Fasi: base 1-4, costruzione 5-8,
 * picco 9-11, scarico e gara 12. Settimane 4 e 8 di scarico.
 * I passi non sono fissati: si ricavano dal test sui 5 km della settimana 1.
 */

const RUN = "Running (Outdoor)";

/** Una stazione o un tratto di corsa a distanza (metri per serie) */
const meters = (name: string, distance: number, restSeconds: number, notes?: string, sets = 1): PlanExercise => ({
  name,
  sets,
  repsMin: 1,
  repsMax: 1,
  restSeconds,
  targetDistance: distance,
  ...(notes ? { notes } : {}),
});

const reps = (name: string, count: number, restSeconds: number, notes?: string, sets = 1): PlanExercise => ({
  name,
  sets,
  repsMin: count,
  repsMax: count,
  restSeconds,
  ...(notes ? { notes } : {}),
});

type Station = PlanExercise;

/** Giri "1 km di corsa + stazione": la corsa sotto fatica di Hyrox */
function rounds(stations: Station[], runNote: string, runKm = 1): PlanExercise[] {
  return stations.flatMap((station) => [meters(RUN, runKm * 1000, 0, runNote), station]);
}

const warmup = (minutes = 15): RunSegment => ({ type: "WARMUP", repeat: 1, durationS: minutes * 60 });
const cooldown = (minutes = 10): RunSegment => ({ type: "COOLDOWN", repeat: 1, durationS: minutes * 60 });

function intervals(count: number, distanceM: number, recoveryS: number, note: string): RunWorkout {
  return {
    kind: "INTERVALS",
    segments: [
      warmup(),
      { type: "WORK", repeat: count, distanceM, note },
      { type: "RECOVERY", repeat: count, durationS: recoveryS, note: "corsa lenta" },
      cooldown(),
    ],
  };
}

function easy(minutes: number, notes = "Z2: ritmo a cui riesci a parlare · 4 allunghi da 20\" alla fine"): RunWorkout {
  return { kind: "EASY", durationMin: minutes, segments: [], notes };
}

const TEN_K = "passo 10 km · RPE 8";
const RACE_PACE = "passo gara Hyrox · RPE 7-8";
const THRESHOLD = "soglia · RPE 8";

// ─── H1: corsa di qualità + erg ─────────────────────────────────────────────

interface QualityWeek {
  title: string;
  run: RunWorkout;
  erg?: PlanExercise;
}

const QUALITY: QualityWeek[] = [
  {
    title: "Test 5 km + SkiErg",
    run: {
      kind: "RACE",
      distanceKm: 5,
      segments: [warmup(), { type: "WORK", repeat: 1, distanceM: 5000, note: "test a tutta: il tempo fissa i passi" }, cooldown()],
      notes: "Dal passo dei 5 km (P5k): Z2 = P5k + 1'15\"-1'45\", soglia = P5k + 10-15\", passo gara = P5k + 30-45\"",
    },
    erg: meters("SkiErg", 250, 60, "Forte, tecnica pulita", 4),
  },
  { title: "Ripetute 6×800 m + Vogatore", run: intervals(6, 800, 90, TEN_K), erg: meters("Rowing Machine", 250, 60, "Forte, cadenza 28-32", 4) },
  { title: "Ripetute 8×800 m + SkiErg", run: intervals(8, 800, 90, TEN_K), erg: meters("SkiErg", 250, 60, "Forte", 5) },
  { title: "Scarico · 4×800 m + SkiErg", run: intervals(4, 800, 90, TEN_K), erg: meters("SkiErg", 250, 60, "Scarico: ritmo comodo", 3) },
  { title: "Ripetute 5×1 km + Vogatore", run: intervals(5, 1000, 90, "passo gara −5\"/km · RPE 8"), erg: meters("Rowing Machine", 500, 90, "Soglia", 4) },
  { title: "Ripetute 6×1 km + SkiErg", run: intervals(6, 1000, 90, "passo gara −5\"/km · RPE 8"), erg: meters("SkiErg", 500, 90, "Soglia", 4) },
  { title: "Ripetute 6×1 km + Vogatore", run: intervals(6, 1000, 75, "passo gara −5\"/km · RPE 8"), erg: meters("Rowing Machine", 500, 90, "Soglia", 5) },
  { title: "Scarico · 4×1 km + SkiErg", run: intervals(4, 1000, 90, RACE_PACE), erg: meters("SkiErg", 500, 90, "Scarico: ritmo comodo", 3) },
  { title: "Soglia 3×2 km + Vogatore", run: intervals(3, 2000, 120, THRESHOLD), erg: meters("Rowing Machine", 500, 90, "Soglia", 3) },
  { title: "Ripetute 8×1 km + SkiErg", run: intervals(8, 1000, 60, RACE_PACE), erg: meters("SkiErg", 500, 90, "Soglia", 3) },
  { title: "Soglia 3×2 km + Vogatore", run: intervals(3, 2000, 120, THRESHOLD), erg: meters("Rowing Machine", 500, 90, "Soglia", 3) },
  { title: "Rifinitura · 4×1 km", run: intervals(4, 1000, 90, RACE_PACE) },
];

// ─── H2: corsa facile ───────────────────────────────────────────────────────

const EASY_MINUTES = [35, 40, 45, 30, 45, 50, 55, 35, 50, 45, 40, 20];

// ─── H3: seduta specifica ───────────────────────────────────────────────────

const LIGHT = "Peso leggero-medio: cura la tecnica";
const RACE_WEIGHT = "Peso di gara della tua categoria";

const SPECIFIC: { title: string; exercises: PlanExercise[] }[] = [
  {
    title: "Specifica · stazioni 1-4 al 50%",
    exercises: rounds(
      [
        meters("SkiErg", 500, 120, LIGHT),
        meters("Sled Push", 25, 120, LIGHT),
        meters("Sled Pull", 25, 120, LIGHT),
        meters("Burpee Broad Jump", 40, 120),
      ],
      "RPE 7"
    ),
  },
  {
    title: "Specifica · stazioni 5-8 al 50%",
    exercises: rounds(
      [
        meters("Rowing Machine", 500, 120),
        meters("Farmer's Walk", 100, 120, LIGHT),
        meters("Sandbag Lunge", 50, 120, LIGHT),
        reps("Wall Ball", 50, 120, "Serie da 15-20, spezza prima del cedimento"),
      ],
      "RPE 7"
    ),
  },
  {
    title: "Specifica · stazioni 1-4 al 60%",
    exercises: rounds(
      [
        meters("SkiErg", 600, 120),
        meters("Sled Push", 30, 120, RACE_WEIGHT),
        meters("Sled Pull", 30, 120, RACE_WEIGHT),
        meters("Burpee Broad Jump", 50, 120),
      ],
      "RPE 7"
    ),
  },
  {
    title: "Scarico · 3 giri misti",
    exercises: rounds(
      [meters("SkiErg", 500, 120), reps("Wall Ball", 30, 120), meters("Farmer's Walk", 100, 120)],
      "RPE 6, scarico"
    ),
  },
  {
    title: "Compromised · 6 giri al 75%",
    exercises: rounds(
      [
        meters("SkiErg", 750, 90),
        meters("Sled Push", 40, 90, RACE_WEIGHT),
        meters("Sled Pull", 40, 90, RACE_WEIGHT),
        meters("Burpee Broad Jump", 60, 90),
        meters("Rowing Machine", 750, 90),
        meters("Farmer's Walk", 150, 90, RACE_WEIGHT),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Compromised · 6 giri al 75%",
    exercises: rounds(
      [
        meters("Rowing Machine", 750, 90),
        meters("Farmer's Walk", 150, 90, RACE_WEIGHT),
        meters("Sandbag Lunge", 75, 90, RACE_WEIGHT),
        reps("Wall Ball", 75, 90, RACE_WEIGHT),
        meters("SkiErg", 750, 90),
        meters("Sled Push", 40, 90, RACE_WEIGHT),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Mezzo Hyrox · stazioni 1-4 complete",
    exercises: rounds(
      [
        meters("SkiErg", 1000, 0, "Senza pause, come in gara"),
        meters("Sled Push", 50, 0, RACE_WEIGHT),
        meters("Sled Pull", 50, 0, RACE_WEIGHT),
        meters("Burpee Broad Jump", 80, 0),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Scarico · 4 giri al 50%",
    exercises: rounds(
      [
        meters("Rowing Machine", 500, 120),
        meters("Farmer's Walk", 100, 120),
        meters("Sandbag Lunge", 50, 120),
        reps("Wall Ball", 50, 120),
      ],
      "RPE 6, scarico"
    ),
  },
  {
    title: "Mezzo Hyrox · stazioni 5-8 complete",
    exercises: rounds(
      [
        meters("Rowing Machine", 1000, 0, "Senza pause, come in gara"),
        meters("Farmer's Walk", 200, 0, RACE_WEIGHT),
        meters("Sandbag Lunge", 100, 0, RACE_WEIGHT),
        reps("Wall Ball", 100, 0, RACE_WEIGHT),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Simulazione gara",
    exercises: rounds(
      [
        meters("SkiErg", 1000, 0, "Simulazione: ritmo gara, transizioni veloci"),
        meters("Sled Push", 50, 0, RACE_WEIGHT),
        meters("Sled Pull", 50, 0, RACE_WEIGHT),
        meters("Burpee Broad Jump", 60, 0),
        meters("Rowing Machine", 1000, 0),
        meters("Farmer's Walk", 200, 0, RACE_WEIGHT),
        meters("Sandbag Lunge", 75, 0, RACE_WEIGHT),
        reps("Wall Ball", 75, 0, RACE_WEIGHT),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Richiamo · 4 giri",
    exercises: rounds(
      [
        reps("Wall Ball", 50, 90, RACE_WEIGHT),
        meters("Sandbag Lunge", 50, 90, RACE_WEIGHT),
        meters("SkiErg", 500, 90),
        meters("Sled Push", 25, 90, RACE_WEIGHT),
      ],
      RACE_PACE
    ),
  },
  {
    title: "Gara Hyrox",
    exercises: rounds(
      [
        meters("SkiErg", 1000, 0),
        meters("Sled Push", 50, 0),
        meters("Sled Pull", 50, 0),
        meters("Burpee Broad Jump", 80, 0),
        meters("Rowing Machine", 1000, 0),
        meters("Farmer's Walk", 200, 0),
        meters("Sandbag Lunge", 100, 0),
        reps("Wall Ball", 100, 0),
      ],
      "Primo km controllato"
    ),
  },
];

const week = (index: number): PlanDay[] => {
  const n = index + 1;
  const quality = QUALITY[index];
  return [
    {
      name: `H1 — S${n} · ${quality.title}`,
      workoutType: quality.erg ? "CUSTOM" : "CARDIO",
      run: quality.run,
      exercises: quality.erg ? [quality.erg] : [],
    },
    {
      name: `H2 — S${n} · Corsa facile ${EASY_MINUTES[index]}'`,
      workoutType: "CARDIO",
      run: easy(EASY_MINUTES[index], n === 12 ? "Sciolta, con 4 allunghi: niente fatica a 2-3 giorni dalla gara" : undefined),
      exercises: [],
    },
    { name: `H3 — S${n} · ${SPECIFIC[index].title}`, workoutType: "FULL_BODY", exercises: SPECIFIC[index].exercises },
  ];
};

export const HYROX_WEEKS = 12;
export const HYROX_SESSIONS_PER_WEEK = 3;
/** Giorni liberi dalla palestra: H1 martedì, H2 giovedì, H3 domenica (ISO) */
export const HYROX_WEEKDAYS = [2, 4, 7];

export const hyrox12w: PlanDefinition = {
  name: "Preparazione Hyrox — 12 settimane",
  description:
    "3 sedute a settimana nei giorni liberi dalla palestra: H1 qualità (martedì), H2 corsa facile (giovedì), H3 specifica (domenica). Base 1-4, costruzione 5-8, picco 9-11, scarico e gara 12. Settimane 4 e 8 di scarico. Passi dal test sui 5 km della settimana 1.",
  frequency: HYROX_SESSIONS_PER_WEEK,
  durationWeeks: HYROX_WEEKS,
  splitType: "CUSTOM",
  days: Array.from({ length: HYROX_WEEKS }, (_, i) => week(i)).flat(),
};
