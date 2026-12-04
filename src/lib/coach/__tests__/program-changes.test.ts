import { describe, expect, it } from "@jest/globals";
import { programInputSchema, type ProgramInput } from "@/lib/program-schema";
import { buildChangedProgram } from "../program-changes";
import { diffProgram } from "../program-diff";
import { checkProposal, estimateDayMinutes, type ExerciseMeta } from "../proposal-checks";
import type { ProposeProgramChangesInput } from "../tools/schemas";

const base: ProgramInput = programInputSchema.parse({
  name: "Upper Lower",
  frequency: 3,
  durationWeeks: 8,
  splitType: "UPPER_LOWER",
  days: [
    {
      id: "d1",
      name: "Upper",
      workoutType: "UPPER",
      exercises: [
        { exerciseId: "bench", sets: 3, repsMin: 8, repsMax: 10, restSeconds: 120 },
        { exerciseId: "row", sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90, targetDuration: 30 },
      ],
    },
    { id: "d2", name: "Lower", workoutType: "LOWER", exercises: [{ exerciseId: "squat", sets: 4, repsMin: 5, repsMax: 5, restSeconds: 180 }] },
    { id: "d3", name: "Corsa", workoutType: "CARDIO", exercises: [], run: { kind: "EASY", distanceKm: 6, pace: { min: 360, max: 380 } } },
  ],
});

const names = new Map([
  ["bench", "Panca piana"],
  ["row", "Rematore"],
  ["squat", "Squat"],
  ["pullup", "Trazioni"],
]);

const changes = (input: Partial<ProposeProgramChangesInput>): ProposeProgramChangesInput => ({
  rationale: "progressione",
  days: [],
  removeDayIds: [],
  ...input,
});

const upper = {
  dayId: "d1",
  name: "Upper",
  workoutType: "UPPER" as const,
  exercises: [
    { exerciseId: "bench", sets: 4, repsMin: 6, repsMax: 6, restSeconds: 150, notes: "85 kg" },
    { exerciseId: "row", sets: 3, repsMin: 8, repsMax: 12, restSeconds: 90 },
  ],
};

describe("buildChangedProgram", () => {
  it("sostituisce solo i giorni elencati e mantiene id e obiettivi", () => {
    const result = buildChangedProgram(base, changes({ days: [upper] }));
    if ("error" in result) throw new Error(result.error);
    expect(result.program.days.map((d) => d.id)).toEqual(["d1", "d2", "d3"]);
    expect(result.program.days[0].exercises[0]).toMatchObject({ sets: 4, repsMin: 6, notes: "85 kg" });
    expect(result.program.days[0].exercises[1].targetDuration).toBe(30);
    expect(result.program.days[2].run).toEqual(base.days[2].run);
  });

  it("aggiunge in fondo e toglie i giorni, aggiornando la frequenza", () => {
    const result = buildChangedProgram(
      base,
      changes({
        removeDayIds: ["d2"],
        days: [{ name: "Ripetute", workoutType: "CARDIO", exercises: [], run: { kind: "INTERVALS", segments: [{ type: "WORK", repeat: 6, distanceM: 800 }] } }],
      })
    );
    if ("error" in result) throw new Error(result.error);
    expect(result.program.days.map((d) => d.name)).toEqual(["Upper", "Corsa", "Ripetute"]);
    expect(result.program.frequency).toBe(3);
  });

  it("rifiuta giorni sconosciuti, ripetuti o tolti e modificati insieme", () => {
    expect(buildChangedProgram(base, changes({ days: [{ ...upper, dayId: "x" }] }))).toHaveProperty("error");
    expect(buildChangedProgram(base, changes({ days: [upper, upper] }))).toHaveProperty("error");
    expect(buildChangedProgram(base, changes({ days: [upper], removeDayIds: ["d1"] }))).toHaveProperty("error");
    expect(buildChangedProgram(base, changes({ removeDayIds: ["d1", "d2", "d3"] }))).toHaveProperty("error");
  });
});

