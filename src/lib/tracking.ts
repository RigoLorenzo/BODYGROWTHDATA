/**
 * Cosa si misura in una serie. Non tutti gli esercizi sono peso × ripetizioni:
 * SkiErg e vogatore sono metri + tempo, la slitta kg + metri, il plank solo
 * tempo. Modulo puro: lo usano allenamento, piano, record e statistiche.
 */

/** 82,5 · 2.000: decimali e migliaia all'italiana (copia locale per evitare dipendenze circolari) */
function formatNumberIt(value: number, decimals = 0): string {
  let fixed = value.toFixed(decimals);
  if (fixed.includes(".")) fixed = fixed.replace(/0+$/, "").replace(/\.$/, "");
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec ? `${grouped},${dec}` : grouped;
}

export const TRACKING_TYPES = ["WEIGHT_REPS", "REPS", "DISTANCE_TIME", "CALORIES_TIME", "WEIGHT_DISTANCE", "TIME"] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export type MetricKey = "weight" | "reps" | "distance" | "duration" | "calories";

/** I valori di una serie: ognuno può mancare */
export interface SetMetrics {
  weight?: number | null;
  reps?: number | null;
  distance?: number | null;
  duration?: number | null;
  calories?: number | null;
}

interface TrackingInfo {
  label: string;
  /** campi della riga, nell'ordine in cui si mostrano */
  fields: [MetricKey] | [MetricKey, MetricKey];
  /** campo senza il quale la serie non conta */
  required: MetricKey[];
  example: string;
}

export const TRACKING: Record<TrackingType, TrackingInfo> = {
  // Il peso può mancare: corpo libero o zavorra facoltativa
  WEIGHT_REPS: { label: "Peso × ripetizioni", fields: ["weight", "reps"], required: ["reps"], example: "80 kg × 8" },
  REPS: { label: "Solo ripetizioni", fields: ["reps"], required: ["reps"], example: "12 ripetizioni" },
  DISTANCE_TIME: { label: "Metri + tempo", fields: ["distance", "duration"], required: ["distance"], example: "500 m in 1:45" },
  CALORIES_TIME: { label: "kcal + tempo", fields: ["calories", "duration"], required: ["calories"], example: "20 kcal in 1:00" },
  WEIGHT_DISTANCE: { label: "Kg + metri", fields: ["weight", "distance"], required: ["distance"], example: "100 kg per 50 m" },
  TIME: { label: "Solo tempo", fields: ["duration"], required: ["duration"], example: "1:30" },
};

export const FIELD_LABEL: Record<MetricKey, string> = {
  weight: "Peso (kg)",
  reps: "Reps",
  distance: "Metri",
  duration: "Tempo",
  calories: "kcal",
};

export const isTrackingType = (value: unknown): value is TrackingType =>
  typeof value === "string" && (TRACKING_TYPES as readonly string[]).includes(value);

export const trackingOf = (value: unknown): TrackingType => (isTrackingType(value) ? value : "WEIGHT_REPS");

/** Esercizi di carico: contano per serie per muscolo, tonnellaggio e massimali */
export const isStrengthTracking = (type: TrackingType) => type === "WEIGHT_REPS" || type === "REPS";

const positive = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** La serie ha i valori che contano per il suo tipo */
export const isSetLogged = (type: TrackingType, s: SetMetrics) => TRACKING[type].required.every((k) => positive(s[k]));

/** Primo campo senza il quale la serie non conta; null se la serie è registrabile */
export const missingRequired = (type: TrackingType, s: SetMetrics): MetricKey | null =>
  TRACKING[type].required.find((k) => !positive(s[k])) ?? null;

/** Il campo detto per intero, nei messaggi ("Inserisci le ripetizioni") */
export const FIELD_NAME: Record<MetricKey, string> = {
  weight: "il peso",
  reps: "le ripetizioni",
  distance: "i metri",
  duration: "il tempo",
  calories: "le calorie",
};

/** La serie ha almeno un valore inserito per il suo tipo */
export const hasAnyValue = (type: TrackingType, s: SetMetrics) => TRACKING[type].fields.some((k) => s[k] != null);

// ─── Tempo ───────────────────────────────────────────────────────────────────

/**
 * Tempo scritto in fretta: "145" → 1:45, "1:45", "12:30", "1:02:03", "45" → 45 s.
 * Con le sole cifre le ultime due sono i secondi. null se non è un tempo.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim().replace(/[.,]/g, ":");
  if (!t) return null;
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    if (t.length <= 2) return n || null;
    const sec = n % 100;
    const rest = Math.floor(n / 100);
    const total = t.length <= 4 ? rest * 60 + sec : Math.floor(rest / 100) * 3600 + (rest % 100) * 60 + sec;
    return total || null;
  }
  const parts = t.split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d{1,3}$/.test(p))) return null;
  const total = parts.map(Number).reduce((acc, n) => acc * 60 + n, 0);
  return total || null;
}

/** 45 → "0:45", 105 → "1:45", 3723 → "1:02:03" */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Differenza di tempo breve: 4 → "4 s", 75 → "1:15" */
export const formatSeconds = (seconds: number) => (Math.abs(seconds) < 60 ? `${Math.round(Math.abs(seconds))} s` : formatDuration(Math.abs(seconds)));

