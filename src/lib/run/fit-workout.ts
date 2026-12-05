import type { RunSegment, RunWorkout } from "@/lib/run-workout";

/**
 * Allenamento di corsa → file FIT "workout" (protocollo FIT di Garmin, letto
 * anche da altri orologi). Copiato nella cartella GARMIN/NewFiles l'orologio
 * lo trova in Allenamenti. Modulo puro: niente rete, niente database.
 */

const FIT_EPOCH_S = 631_065_600; // 1989-12-31T00:00:00Z
const PROFILE_VERSION = 2132;

const MSG = { fileId: 0, workout: 26, workoutStep: 27 } as const;
const BASE = { enum: 0x00, uint16: 0x84, uint32: 0x86, uint32z: 0x8c, string: 0x07 } as const;
const INVALID_U32 = 0xffffffff;

const DURATION = { time: 0, distance: 1, open: 5, repeatUntilStepsComplete: 6 } as const;
const TARGET = { speed: 0, open: 2 } as const;
const INTENSITY = { active: 0, rest: 1, warmup: 2, cooldown: 3, recovery: 4 } as const;
const SPORT_RUNNING = 1;

export interface FitStep {
  durationType: number;
  /** ms per il tempo, cm per la distanza, indice del primo passo per le ripetizioni */
  durationValue: number;
  targetType: number;
  /** numero di ripetizioni per i passi "ripeti" */
  targetValue: number;
  /** velocità in mm/s (passo più lento / più veloce) */
  speedLow: number;
  speedHigh: number;
  intensity: number;
}

const CRC_TABLE = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];

export function fitCrc(bytes: Uint8Array, crc = 0): number {
  for (const byte of bytes) {
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc;
}

/** Scrittore little-endian a crescita automatica */
class Writer {
  private bytes: number[] = [];
  u8(v: number) {
    this.bytes.push(v & 0xff);
  }
  u16(v: number) {
    this.u8(v);
    this.u8(v >>> 8);
  }
  u32(v: number) {
    this.u16(v & 0xffff);
    this.u16(v >>> 16);
  }
  str(v: string, size: number) {
    const encoded = new TextEncoder().encode(v).slice(0, size - 1);
    encoded.forEach((b) => this.u8(b));
    for (let i = encoded.length; i < size; i++) this.u8(0);
  }
  done = () => Uint8Array.from(this.bytes);
}

type FieldDef = [num: number, size: number, base: number];

function define(w: Writer, local: number, global: number, fields: FieldDef[]) {
  w.u8(0x40 | local);
  w.u8(0); // riservato
  w.u8(0); // little endian
  w.u16(global);
  w.u8(fields.length);
  for (const [num, size, base] of fields) {
    w.u8(num);
    w.u8(size);
    w.u8(base);
  }
}

const speed = (paceSecPerKm: number) => Math.round(1_000_000 / paceSecPerKm);

function stepFor(segment: Pick<RunSegment, "distanceM" | "durationS" | "pace">, intensity: number): FitStep {
  const byDistance = segment.distanceM != null;
  return {
    durationType: byDistance ? DURATION.distance : segment.durationS != null ? DURATION.time : DURATION.open,
    durationValue: byDistance ? Math.round(segment.distanceM! * 100) : segment.durationS != null ? segment.durationS * 1000 : INVALID_U32,
    targetType: segment.pace ? TARGET.speed : TARGET.open,
    targetValue: 0,
    // Il passo più lento è la velocità più bassa
    speedLow: segment.pace ? speed(segment.pace.max) : INVALID_U32,
    speedHigh: segment.pace ? speed(segment.pace.min) : INVALID_U32,
    intensity,
  };
}

const INTENSITY_OF: Record<RunSegment["type"], number> = {
  WARMUP: INTENSITY.warmup,
  WORK: INTENSITY.active,
  RECOVERY: INTENSITY.recovery,
  COOLDOWN: INTENSITY.cooldown,
};

function repeatStep(fromIndex: number, times: number): FitStep {
  return {
    durationType: DURATION.repeatUntilStepsComplete,
    durationValue: fromIndex,
    targetType: TARGET.open,
    targetValue: times,
    speedLow: INVALID_U32,
    speedHigh: INVALID_U32,
    intensity: INTENSITY.active,
  };
}

/**
 * Passi dell'orologio. Una ripetuta (WORK × N) seguita da un recupero con le
 * stesse N volte diventa un blocco "ripeti N volte: corsa + recupero".
 */
export function workoutSteps(workout: RunWorkout): FitStep[] {
  if (workout.segments.length === 0) {
    const seconds = workout.durationMin ? workout.durationMin * 60 : null;
    return [
      stepFor(
        { distanceM: workout.distanceKm ? workout.distanceKm * 1000 : null, durationS: workout.distanceKm ? null : seconds, pace: workout.pace },
        INTENSITY.active
      ),
    ];
  }
  const steps: FitStep[] = [];
  const segments = workout.segments;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const next = segments[i + 1];
    const start = steps.length;
    steps.push(stepFor(segment, INTENSITY_OF[segment.type]));
    if (segment.repeat > 1 && segment.type === "WORK" && next?.type === "RECOVERY" && next.repeat === segment.repeat) {
      steps.push(stepFor(next, INTENSITY.recovery));
      i++;
    }
    if (segment.repeat > 1) steps.push(repeatStep(start, segment.repeat));
  }
  return steps;
}

