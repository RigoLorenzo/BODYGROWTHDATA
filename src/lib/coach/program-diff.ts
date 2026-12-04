import type { ProgramDayInput, ProgramInput } from "@/lib/program-schema";
import { parseRunWorkout, summarizeRunWorkout } from "@/lib/run-workout";
import type { ProposalChange, ProposalChangeItem } from "./types";

/**
 * Differenze tra il piano attivo e la versione proposta dal Coach, in frasi
 * brevi da mostrare prima di "Applica". Funzione pura, testata.
 */

type Exercise = ProgramDayInput["exercises"][number];

const reps = (ex: Exercise) => (ex.repsMin === ex.repsMax ? `${ex.repsMin}` : `${ex.repsMin}-${ex.repsMax}`);
const rest = (s: number) => (s % 60 === 0 ? `${s / 60}'` : s > 60 ? `${Math.floor(s / 60)}'${String(s % 60).padStart(2, "0")}"` : `${s}"`);

function prescription(ex: Exercise): string {
  const parts = [`${ex.sets}×${reps(ex)}`];
  if (ex.rpe) parts.push(`RPE ${ex.rpe}`);
  if (ex.notes) parts.push(ex.notes);
  return parts.join(" · ");
}

function exerciseChanges(before: Exercise, after: Exercise): string[] {
  const changes: string[] = [];
  if (before.sets !== after.sets || before.repsMin !== after.repsMin || before.repsMax !== after.repsMax) {
    changes.push(`${before.sets}×${reps(before)} → ${after.sets}×${reps(after)}`);
  }
  if ((before.rpe ?? null) !== (after.rpe ?? null)) changes.push(`RPE ${before.rpe ?? "–"} → ${after.rpe ?? "–"}`);
  if (before.restSeconds !== after.restSeconds) changes.push(`recupero ${rest(before.restSeconds)} → ${rest(after.restSeconds)}`);
  if ((before.notes ?? "") !== (after.notes ?? "")) changes.push(after.notes ? `nota: ${after.notes}` : "nota tolta");
  return changes;
}

const runText = (value: unknown) => {
  const run = parseRunWorkout(value);
  return run ? summarizeRunWorkout(run) : null;
};

function dayItems(before: ProgramDayInput, after: ProgramDayInput, name: (id: string) => string): ProposalChangeItem[] {
  const items: ProposalChangeItem[] = [];
  if (before.name !== after.name) items.push({ kind: "changed", text: `Nome: ${before.name} → ${after.name}` });

  const remaining = [...before.exercises];
  for (const ex of after.exercises) {
    const index = remaining.findIndex((b) => b.exerciseId === ex.exerciseId);
    if (index === -1) {
      items.push({ kind: "added", text: `${name(ex.exerciseId)} ${prescription(ex)}` });
      continue;
    }
    const [previous] = remaining.splice(index, 1);
    const changes = exerciseChanges(previous, ex);
    if (changes.length > 0) items.push({ kind: "changed", text: `${name(ex.exerciseId)}: ${changes.join(", ")}` });
  }
  for (const ex of remaining) items.push({ kind: "removed", text: name(ex.exerciseId) });

  const shared = (d: ProgramDayInput) =>
    d.exercises
      .map((e) => e.exerciseId)
      .filter((id) => before.exercises.some((b) => b.exerciseId === id) && after.exercises.some((a) => a.exerciseId === id));
  if (items.length === 0 && shared(before).join() !== shared(after).join()) items.push({ kind: "changed", text: "Ordine degli esercizi" });

  const runBefore = runText(before.run);
  const runAfter = runText(after.run);
  if (runBefore !== runAfter) {
    if (!runBefore) items.push({ kind: "added", text: `Corsa: ${runAfter}` });
    else if (!runAfter) items.push({ kind: "removed", text: `Corsa: ${runBefore}` });
    else items.push({ kind: "changed", text: `Corsa: ${runBefore} → ${runAfter}` });
  }
  return items;
}

export function diffProgram(before: ProgramInput, after: ProgramInput, names: Map<string, string>): ProposalChange[] {
  const name = (id: string) => names.get(id) ?? "Esercizio";
  const changes: ProposalChange[] = [];

  const planItems: ProposalChangeItem[] = [];
  if (before.name !== after.name) planItems.push({ kind: "changed", text: `Nome: ${before.name} → ${after.name}` });
  if (before.durationWeeks !== after.durationWeeks) {
    planItems.push({ kind: "changed", text: `Durata: ${before.durationWeeks} → ${after.durationWeeks} settimane` });
  }
  if (planItems.length > 0) changes.push({ day: "Piano", status: "changed", items: planItems });

  const afterById = new Map(after.days.filter((d) => d.id).map((d) => [d.id!, d]));
  for (const day of before.days) {
    const next = day.id ? afterById.get(day.id) : undefined;
    if (!next) {
      changes.push({ day: day.name, status: "removed", items: [] });
      continue;
    }
    const items = dayItems(day, next, name);
    if (items.length > 0) changes.push({ day: next.name, status: "changed", items });
  }

  for (const day of after.days.filter((d) => !d.id)) {
    const items: ProposalChangeItem[] = day.exercises.map((ex) => ({ kind: "added", text: `${name(ex.exerciseId)} ${prescription(ex)}` }));
    const run = runText(day.run);
    if (run) items.push({ kind: "added", text: `Corsa: ${run}` });
    changes.push({ day: day.name, status: "added", items });
  }
  return changes;
}
