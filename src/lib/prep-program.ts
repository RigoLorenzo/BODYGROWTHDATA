import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { nextPrepDay, prepProgress, type PrepKind } from "./prep";

type Client = Prisma.TransactionClient | typeof prisma;

const daysSelect = {
  orderBy: { dayIndex: "asc" as const },
  select: { id: true, run: true, exercises: { select: { id: true } } },
};

/** Preparazioni dell'utente con i giorni in ordine (per avanzamento e corse) */
async function prepsWithDays(userId: string) {
  return prisma.prepProgram.findMany({
    where: { userId },
    select: {
      id: true,
      currentDay: true,
      startedAt: true,
      program: { select: { frequency: true, durationWeeks: true, days: daysSelect } },
    },
  });
}

/**
 * Completato un giorno: avanza la preparazione a cui appartiene. Indipendente
 * dal piano attivo, così due sedute nello stesso giorno (palestra +
 * preparazione) fanno avanzare ciascuna il suo piano.
 */
export async function advancePrepPrograms(userId: string, programDayId: string): Promise<boolean> {
  const preps = await prepsWithDays(userId);
  for (const prep of preps) {
    const days = prep.program.days;
    const index = days.findIndex((d) => d.id === programDayId);
    if (index < 0) continue;
    const next = nextPrepDay(prep.currentDay, days.length, index);
    if (next !== prep.currentDay) {
      await prisma.prepProgram.update({ where: { id: prep.id }, data: { currentDay: next } });
    }
    return true;
  }
  return false;
}

/** Prossimo giorno delle preparazioni attive che prevede una corsa, iniziate prima di `startedAt` */
export async function nextPrepRunDay(userId: string, startedAt: Date) {
  const preps = await prepsWithDays(userId);
  for (const prep of preps) {
    if (startedAt < prep.startedAt) continue;
    const { program } = prep;
    const { nextDayIndex } = prepProgress(prep.currentDay, program.days.length, program.frequency, program.durationWeeks);
    if (nextDayIndex == null) continue;
    const day = program.days[nextDayIndex];
    if (day.run != null) return day;
  }
  return null;
}

/**
 * Attiva (o sostituisce) la preparazione di un tipo, ripartendo dal primo
 * giorno. Se è già quella attiva il progresso resta, cambiano solo i giorni
 * della settimana (quando indicati).
 */
export async function activatePrep(client: Client, userId: string, kind: PrepKind, programId: string, weekdays?: number[]) {
  const where = { userId_kind: { userId, kind } };
  const current = await client.prepProgram.findUnique({ where });
  if (current?.programId === programId) {
    return weekdays ? client.prepProgram.update({ where, data: { weekdays } }) : current;
  }
  return client.prepProgram.upsert({
    where,
    update: { programId, currentDay: 0, startedAt: new Date(), ...(weekdays ? { weekdays } : {}) },
    create: { userId, kind, programId, weekdays: weekdays ?? [] },
  });
}

/** Id dei piani usati come preparazione: non stanno nell'elenco dei piani */
export async function prepProgramIds(userId: string): Promise<Set<string>> {
  const rows = await prisma.prepProgram.findMany({ where: { userId }, select: { programId: true } });
  return new Set(rows.map((r) => r.programId));
}
