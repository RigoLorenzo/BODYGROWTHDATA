import { describe, expect, it } from "@jest/globals";
import { hyrox12w, HYROX_SESSIONS_PER_WEEK, HYROX_WEEKS } from "../plans/hyrox-12w";
import { exerciseLibrary } from "../exercise-library";
import { programInputSchema } from "../program-schema";
import { splitDayName } from "../plan-format";
import { isPureRunDay, parseRunWorkout } from "../run-workout";

const library = new Map(exerciseLibrary.map((e) => [e.name, e]));

describe("Preparazione Hyrox 12 settimane", () => {
  it("ha 3 sedute per ciascuna delle 12 settimane", () => {
    expect(hyrox12w.days).toHaveLength(HYROX_WEEKS * HYROX_SESSIONS_PER_WEEK);
  });

  it("usa solo esercizi della libreria", () => {
    const missing = hyrox12w.days.flatMap((d) => d.exercises.map((e) => e.name)).filter((n) => !library.has(n));
    expect(missing).toEqual([]);
  });

  it("dà una distanza agli esercizi misurati in metri", () => {
    for (const ex of hyrox12w.days.flatMap((d) => d.exercises)) {
      const tracking = library.get(ex.name)!.trackingType;
      if (tracking === "DISTANCE_TIME" || tracking === "WEIGHT_DISTANCE") expect(ex.targetDistance).toBeGreaterThan(0);
    }
  });

  it("supera la validazione dei piani (come in modifica dall'app)", () => {
    const input = {
      ...hyrox12w,
      days: hyrox12w.days.map((d) => ({ ...d, exercises: d.exercises.map(({ name, ...rest }) => ({ exerciseId: name, ...rest })) })),
    };
    const parsed = programInputSchema.safeParse(input);
    expect(parsed.success).toBe(true);
  });

  it("ha corse valide e i codici H1-H3 in ordine", () => {
    hyrox12w.days.forEach((day, i) => {
      expect(splitDayName(day.name, i).code).toBe(`H${(i % 3) + 1}`);
      if (day.run) expect(parseRunWorkout(day.run)).not.toBeNull();
    });
  });

  it("H2 è sempre solo corsa, così la corsa dall'orologio la segna da sola", () => {
    const h2 = hyrox12w.days.filter((_, i) => i % 3 === 1);
    expect(h2.every((d) => isPureRunDay({ exercises: d.exercises, run: d.run }))).toBe(true);
  });
});
