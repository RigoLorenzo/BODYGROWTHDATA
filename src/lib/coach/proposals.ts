import type { CoachProposal, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { programInputSchema, type ProgramInput } from "@/lib/program-schema";
import { assertExercisesUsable, createProgram, updateProgram } from "@/lib/program-writer";
import { describeSegment, parseRunWorkout, summarizeRunWorkout } from "@/lib/run-workout";
import { diffProgram } from "./program-diff";
import { toProgramInput, type ExerciseMeta } from "./proposal-checks";
import type { ProposeProgramInput } from "./tools/schemas";
import type { ProposalView } from "./types";

export { checkProposal, missingBriefSlots, type ExerciseMeta } from "./proposal-checks";

/**
 * Piani proposti dal Coach: piani nuovi o modifiche del piano attivo. Prima di
 * essere mostrati passano controlli in codice (esercizi esistenti, preferenze,
 * attrezzatura, durata); cambiano qualcosa solo quando l'utente tocca "Applica".
 */

interface NewPayload {
  kind?: "new";
  program: ProgramInput;
  warnings: string[];
}

interface UpdatePayload {
  kind: "update";
  /** Nuova versione completa, con gli id dei giorni esistenti */
  program: ProgramInput;
  /** Piano com'era alla proposta: serve per l'anteprima e per accorgersi di modifiche nel frattempo */
  before: ProgramInput;
  baseProgramId: string;
  baseUpdatedAt: string;
  fromWeek: number | null;
  warnings: string[];
}

type StoredPayload = NewPayload | UpdatePayload;

const payloadOf = (proposal: CoachProposal) => proposal.payload as unknown as StoredPayload;

const exerciseIdsOf = (program: ProgramInput) => program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));

export async function loadExerciseMeta(userId: string, ids: string[]): Promise<Map<string, ExerciseMeta>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.exercise.findMany({
    where: { id: { in: ids }, OR: [{ isPublic: true }, { createdById: userId }, { isCustom: false }] },
    select: { id: true, name: true, nameIt: true, primaryMuscle: true, muscleGroups: true, equipment: true },
  });
  return new Map(rows.map((r) => [r.id, { ...r, name: r.nameIt ?? r.name }]));
}

export async function createProposal(
  userId: string,
  threadId: string,
  input: ProposeProgramInput,
  warnings: string[]
): Promise<CoachProposal> {
  const payload: NewPayload = { kind: "new", program: toProgramInput(input), warnings };
  return prisma.coachProposal.create({
    data: { userId, threadId, payload: payload as never, rationale: input.rationale },
  });
}

export async function createChangeProposal(
  userId: string,
  threadId: string,
  change: Omit<UpdatePayload, "kind">,
  rationale: string
): Promise<CoachProposal> {
  const payload: UpdatePayload = { kind: "update", ...change };
  return prisma.coachProposal.create({ data: { userId, threadId, payload: payload as never, rationale } });
}

/** Il piano attivo dell'utente nel formato dei piani, con gli id dei giorni */
export async function activeProgramInput(userId: string) {
  const active = await prisma.activeProgram.findUnique({ where: { userId }, select: { programId: true, currentDay: true } });
  if (!active) return null;
  const program = await prisma.program.findFirst({
    where: { id: active.programId, creatorId: userId },
    include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { orderIndex: "asc" } } } } },
  });
  if (!program) return null;
  const input = programInputSchema.parse({
    name: program.name,
    description: program.description,
    frequency: program.frequency,
    durationWeeks: program.durationWeeks,
    splitType: program.splitType,
    days: program.days.map((d) => ({
      id: d.id,
      name: d.name,
      workoutType: d.workoutType,
      run: parseRunWorkout(d.run),
      exercises: d.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        sets: e.sets,
        repsMin: e.repsMin,
        repsMax: e.repsMax,
        rpe: e.rpe,
        restSeconds: e.restSeconds,
        notes: e.notes,
        targetDistance: e.targetDistance,
        targetDuration: e.targetDuration,
        targetCalories: e.targetCalories,
      })),
    })),
  });
  return { programId: program.id, updatedAt: program.updatedAt, input, currentDay: active.currentDay };
}

export async function proposalViews(userId: string, ids: string[]): Promise<ProposalView[]> {
  if (ids.length === 0) return [];
  const proposals = await prisma.coachProposal.findMany({ where: { id: { in: ids }, userId } });
  const exerciseIds = proposals.flatMap((p) => {
    const payload = payloadOf(p);
    return [...exerciseIdsOf(payload.program), ...(payload.kind === "update" ? exerciseIdsOf(payload.before) : [])];
  });
  const meta = await loadExerciseMeta(userId, Array.from(new Set(exerciseIds)));
  return proposals.map((p) => toView(p, meta));
}

