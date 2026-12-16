/**
 * Sport dell'utente: ogni allenamento appartiene a uno sport, e il
 * Riepilogo mostra per ognuno le statistiche che contano (km e passo per
 * la corsa, peso sollevato per la palestra, corsa e stazioni per Hyrox…).
 * Modulo puro: niente database.
 */

export const SPORTS = ["gym", "run", "hyrox", "ride", "swim", "walk", "other"] as const;
export type Sport = (typeof SPORTS)[number];

export const isSport = (value: unknown): value is Sport =>
  typeof value === "string" && (SPORTS as readonly string[]).includes(value);

export interface SportInfo {
  label: string;
  /** una riga sotto il nome, nella scelta */
  hint: string;
}

export const SPORT_INFO: Record<Sport, SportInfo> = {
  gym: { label: "Palestra", hint: "Pesi, macchine, corpo libero" },
  run: { label: "Corsa", hint: "Strada, pista, tapis roulant" },
  hyrox: { label: "Hyrox", hint: "Corsa e stazioni: SkiErg, slitta, wall ball…" },
  ride: { label: "Bici", hint: "Strada, MTB, cyclette" },
  swim: { label: "Nuoto", hint: "Piscina e acque libere" },
  walk: { label: "Camminata", hint: "Camminate ed escursioni" },
  other: { label: "Altro", hint: "Yoga, ellittica, vogatore, altri sport" },
};

/** Gli sport che l'utente sceglie (Altro sta sempre in fondo) */
export const PICKABLE_SPORTS: Sport[] = ["gym", "run", "hyrox", "ride", "swim", "walk", "other"];

const RIDE = /ride|bike|cycl/i;
const SWIM = /swim/i;
const WALK = /walk|hike/i;
const RUN = /run/i;

/**
 * Sport di un'attività importata dall'orologio o da Strava (`sportType`):
 * "Ride", "Swim", "Walk", "Hike", "Workout"…
 */
export function sportFromType(sportType: string | null | undefined): Sport {
  const type = sportType ?? "";
  if (RIDE.test(type)) return "ride";
  if (SWIM.test(type)) return "swim";
  if (WALK.test(type)) return "walk";
  if (RUN.test(type)) return "run";
  if (/strength|weight/i.test(type)) return "gym";
  return "other";
}

export interface SportSource {
  kind: "gym" | "run" | "cardio";
  sportType?: string | null;
  /** seduta di un piano Hyrox */
  hyrox?: boolean;
}

/** Lo sport di un allenamento */
export function sportOf(item: SportSource): Sport {
  if (item.kind === "run") return "run";
  if (item.hyrox) return "hyrox";
  if (item.kind === "cardio") return sportFromType(item.sportType);
  return "gym";
}

/** Piano Hyrox: dal nome o dalle etichette del piano */
export const isHyroxProgram = (program: { name: string; tags?: string[] | null }) =>
  /hyrox/i.test(program.name) || (program.tags ?? []).some((t) => /hyrox/i.test(t));

/* ─── Statistiche per sport ─── */

export interface SportItem {
  sport: Sport;
  /** secondi */
  duration: number;
  volume: number;
  sets: number;
  /** metri dell'attività (corsa, bici, nuoto…) */
  distance: number;
  /** metri corsi dentro la seduta (Hyrox) */
  runDistance?: number;
  /** metri alle stazioni a distanza (SkiErg, vogatore, slitta…) */
  stationDistance?: number;
}

export interface SportTotals {
  sessions: number;
  duration: number;
  volume: number;
  sets: number;
  /** metri: distanza dell'attività, o corsa dentro le sedute Hyrox */
  distance: number;
  stationDistance: number;
  /** l'uscita più lunga, metri */
  longest: number;
}

const sum = (items: SportItem[], value: (i: SportItem) => number) => items.reduce((s, i) => s + value(i), 0);

/** Metri che contano per lo sport: la corsa dentro l'Hyrox, la distanza per gli altri */
const sportDistance = (item: SportItem) => (item.sport === "hyrox" ? item.runDistance ?? 0 : item.distance);

export function sportTotals(items: SportItem[]): SportTotals {
  return {
    sessions: items.length,
    duration: sum(items, (i) => i.duration),
    volume: Math.round(sum(items, (i) => i.volume)),
    sets: sum(items, (i) => i.sets),
    distance: sum(items, sportDistance),
    stationDistance: sum(items, (i) => i.stationDistance ?? 0),
    longest: items.reduce((best, i) => Math.max(best, sportDistance(i)), 0),
  };
}

/**
 * Sport da mostrare: quelli scelti, nell'ordine fisso; senza scelta, quelli
 * fatti davvero (dal più frequente).
 */
export function visibleSports(chosen: readonly string[] | null | undefined, items: Pick<SportItem, "sport">[]): Sport[] {
  const picked = (chosen ?? []).filter(isSport);
  if (picked.length) return SPORTS.filter((s) => picked.includes(s));
  const counts = new Map<Sport, number>();
  for (const { sport } of items) counts.set(sport, (counts.get(sport) ?? 0) + 1);
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || SPORTS.indexOf(a[0]) - SPORTS.indexOf(b[0]))
    .map(([sport]) => sport);
}

/** Sport proposti all'ingresso, a partire dallo stile scelto */
export function suggestedSports(style: string | null | undefined): Sport[] {
  switch (style) {
    case "RUNNING":
      return ["run"];
    case "HYBRID":
      return ["gym", "run"];
    case "BODYBUILDING":
    case "POWERLIFTING":
      return ["gym"];
    default:
      return [];
  }
}
