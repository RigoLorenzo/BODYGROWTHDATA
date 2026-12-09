import type { PlanImport, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { programInputSchema } from "@/lib/program-schema";
import { assertExercisesUsable, createProgram } from "@/lib/program-writer";
import { analyzeFiles, libraryBlocks, PlanImportError, resplitTranscript } from "./analyze";
import { isTextOnly, sourcesText, type ImportSource } from "./files";
import { buildQuestions, resolvePlan, type ResolvedPlan } from "./review";
import { toDraft, type LibraryItem } from "./sanitize";
import type { ImportAnswers, PlanDraft, PlanImportView } from "./types";

/**
 * Importazioni salvate: analisi, seconda lettura dei giorni, applicazione.
 * Il piano si crea solo dopo che ogni domanda ha una risposta valida.
 */

/** Analisi al giorno per utente: ognuna è una chiamata al modello */
const DAILY_IMPORT_LIMIT = 10;
export const MAX_SPLIT_ATTEMPTS = 3;

type Tx = Prisma.TransactionClient;

export class ImportNotFoundError extends Error {}
export class ImportAlreadyHandledError extends Error {}

async function loadLibrary(userId: string) {
  const select = { id: true, name: true, nameIt: true, trackingType: true, primaryMuscle: true, aliases: true } as const;
  const [shared, own] = await Promise.all([
    prisma.exercise.findMany({ where: { isCustom: false, isPublic: true }, select, orderBy: { name: "asc" } }),
    prisma.exercise.findMany({ where: { createdById: userId, isCustom: true }, select, orderBy: { name: "asc" }, take: 300 }),
  ]);
  const rows = [...shared, ...own];
  const items: LibraryItem[] = rows.map((r) => ({
    id: r.id,
    name: r.nameIt ?? r.name,
    trackingType: r.trackingType,
    primaryMuscle: r.primaryMuscle,
  }));
  // Il nome inglese è un alias utile per riconoscere schede scritte in inglese
  const aliases = new Map(rows.map((r) => [r.id, [...(r.nameIt ? [r.name] : []), ...r.aliases]]));
  return { items, blocks: libraryBlocks(shared.length, items, aliases) };
}

async function assertWithinLimit(userId: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await prisma.planImport.aggregate({
    where: { userId, createdAt: { gte: since } },
    _count: true,
    _sum: { splitAttempts: true },
  });
  if (recent._count + (recent._sum.splitAttempts ?? 0) >= DAILY_IMPORT_LIMIT) {
    throw new PlanImportError("Hai raggiunto il limite di letture per oggi. Riprova domani o crea il piano a mano.", 429);
  }
}

export function toView(row: PlanImport): PlanImportView {
  const draft = (row.draft as unknown as PlanDraft | null) ?? null;
  return {
    id: row.id,
    status: row.status as PlanImportView["status"],
    fileNames: row.fileNames,
    draft,
    questions: draft && row.status === "needs_input" ? buildQuestions(draft) : [],
    answers: (row.answers as ImportAnswers | null) ?? {},
    invalidReason: row.invalidReason,
    programId: row.programId,
    canResplit: row.splitAttempts < MAX_SPLIT_ATTEMPTS,
  };
}

export async function createImport(userId: string, fileNames: string[], sources: ImportSource[]): Promise<PlanImportView> {
  await assertWithinLimit(userId);
  const library = await loadLibrary(userId);
  const { extraction, usage } = await analyzeFiles(library.blocks, sources);
  const transcript = isTextOnly(sources) ? sourcesText(sources) : extraction.transcript;

  if (!extraction.isTrainingPlan) {
    const row = await prisma.planImport.create({
      data: {
        userId,
        fileNames,
        status: "invalid",
        invalidReason: extraction.notPlanReason?.slice(0, 300) || "Il file non sembra un piano di allenamento.",
        usage: usage as never,
      },
    });
    return toView(row);
  }

  const draft = toDraft(extraction, library.items);
  const row = await prisma.planImport.create({
    data: { userId, fileNames, draft: draft as never, transcript, usage: usage as never },
  });
  return toView(row);
}

async function findOwned(userId: string, id: string) {
  const row = await prisma.planImport.findFirst({ where: { id, userId } });
  if (!row) throw new ImportNotFoundError();
  return row;
}

export async function getImport(userId: string, id: string): Promise<PlanImportView> {
  return toView(await findOwned(userId, id));
}

/** L'utente ha detto in quanti giorni è diviso: si rilegge la trascrizione */
export async function resplitImport(userId: string, id: string, days: number): Promise<PlanImportView> {
  const row = await findOwned(userId, id);
  if (row.status !== "needs_input" || !row.transcript) throw new ImportAlreadyHandledError();
  if (row.splitAttempts >= MAX_SPLIT_ATTEMPTS) {
    throw new PlanImportError("Non riesco a dividere il piano: crealo a mano partendo dagli esercizi letti.", 422);
  }
  await assertWithinLimit(userId);
  const library = await loadLibrary(userId);
  const { extraction, usage } = await resplitTranscript(library.blocks, row.transcript, days);

  const previous = row.draft as unknown as PlanDraft | null;
  const next = toDraft(extraction, library.items, days);
  // Ciò che la prima lettura aveva trovato nel file non si perde
  const draft: PlanDraft = {
    ...next,
    planName: previous?.planName ?? next.planName,
    generalNotes: previous?.generalNotes ?? next.generalNotes,
    durationWeeks: next.durationWeeks ?? previous?.durationWeeks ?? null,
    sessionsPerWeek: next.sessionsPerWeek ?? previous?.sessionsPerWeek ?? null,
  };
  const updated = await prisma.planImport.update({
    where: { id: row.id },
    data: { draft: draft as never, splitAttempts: { increment: 1 }, usage: usage as never },
  });
  return toView(updated);
}

const CARDIO_TRACKING = new Set(["DISTANCE_TIME", "CALORIES_TIME"]);

/** Esercizio personalizzato col nome del file (riusa quello con lo stesso nome se c'è già) */
async function customExerciseId(tx: Tx, userId: string, custom: { name: string; primaryMuscle: string; trackingType: string }) {
  const existing = await tx.exercise.findFirst({
    where: { createdById: userId, isCustom: true, name: { equals: custom.name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) return existing.id;
  const created = await tx.exercise.create({
    data: {
      name: custom.name,
      nameIt: custom.name,
      primaryMuscle: custom.primaryMuscle as never,
      muscleGroups: [custom.primaryMuscle as never],
      category: CARDIO_TRACKING.has(custom.trackingType) ? "CARDIO" : "COMPOUND",
      trackingType: custom.trackingType as never,
      isCustom: true,
      isPublic: false,
      createdById: userId,
    },
    select: { id: true },
  });
  return created.id;
}

async function toProgramInput(tx: Tx, userId: string, plan: ResolvedPlan) {
  const days = [];
  for (const day of plan.days) {
    const exercises = [];
    for (const { ref, ...ex } of day.exercises) {
      const exerciseId = "exerciseId" in ref ? ref.exerciseId : await customExerciseId(tx, userId, ref.custom);
      exercises.push({ ...ex, exerciseId });
    }
    days.push({ name: day.name, workoutType: day.workoutType, exercises });
  }
  return programInputSchema.parse({
    name: plan.name,
    description: plan.description,
    frequency: plan.frequency,
    durationWeeks: plan.durationWeeks,
    splitType: "CUSTOM",
    days,
  });
}

export class MissingAnswersError extends Error {
  constructor(readonly questionIds: string[]) {
    super("Mancano delle risposte");
  }
}

/**
 * Crea il piano dalle risposte e lo rende attivo. Passaggio atomico
 * needs_input → applied: due richieste insieme non creano due piani.
 */
export async function applyImport(userId: string, id: string, answers: ImportAnswers): Promise<{ programId: string }> {
  const row = await findOwned(userId, id);
  if (row.status !== "needs_input" || !row.draft) throw new ImportAlreadyHandledError();
  const resolved = resolvePlan(row.draft as unknown as PlanDraft, answers);
  if (!resolved.ok) throw new MissingAnswersError(resolved.missing.map((q) => q.id));

  return prisma.$transaction(
    async (tx) => {
      const claimed = await tx.planImport.updateMany({
        where: { id, userId, status: "needs_input" },
        data: { status: "applied", answers: answers as never },
      });
      if (claimed.count === 0) throw new ImportAlreadyHandledError();

      const input = await toProgramInput(tx, userId, resolved.plan);
      await assertExercisesUsable(tx, userId, input);
      const program = await createProgram(tx, userId, input);
      await tx.activeProgram.upsert({
        where: { userId },
        update: { programId: program.id, currentDay: 0, currentWeek: 1, startedAt: new Date(), completedAt: null },
        create: { userId, programId: program.id },
      });
      await tx.planImport.update({ where: { id }, data: { programId: program.id } });
      return { programId: program.id };
    },
    { timeout: 20_000 }
  );
}

/** Al Coach basta l'inizio di un piano lungo (es. un diario di mesi): il resto resta salvato */
const COACH_TRANSCRIPT_CHARS = 24_000;
const coachTranscript = (text: string | null) =>
  text && text.length > COACH_TRANSCRIPT_CHARS ? `${text.slice(0, COACH_TRANSCRIPT_CHARS)}\n[… piano troncato: continua nel file originale]` : text;

/** Per il Coach: il piano importato da cui è nato un programma, com'era scritto */
export async function importedPlanFor(userId: string, programId: string) {
  const row = await prisma.planImport.findFirst({
    where: { userId, programId, status: "applied" },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  const draft = row.draft as unknown as PlanDraft | null;
  return {
    importedAt: row.createdAt.toISOString().slice(0, 10),
    fileNames: row.fileNames,
    transcript: coachTranscript(row.transcript),
    generalNotes: draft?.generalNotes ?? null,
    answersGivenByUser: row.answers,
    exerciseNames: draft?.days.map((d) => ({
      day: d.name,
      exercises: d.exercises.map((e) => ({ asWritten: e.originalName, matchedTo: e.exerciseName, notes: e.notes })),
    })),
  };
}