/** 500 → "500 m", 2000 → "2.000 m", 12,5 → "12,5 m" */
export const formatDistance = (meters: number) => `${formatNumberIt(meters, 1)} m`;

// ─── Passo ───────────────────────────────────────────────────────────────────

/** Remoergometri (vogatore, SkiErg): passo ogni 500 m; il resto ogni km */
export const paceBase = (exerciseName: string) => (/ski\s?erg|rowing|row(er)?\b|vogatore|remoergometro/i.test(exerciseName) ? 500 : 1000);

/** Secondi ogni `base` metri; null se mancano i dati */
export function pace(distance: number | null | undefined, duration: number | null | undefined, base = 500): number | null {
  if (!positive(distance) || !positive(duration)) return null;
  return (duration / distance) * base;
}

export const formatPace = (seconds: number, base = 500) => `${formatDuration(seconds)}/${base === 1000 ? "km" : `${base} m`}`;

// ─── Una serie in breve ──────────────────────────────────────────────────────

const kg = (n: number) => `${formatNumberIt(n, 2)} kg`;

/** "80 kg × 8", "× 12", "500 m · 1:45", "20 kcal · 1:00", "100 kg · 50 m", "1:30" */
export function formatSet(type: TrackingType, s: SetMetrics): string {
  const parts: string[] = [];
  switch (type) {
    case "WEIGHT_REPS":
      if (s.weight != null) parts.push(kg(s.weight));
      if (s.reps != null) parts.push(`× ${s.reps}`);
      return parts.join(" ");
    case "REPS":
      return s.reps != null ? `× ${s.reps}` : "";
    case "DISTANCE_TIME":
      if (s.distance != null) parts.push(formatDistance(s.distance));
      if (s.duration != null) parts.push(formatDuration(s.duration));
      return parts.join(" · ");
    case "CALORIES_TIME":
      if (s.calories != null) parts.push(`${s.calories} kcal`);
      if (s.duration != null) parts.push(formatDuration(s.duration));
      return parts.join(" · ");
    case "WEIGHT_DISTANCE":
      if (s.weight != null && s.weight > 0) parts.push(kg(s.weight));
      if (s.distance != null) parts.push(formatDistance(s.distance));
      return parts.join(" · ");
    case "TIME":
      return s.duration != null ? formatDuration(s.duration) : "";
  }
}

/** Forma compatta per le liste: "80×8", "500 m 1:45", "50 m 100 kg" */
export function formatSetCompact(type: TrackingType, s: SetMetrics): string {
  if (type === "WEIGHT_REPS") return s.weight != null && s.reps != null ? `${formatNumberIt(s.weight, 2)}×${s.reps}` : "";
  if (type === "REPS") return s.reps != null ? `${s.reps}` : "";
  return formatSet(type, s).replace(" · ", " ");
}

// ─── Obiettivo del piano ─────────────────────────────────────────────────────

export interface PlanTarget {
  sets: number;
  repsMin?: number | null;
  repsMax?: number | null;
  targetDistance?: number | null;
  targetDuration?: number | null;
  targetCalories?: number | null;
}

/** "3×8-12", "4 × 500 m", "3 × 1:00", "4 × 20 kcal", "4 × 50 m" */
export function formatPlanTarget(type: TrackingType, t: PlanTarget): string {
  const value =
    type === "DISTANCE_TIME" || type === "WEIGHT_DISTANCE"
      ? t.targetDistance
        ? formatDistance(t.targetDistance)
        : null
      : type === "CALORIES_TIME"
        ? t.targetCalories
          ? `${t.targetCalories} kcal`
          : null
        : type === "TIME"
          ? t.targetDuration
            ? formatDuration(t.targetDuration)
            : null
          : null;
  if (value) return `${t.sets} × ${value}`;
  // Le ripetizioni (8-12 di default) non dicono niente per SkiErg o plank
  if (t.repsMin == null || !isStrengthTracking(type)) return `${t.sets} serie`;
  const reps = t.repsMax != null && t.repsMax !== t.repsMin ? `${t.repsMin}-${t.repsMax}` : `${t.repsMin}`;
  return `${t.sets}×${reps}`;
}

/** Valori proposti per una serie nuova a partire dall'obiettivo del piano */
export function targetMetrics(type: TrackingType, t: Omit<PlanTarget, "sets">): SetMetrics | null {
  if ((type === "DISTANCE_TIME" || type === "WEIGHT_DISTANCE") && t.targetDistance) return { distance: t.targetDistance };
  if (type === "CALORIES_TIME" && t.targetCalories) return { calories: t.targetCalories };
  if (type === "TIME" && t.targetDuration) return { duration: t.targetDuration };
  return null;
}
