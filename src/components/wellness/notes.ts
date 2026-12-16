import { STEPS_GOAL } from "@/lib/wellness/insights";
import type { MetricNote } from "./visuals";

/** Le frasi sotto i valori del giorno: confronto con il solito e obiettivo */

/** "+3 sul solito": rosso se sale (FC, stress), verde se scende */
export function versusUsual(value: number | null, usual: number | null, unit = "", threshold = 3): MetricNote | null {
  if (value == null || usual == null) return null;
  const diff = Math.round(value - usual);
  if (diff === 0) return { text: "come al solito" };
  const text = `${diff > 0 ? "+" : "−"}${Math.abs(diff)}${unit} sul solito`;
  if (Math.abs(diff) < threshold) return { text };
  return { text, tone: diff > 0 ? "bad" : "good" };
}

export const stepsNote = (steps: number | null): MetricNote | null => {
  if (steps == null) return null;
  if (steps >= STEPS_GOAL) return { text: "obiettivo raggiunto", tone: "good" };
  return { text: `${Math.round((steps / STEPS_GOAL) * 100)}% dell'obiettivo` };
};

