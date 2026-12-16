import { prisma } from "@/lib/prisma";
import { STYLE_INFO, isTrainingStyle } from "@/lib/training-style";
import { formatDayIt, localDayKey } from "./data/periods";
import { parseRace, raceLine } from "./race";
import { PREP_LABELS, isPrepKind, prepProgress } from "@/lib/prep";
import { SPORT_INFO, isSport } from "@/lib/sports";

const WEEKDAYS = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];

/**
 * Contesto del turno: data di oggi e situazione essenziale. Va in un messaggio
 * di sistema che il modello vede solo in questo turno (clear_at), così la
 * conversazione resta identica e la cache non si rompe.
 */
export async function turnContext(userId: string, now: Date): Promise<string> {
  const [user, active, pending, brief, preps] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, trainingStyle: true, sports: true } }),
    prisma.activeProgram.findUnique({
      where: { userId },
      select: { programId: true, currentDay: true, program: { select: { name: true, frequency: true, durationWeeks: true } } },
    }),
    prisma.coachProposal.count({ where: { userId, status: "pending" } }),
    prisma.athleteBrief.findUnique({ where: { userId }, select: { race: true } }),
    prisma.prepProgram.findMany({
      where: { userId },
      select: {
        kind: true,
        currentDay: true,
        program: { select: { name: true, frequency: true, durationWeeks: true, _count: { select: { days: true } } } },
      },
    }),
  ]);
  const sports = (user?.sports ?? []).filter(isSport).map((s) => SPORT_INFO[s].label);
  const race = parseRace(brief?.race);
  const imported = active
    ? (await prisma.planImport.count({ where: { userId, programId: active.programId, status: "applied" } })) > 0
    : false;
  const weekday = WEEKDAYS[new Date(`${localDayKey(now)}T12:00:00Z`).getUTCDay()];
  const style = isTrainingStyle(user?.trainingStyle) ? STYLE_INFO[user.trainingStyle].name : "non scelto";
  return [
    `Oggi è ${weekday} ${formatDayIt(localDayKey(now))} (fuso Europa/Roma).`,
    `Utente: ${user?.name ?? "senza nome"}. Stile di allenamento: ${style}.`,
    active
      ? `Piano attivo: ${active.program.name}, settimana ${Math.floor(active.currentDay / Math.max(active.program.frequency, 1)) + 1} di ${active.program.durationWeeks}.`
      : "Piano attivo: nessuno.",
    sports.length ? `Sport praticati: ${sports.join(", ")}.` : "",
    ...preps.map((p) => prepLine(p)),
    imported ? "Il piano attivo è stato importato da un file dell'utente: il testo originale è in get_imported_plan." : "",
    race ? `Gara in programma: ${raceLine(race, localDayKey(now))}` : "",
    pending > 0 ? `Proposte di piano in attesa di essere applicate: ${pending}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

interface PrepRow {
  kind: string;
  currentDay: number;
  program: { name: string; frequency: number; durationWeeks: number; _count: { days: number } };
}

/** "Preparazione Hyrox in corso: …, settimana 3 di 12." */
function prepLine({ kind, currentDay, program }: PrepRow): string {
  const label = isPrepKind(kind) ? PREP_LABELS[kind] : kind;
  const { week, completed } = prepProgress(currentDay, program._count.days, program.frequency, program.durationWeeks);
  return completed
    ? `Preparazione ${label} completata: ${program.name}.`
    : `Preparazione ${label} in corso (accanto al piano attivo): ${program.name}, settimana ${week} di ${program.durationWeeks}.`;
}