describe("diffProgram", () => {
  it("descrive serie, ripetizioni, note e recuperi cambiati", () => {
    const result = buildChangedProgram(base, changes({ days: [upper] }));
    if ("error" in result) throw new Error(result.error);
    const diff = diffProgram(base, result.program, names);
    expect(diff).toHaveLength(1);
    expect(diff[0]).toMatchObject({ day: "Upper", status: "changed" });
    expect(diff[0].items[0].text).toBe("Panca piana: 3×8-10 → 4×6, recupero 2' → 2'30\", nota: 85 kg");
  });

  it("segnala esercizi aggiunti e tolti, corse cambiate e giorni nuovi o tolti", () => {
    const result = buildChangedProgram(
      base,
      changes({
        removeDayIds: ["d2"],
        days: [
          { ...upper, exercises: [upper.exercises[0], { exerciseId: "pullup", sets: 3, repsMin: 6, repsMax: 8, restSeconds: 120 }] },
          { dayId: "d3", name: "Corsa", workoutType: "CARDIO", exercises: [], run: { kind: "LONG", distanceKm: 10, segments: [] } },
        ],
      })
    );
    if ("error" in result) throw new Error(result.error);
    const diff = diffProgram(base, result.program, names);
    const upperItems = diff.find((d) => d.day === "Upper")!.items;
    expect(upperItems).toContainEqual({ kind: "added", text: "Trazioni 3×6-8" });
    expect(upperItems).toContainEqual({ kind: "removed", text: "Rematore" });
    expect(diff.find((d) => d.day === "Lower")).toMatchObject({ status: "removed" });
    expect(diff.find((d) => d.day === "Corsa")!.items[0].text).toBe("Corsa: Corsa facile · 6 km · 6'00\"-6'20\"/km → Lungo · 10 km");
  });

  it("nessuna differenza se il piano è uguale", () => {
    expect(diffProgram(base, base, names)).toEqual([]);
  });
});

describe("checkProposal con la corsa", () => {
  const meta = new Map<string, ExerciseMeta>([
    ["squat", { id: "squat", name: "Squat", primaryMuscle: "QUADS", muscleGroups: ["QUADS"], equipment: ["BARBELL"] }],
  ]);
  const brief = { primaryGoal: "10 km", daysPerWeek: 2, sessionMinutes: 60, equipment: ["FULL_GYM"], dislikedExerciseIds: [], injuries: [] };

  it("accetta giorni di sola corsa e rifiuta giorni vuoti", () => {
    const run = { kind: "EASY" as const, distanceKm: 8, segments: [] };
    const ok = checkProposal(
      { days: [{ name: "Corsa", workoutType: "CARDIO", exercises: [], run }, { name: "Gambe", workoutType: "LEGS", exercises: [{ exerciseId: "squat", sets: 3, repsMin: 5, repsMax: 5, restSeconds: 180 }] }] },
      brief,
      meta,
      "HYBRID"
    );
    expect(ok.errors).toEqual([]);
    const empty = checkProposal({ days: [{ name: "Vuoto", workoutType: "CARDIO", exercises: [] }] }, brief, meta, "HYBRID", "update");
    expect(empty.errors[0]).toContain("né esercizi né corsa");
  });

  it("controlla passo e segmenti della corsa", () => {
    const run = { kind: "INTERVALS" as const, pace: { min: 300, max: 280 }, segments: [{ type: "WORK" as const, repeat: 6 }] };
    const { errors } = checkProposal({ days: [{ name: "Ripetute", workoutType: "CARDIO", exercises: [], run }] }, brief, meta, "RUNNING", "update");
    expect(errors).toHaveLength(2);
  });

  it("stima la durata della corsa da distanza e passo", () => {
    expect(estimateDayMinutes([], { kind: "EASY", distanceKm: 10, pace: { min: 330, max: 330 }, segments: [] })).toBe(55);
    expect(estimateDayMinutes([], { kind: "LONG", durationMin: 90, segments: [] })).toBe(90);
  });
});
