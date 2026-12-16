import { formatKm, formatPace } from "@/lib/run/format";
import { formatNumberIt } from "@/lib/workout-share";
import type { Sport, SportTotals } from "@/lib/sports";
import { formatVolume } from "@/lib/utils";
import { formatHours, splitUnit } from "./format";

/** Un numero della scheda di uno sport, con il suo confronto */
export interface SportMetric {
  label: string;
  value: (t: SportTotals) => number;
  display: (v: number) => { value: string; unit?: string };
  diff: (abs: number) => string;
  /** il passo: meno è meglio */
  lowerIsBetter?: boolean;
}

const count = (label: string): SportMetric => ({
  label,
  value: (t) => t.sessions,
  display: (v) => ({ value: String(v) }),
  diff: String,
});

const time: SportMetric = {
  label: "Tempo",
  value: (t) => t.duration,
  display: (v) => ({ value: formatHours(v) }),
  diff: formatHours,
};

const km = (label: string): SportMetric => ({
  label,
  value: (t) => t.distance,
  display: (v) => ({ value: formatKm(v), unit: "km" }),
  diff: (m) => `${formatKm(m)} km`,
});

const longest = (label: string): SportMetric => ({
  label,
  value: (t) => t.longest,
  display: (v) => ({ value: formatKm(v), unit: "km" }),
  diff: (m) => `${formatKm(m)} km`,
});

/** Secondi al km sul tempo totale; 0 senza distanza */
const perKm = (t: SportTotals) => (t.distance > 0 ? t.duration / (t.distance / 1000) : 0);

const pace: SportMetric = {
  label: "Passo medio",
  value: perKm,
  display: (v) => ({ value: formatPace(v), unit: "/km" }),
  diff: (s) => `${Math.round(s)}"`,
  lowerIsBetter: true,
};

const speed: SportMetric = {
  label: "Velocità media",
  value: (t) => (t.duration > 0 ? (t.distance / t.duration) * 3.6 : 0),
  display: (v) => ({ value: v.toFixed(1).replace(".", ","), unit: "km/h" }),
  diff: (v) => `${v.toFixed(1).replace(".", ",")} km/h`,
};

const meters = (label: string, value: (t: SportTotals) => number): SportMetric => ({
  label,
  value,
  display: (v) => ({ value: formatNumberIt(v), unit: "m" }),
  diff: (m) => `${formatNumberIt(m)} m`,
});

const lifted: SportMetric = {
  label: "Peso sollevato",
  value: (t) => t.volume,
  display: (v) => {
    const [value, unit] = splitUnit(formatVolume(v));
    return { value, unit };
  },
  diff: formatVolume,
};

const sets: SportMetric = {
  label: "Serie",
  value: (t) => t.sets,
  display: (v) => ({ value: String(v) }),
  diff: String,
};

/** Passo del nuoto: secondi ogni 100 m */
const swimPace: SportMetric = {
  label: "Passo /100 m",
  value: (t) => (t.distance > 0 ? t.duration / (t.distance / 100) : 0),
  display: (v) => ({ value: formatPace(v) }),
  diff: (s) => `${Math.round(s)}"`,
  lowerIsBetter: true,
};

/** I quattro numeri che contano per ogni sport */
export const SPORT_METRICS: Record<Sport, SportMetric[]> = {
  gym: [count("Sedute"), lifted, sets, time],
  run: [count("Uscite"), km("Km"), pace, longest("Più lunga")],
  hyrox: [count("Sedute"), km("Km corsi"), meters("Stazioni", (t) => t.stationDistance), time],
  ride: [count("Uscite"), km("Km"), speed, longest("Più lunga")],
  swim: [count("Uscite"), meters("Distanza", (t) => t.distance), swimPace, time],
  walk: [count("Uscite"), km("Km"), time, longest("Più lunga")],
  other: [count("Sedute"), time],
};