export function toView(proposal: CoachProposal, meta: Map<string, ExerciseMeta>): ProposalView {
  const payload = payloadOf(proposal);
  const { program, warnings } = payload;
  const names = new Map(Array.from(meta.values()).map((m) => [m.id, m.name]));
  return {
    id: proposal.id,
    kind: payload.kind === "update" ? "update" : "new",
    name: program.name,
    description: program.description ?? null,
    durationWeeks: program.durationWeeks,
    frequency: program.frequency,
    rationale: proposal.rationale,
    status: proposal.status as ProposalView["status"],
    programId: proposal.programId,
    warnings,
    changes: payload.kind === "update" ? diffProgram(payload.before, program, names) : [],
    fromWeek: payload.kind === "update" ? payload.fromWeek : null,
    days: program.days.map((day) => {
      const run = parseRunWorkout(day.run);
      return {
        name: day.name,
        workoutType: day.workoutType,
        run: run ? summarizeRunWorkout(run) : null,
        runDetails: run ? run.segments.map(describeSegment) : [],
        exercises: day.exercises.map((ex) => ({
          name: meta.get(ex.exerciseId)?.name ?? "Esercizio",
          sets: ex.sets,
          repsMin: ex.repsMin,
          repsMax: ex.repsMax,
          rpe: ex.rpe ?? null,
          restSeconds: ex.restSeconds,
          notes: ex.notes ?? null,
        })),
      };
    }),
  };
}

export class ProposalNotFoundError extends Error {}
export class ProposalAlreadyHandledError extends Error {}
/** Il piano è cambiato (o non è più quello attivo) dopo la proposta */
export class ProposalStaleError extends Error {}

type Tx = Prisma.TransactionClient;

async function applyNew(tx: Tx, userId: string, payload: NewPayload): Promise<string> {
  const input = programInputSchema.parse(payload.program);
  await assertExercisesUsable(tx, userId, input);
  const program = await createProgram(tx, userId, input);
  await tx.activeProgram.upsert({
    where: { userId },
    update: { programId: program.id, currentDay: 0, currentWeek: 1, startedAt: new Date(), completedAt: null },
    create: { userId, programId: program.id },
  });
  return program.id;
}

/**
 * Modifica sul posto il piano attivo: i giorni mantengono il loro id, quindi
 * gli allenamenti già fatti restano collegati e il giorno corrente non cambia.
 */
async function applyUpdate(tx: Tx, userId: string, payload: UpdatePayload): Promise<string> {
  const active = await tx.activeProgram.findUnique({ where: { userId }, select: { programId: true } });
  const program = await tx.program.findFirst({
    where: { id: payload.baseProgramId, creatorId: userId },
    select: { id: true, updatedAt: true },
  });
  if (!program || active?.programId !== program.id || program.updatedAt.toISOString() !== payload.baseUpdatedAt) {
    throw new ProposalStaleError();
  }
  const input = programInputSchema.parse(payload.program);
  await assertExercisesUsable(tx, userId, input);
  await updateProgram(tx, program.id, input);
  return program.id;
}

/**
 * Applica la proposta. Si rivalida tutto: il contenuto salvato non viene mai
 * considerato fidato.
 */
export async function applyProposal(userId: string, proposalId: string): Promise<{ programId: string }> {
  return prisma.$transaction(
    async (tx) => {
      // Passaggio atomico pending → applied: con due richieste insieme solo una lo ottiene
      // (l'update blocca la riga e l'altra rilegge lo stato già cambiato)
      const claimed = await tx.coachProposal.updateMany({
        where: { id: proposalId, userId, status: "pending" },
        data: { status: "applied", appliedAt: new Date() },
      });
      if (claimed.count === 0) {
        const exists = await tx.coachProposal.count({ where: { id: proposalId, userId } });
        throw exists ? new ProposalAlreadyHandledError() : new ProposalNotFoundError();
      }
      const proposal = await tx.coachProposal.findFirstOrThrow({ where: { id: proposalId, userId } });
      const payload = payloadOf(proposal);
      const programId = payload.kind === "update" ? await applyUpdate(tx, userId, payload) : await applyNew(tx, userId, payload);
      await tx.coachProposal.update({ where: { id: proposal.id }, data: { programId } });
      return { programId };
    },
    { timeout: 20_000 }
  );
}

export async function rejectProposal(userId: string, proposalId: string): Promise<void> {
  const result = await prisma.coachProposal.updateMany({
    where: { id: proposalId, userId, status: "pending" },
    data: { status: "rejected" },
  });
  if (result.count === 0) throw new ProposalNotFoundError();
}
