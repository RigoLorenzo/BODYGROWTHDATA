import { describe, expect, it } from "@jest/globals";
import { extractionJsonSchema, parseExtraction } from "../schema";

/** Unioni nello schema (anyOf/oneOf, type come array, null): gli structured output ne ammettono al massimo 16 */
function countUnions(node: unknown): number {
  if (Array.isArray(node)) return node.reduce((n: number, item) => n + countUnions(item), 0);
  if (!node || typeof node !== "object") return 0;
  const obj = node as Record<string, unknown>;
  const own = "anyOf" in obj || "oneOf" in obj || Array.isArray(obj.type) || obj.type === "null" ? 1 : 0;
  return own + Object.values(obj).reduce((n: number, v) => n + countUnions(v), 0);
}

const exercise = {
  originalName: "Panca",
  libraryNumber: -1,
  matchConfidence: "none",
  alternativeNumbers: [],
  sets: 4,
  repsMin: -1,
  repsMax: -1,
  rpe: -1,
  restSeconds: 0,
  targetDistanceMeters: -1,
  targetDurationSeconds: -1,
  targetCalories: -1,
  notes: " ",
  primaryMuscle: "NONE",
  trackingType: "WEIGHT_REPS",
};

describe("schema del modello", () => {
  it("non ha unioni né null", () => {
    expect(countUnions(extractionJsonSchema())).toBe(0);
  });

  it("i valori mancanti tornano null, lo zero resta", () => {
    const parsed = parseExtraction({
      isTrainingPlan: true,
      notPlanReason: "",
      planName: "Scheda",
      transcript: "",
      generalNotes: "",
      durationWeeks: -1,
      sessionsPerWeek: 3,
      splitClear: true,
      days: [{ name: "Giorno A", workoutType: "PUSH", exercises: [exercise] }],
      unassignedExercises: [],
    });
    if (!("data" in parsed)) throw new Error("schema non valido");
    expect(parsed.data).toMatchObject({ planName: "Scheda", generalNotes: null, durationWeeks: null, sessionsPerWeek: 3 });
    expect(parsed.data.days[0].exercises[0]).toMatchObject({
      libraryNumber: null,
      sets: 4,
      repsMin: null,
      restSeconds: 0,
      notes: null,
      primaryMuscle: null,
    });
  });

  it("risposta fuori schema: issues", () => {
    expect("issues" in parseExtraction({ isTrainingPlan: "sì" })).toBe(true);
  });
});
