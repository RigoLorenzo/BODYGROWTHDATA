import { describe, expect, it } from "@jest/globals";
import type { RunWorkout } from "@/lib/run-workout";
import { encodeWorkoutFit, fitCrc, workoutSteps } from "../fit-workout";

const intervals: RunWorkout = {
  kind: "INTERVALS",
  segments: [
    { type: "WARMUP", repeat: 1, durationS: 900 },
    { type: "WORK", repeat: 6, distanceM: 800, pace: { min: 265, max: 275 } },
    { type: "RECOVERY", repeat: 6, durationS: 120 },
    { type: "COOLDOWN", repeat: 1, durationS: 600 },
  ],
};

/** Decodifica minima dei messaggi (solo definizioni e dati a lunghezza fissa) */
function decode(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = bytes[0];
  const dataSize = view.getUint32(4, true);
  const defs = new Map<number, { global: number; fields: [number, number][] }>();
  const messages: { global: number; values: Record<number, number | string> }[] = [];
  let pos = headerSize;
  while (pos < headerSize + dataSize) {
    const head = bytes[pos++];
    const local = head & 0x0f;
    if (head & 0x40) {
      const global = view.getUint16(pos + 2, true);
      const count = bytes[pos + 4];
      pos += 5;
      const fields: [number, number][] = [];
      for (let i = 0; i < count; i++, pos += 3) fields.push([bytes[pos], bytes[pos + 1]]);
      defs.set(local, { global, fields });
      continue;
    }
    const def = defs.get(local)!;
    const values: Record<number, number | string> = {};
    for (const [num, size] of def.fields) {
      if (size === 1) values[num] = bytes[pos];
      else if (size === 2) values[num] = view.getUint16(pos, true);
      else if (size === 4) values[num] = view.getUint32(pos, true);
      else values[num] = new TextDecoder().decode(bytes.subarray(pos, pos + size)).replace(/\0+$/, "");
      pos += size;
    }
    messages.push({ global: def.global, values });
  }
  return { messages, end: pos, dataSize, headerSize };
}

describe("workoutSteps", () => {
  it("ripetute con recupero diventano un blocco da ripetere", () => {
    const steps = workoutSteps(intervals);
    expect(steps).toHaveLength(5);
    expect(steps[1]).toMatchObject({ durationType: 1, durationValue: 80_000, targetType: 0, speedLow: 3636, speedHigh: 3774 });
    expect(steps[2]).toMatchObject({ durationType: 0, durationValue: 120_000, intensity: 4 });
    expect(steps[3]).toMatchObject({ durationType: 6, durationValue: 1, targetValue: 6 });
    expect(steps[4]).toMatchObject({ intensity: 3 });
  });

  it("corsa semplice: un passo a distanza o a tempo", () => {
    expect(workoutSteps({ kind: "EASY", distanceKm: 8, segments: [] })).toEqual([
      expect.objectContaining({ durationType: 1, durationValue: 800_000, targetType: 2 }),
    ]);
    expect(workoutSteps({ kind: "EASY", durationMin: 40, segments: [] })[0]).toMatchObject({ durationType: 0, durationValue: 2_400_000 });
  });
});

describe("encodeWorkoutFit", () => {
  const file = encodeWorkoutFit(intervals, "Ripetute 6x800", new Date("2026-12-05T10:00:00Z"));

  it("intestazione e CRC validi", () => {
    expect(new TextDecoder().decode(file.subarray(8, 12))).toBe(".FIT");
    expect(fitCrc(file.subarray(0, 12))).toBe(file[12] | (file[13] << 8));
    // Il CRC calcolato su tutto il file, CRC finale compreso, vale 0
    expect(fitCrc(file)).toBe(0);
  });

  it("contiene file_id, workout e i passi", () => {
    const { messages, end, dataSize, headerSize } = decode(file);
    expect(end).toBe(headerSize + dataSize);
    expect(messages[0]).toMatchObject({ global: 0, values: { 0: 5 } });
    expect(messages[1]).toMatchObject({ global: 26, values: { 4: 1, 6: 5, 8: "Ripetute 6x800" } });
    const steps = messages.filter((m) => m.global === 27);
    expect(steps).toHaveLength(5);
    expect(steps[3].values).toMatchObject({ 254: 3, 1: 6, 2: 1, 4: 6 });
  });
});
