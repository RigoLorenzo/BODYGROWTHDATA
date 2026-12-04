import { z } from "zod";

/**
 * Gara dichiarata dall'utente e fase di preparazione in cui si trova.
 * Modulo puro: la periodizzazione si attiva solo se c'è una gara.
 */

export const raceSchema = z.object({
  name: z.string().trim().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  distanceKm: z.number().positive().max(250),
  targetTimeMin: z.number().positive().max(2000).nullish(),
});

export type Race = z.infer<typeof raceSchema>;

export function parseRace(value: unknown): Race | null {
  const parsed = raceSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export type RacePhase = "base" | "build" | "peak" | "taper" | "race_week" | "past";

export const PHASE_LABELS: Record<RacePhase, string> = {
  base: "base aerobica",
  build: "costruzione",
  peak: "picco",
  taper: "scarico pre-gara",
  race_week: "settimana della gara",
  past: "gara passata",
};

const PHASE_FOCUS: Record<RacePhase, string> = {
  base: "volume facile in crescita (+10% a settimana), lungo progressivo, niente lavori intensi frequenti",
  build: "una seduta di qualità a settimana (ritmo o ripetute) più il lungo, scarico ogni 3-4 settimane",
  peak: "due sedute di qualità al passo gara, lungo più lungo del piano, poi niente aumenti",
  taper: "volume -30/50%, mantieni qualche tratto al passo gara, niente novità",
  race_week: "uscite brevi e facili, qualche allungo, riposo i 1-2 giorni prima",
  past: "recupero: una o due settimane facili, poi chiedi se c'è un nuovo obiettivo",
};

/** Settimane di scarico in base alla distanza */
export const taperWeeks = (distanceKm: number) => (distanceKm >= 30 ? 3 : distanceKm >= 15 ? 2 : 1);

const DAY_MS = 86_400_000;

/** Fase della preparazione oggi (date yyyy-MM-dd, nel fuso dell'utente) */
export function racePlan(race: Race, today: string) {
  const days = Math.round((Date.parse(`${race.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
  const weeksLeft = Math.ceil(days / 7);
  const taper = taperWeeks(race.distanceKm);
  const phase: RacePhase =
    days < 0 ? "past" : days < 7 ? "race_week" : weeksLeft <= taper ? "taper" : weeksLeft <= taper + 3 ? "peak" : weeksLeft <= taper + 9 ? "build" : "base";
  return { daysLeft: days, weeksLeft: Math.max(0, weeksLeft), phase, phaseLabel: PHASE_LABELS[phase], focus: PHASE_FOCUS[phase] };
}

/** "Mezza di Milano (21,1 km) il 2027-03-15: tra 8 settimane, fase costruzione" */
export function raceLine(race: Race, today: string): string {
  const plan = racePlan(race, today);
  const km = String(race.distanceKm).replace(".", ",");
  const when = plan.phase === "past" ? "già corsa" : plan.daysLeft < 7 ? `tra ${plan.daysLeft} giorni` : `tra ${plan.weeksLeft} settimane`;
  return `${race.name} (${km} km) il ${race.date}: ${when}, fase ${plan.phaseLabel}.`;
}