const NAME_SIZE = 32;

/** File FIT completo (intestazione, messaggi, CRC) */
export function encodeWorkoutFit(workout: RunWorkout, name: string, now = new Date()): Uint8Array {
  const steps = workoutSteps(workout);
  const w = new Writer();

  define(w, 0, MSG.fileId, [
    [0, 1, BASE.enum],
    [1, 2, BASE.uint16],
    [2, 2, BASE.uint16],
    [3, 4, BASE.uint32z],
    [4, 4, BASE.uint32],
  ]);
  const created = Math.max(0, Math.floor(now.getTime() / 1000) - FIT_EPOCH_S);
  w.u8(0);
  w.u8(5); // file: workout
  w.u16(255); // produttore: sviluppo
  w.u16(0);
  w.u32((created % 0xfffffffe) + 1);
  w.u32(created);

  define(w, 1, MSG.workout, [
    [4, 1, BASE.enum],
    [6, 2, BASE.uint16],
    [8, NAME_SIZE, BASE.string],
  ]);
  w.u8(1);
  w.u8(SPORT_RUNNING);
  w.u16(steps.length);
  w.str(name, NAME_SIZE);

  define(w, 2, MSG.workoutStep, [
    [254, 2, BASE.uint16],
    [1, 1, BASE.enum],
    [2, 4, BASE.uint32],
    [3, 1, BASE.enum],
    [4, 4, BASE.uint32],
    [5, 4, BASE.uint32],
    [6, 4, BASE.uint32],
    [7, 1, BASE.enum],
  ]);
  steps.forEach((step, index) => {
    w.u8(2);
    w.u16(index);
    w.u8(step.durationType);
    w.u32(step.durationValue);
    w.u8(step.targetType);
    w.u32(step.targetValue);
    w.u32(step.speedLow);
    w.u32(step.speedHigh);
    w.u8(step.intensity);
  });

  const data = w.done();
  const header = new Writer();
  header.u8(14);
  header.u8(0x20);
  header.u16(PROFILE_VERSION);
  header.u32(data.length);
  header.str(".FIT", 5);
  const head = header.done().slice(0, 12);
  const headerCrc = fitCrc(head);

  const out = new Uint8Array(14 + data.length + 2);
  out.set(head, 0);
  out[12] = headerCrc & 0xff;
  out[13] = headerCrc >> 8;
  out.set(data, 14);
  const crc = fitCrc(out.subarray(0, 14 + data.length));
  out[14 + data.length] = crc & 0xff;
  out[15 + data.length] = crc >> 8;
  return out;
}

/** Nome del file: "corsa-2026-12-05-ripetute.fit" */
export function fitFileName(date: string, workout: RunWorkout): string {
  return `corsa-${date}-${workout.kind.toLowerCase()}.fit`;
}
