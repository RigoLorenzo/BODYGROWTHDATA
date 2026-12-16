import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { attachDayRunToSession } from "@/lib/run/session-parts";
import { daySessionCount } from "@/lib/share-subject";
import { SessionDetail } from "@/components/session/session-detail";

interface Props {
  params: Promise<{ sessionId: string }>;
}

const runPartSelect = {
  id: true,
  name: true,
  distance: true,
  movingTime: true,
  avgHeartRate: true,
  elevationGain: true,
} as const;

export default async function WorkoutDetailPage({ params }: Props) {
  const { sessionId } = await params;
  const session = await auth();
  if (!session) notFound();
  const userId = session.user.id;

  // Le corse hanno la loro pagina, con percorso e parziali
  const run = await prisma.runActivity.findFirst({ where: { sessionId, userId }, select: { id: true } });
  if (run) redirect(`/run/${run.id}`);

  // Corsa dell'orologio arrivata prima del collegamento automatico: si aggancia ora
  await attachDayRunToSession(userId, sessionId).catch((error) => console.error("session run part", error));

  const workout = await prisma.workoutSession.findUnique({
    where: { id: sessionId, userId },
    include: {
      exercises: {
        include: {
          exercise: true,
          sets: { orderBy: { setNumber: "asc" } },
        },
        orderBy: { orderIndex: "asc" },
      },
      personalRecords: { include: { exercise: true } },
      // Corse dell'orologio che fanno parte della seduta (es. Hyrox)
      parts: {
        where: { status: "COMPLETED", run: { source: { not: "MANUAL" } } },
        orderBy: { startedAt: "asc" },
        select: { id: true, startedAt: true, endedAt: true, duration: true, run: { select: runPartSelect } },
      },
    },
  });

  if (!workout) notFound();

  // Titolo come nella scheda condivisa: il giorno del piano, se c'è
  const [day, daySessions] = await Promise.all([
    workout.programDayId
      ? prisma.programDay.findUnique({ where: { id: workout.programDayId }, select: { name: true } })
      : null,
    workout.parentSessionId ? 1 : daySessionCount(userId, workout.startedAt),
  ]);

  return <SessionDetail workout={workout} dayName={day?.name ?? null} daySessions={daySessions} />;
}
