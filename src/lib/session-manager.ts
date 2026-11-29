"server only";

import { prisma } from "./prisma";
import { calculateSessionVolume } from "./volume-calculator";
import { checkAndSavePersonalRecords, checkTrackedRecords } from "./pr-detector";
import { isStrengthTracking, trackingOf } from "./tracking";
import { trackedRecordChecks } from "./tracked-records";
import { updateUserStreak } from "./streak-calculator";
import { isAbnormalDuration, resolveEndedAt } from "./session-duration";
import { estimateSessionDuration } from "./session-duration-server";

export async function finalizeSession(
  sessionId: string,
  userId: string,
  opts: {
    restSeconds?: number;
    /** Fine scelta dall'utente (ISO), es. "chiudi dopo l'ultima serie"; validata tra inizio e adesso */
    endedAt?: string | null;
    /** Allenamento dimenticato aperto senza orari delle serie: durata tipica delle tue sedute */
    estimate?: boolean;
  } = {}
) {
  const session = await prisma.workoutSession.findUnique({
    where: { id: sessionId, userId },
    include: {
      exercises: {
        include: {
          sets: true,
          exercise: { select: { id: true, trackingType: true } },
        },
      },
    },
  });

  if (!session) throw new Error("Session not found");

  const totalVolume = calculateSessionVolume(
    session.exercises.map((e) => ({ sets: e.sets }))
  );

  const totalSets = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.type !== "WARMUP").length,
    0
  );

  const totalReps = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.reps ?? 0), 0),
    0
  );

  // Già chiuso (nuovo invio): resta la fine salvata. Altrimenti quella scelta o adesso.
  let endedAt = session.endedAt ?? resolveEndedAt(session.startedAt, new Date(), opts.endedAt);
  let duration = Math.floor((endedAt.getTime() - session.startedAt.getTime()) / 1000);
  // Rete di sicurezza: oltre 4 ore senza una fine scelta è un allenamento
  // dimenticato aperto. Vale la durata tipica delle tue sedute.
  if (!session.endedAt && !opts.endedAt && (opts.estimate || isAbnormalDuration(duration))) {
    duration = Math.min(duration, await estimateSessionDuration(userId, session));
    endedAt = new Date(session.startedAt.getTime() + duration * 1000);
  }

  // Tempo di recupero cronometrato durante la sessione: il resto della durata
  // è tempo di lavoro effettivo.
  const restSeconds = Math.max(0, Math.min(Math.round(opts.restSeconds ?? 0), duration));
  const activeSeconds = Math.max(0, duration - restSeconds);

  await prisma.workoutSession.update({
    where: { id: sessionId },
    data: {
      status: "COMPLETED",
      endedAt,
      duration,
      totalVolume,
      totalSets,
      totalReps,
      restSeconds,
      activeSeconds,
    },
  });

  // Esercizi a metri, tempo, calorie o kg + metri: i loro record
  for (const ex of session.exercises) {
    const type = trackingOf(ex.exercise.trackingType);
    if (isStrengthTracking(type)) continue;
    const sets = ex.sets.filter((s) => s.type !== "WARMUP");
    await checkTrackedRecords(userId, sessionId, ex.exerciseId, trackedRecordChecks(type, sets));
  }

  // Check PRs per exercise (peso × ripetizioni e solo ripetizioni)
  const prCandidates = session.exercises.filter((ex) => isStrengthTracking(trackingOf(ex.exercise.trackingType))).map((ex) => {
    // Solo ripetizioni (burpee, esercizi a corpo libero): il peso non c'è e non serve
    const repsOnly = trackingOf(ex.exercise.trackingType) === "REPS";
    const workingSets = ex.sets.filter((s) => s.type !== "WARMUP" && (repsOnly || s.weight) && s.reps);
    const maxWeight = workingSets.length ? Math.max(...workingSets.map((s) => s.weight ?? 0)) : 0;
    const maxReps = workingSets.length ? Math.max(...workingSets.map((s) => s.reps ?? 0)) : 0;
    const volume = workingSets.reduce((sum, s) => sum + (s.weight ?? 0) * (s.reps ?? 0), 0);

    return {
      exerciseId: ex.exerciseId,
      weight: maxWeight || undefined,
      reps: maxReps || undefined,
      volume: volume || undefined,
    };
  });

  await checkAndSavePersonalRecords(userId, sessionId, prCandidates);
  await updateUserStreak(userId);

  return { sessionId, totalVolume, totalSets, totalReps, restSeconds, activeSeconds };
}
