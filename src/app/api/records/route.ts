export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordKey } from "@/lib/tracked-records";

export async function GET() {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const records = await prisma.personalRecord.findMany({
    where: { userId: session.user.id },
    orderBy: { dateAchieved: "desc" },
    include: {
      exercise: { select: { name: true, nameIt: true, primaryMuscle: true, trackingType: true } },
    },
  });

  // Keep only the most recent (= current best) per exercise+type pair
  const seen = new Set<string>();
  const best = records.filter((r) => {
    // Il miglior tempo vale per ogni distanza (500 m, 1000 m…)
    const key = `${r.exerciseId}-${recordKey(r)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Group by exercise
  const grouped = new Map<string, {
    exerciseId: string;
    exercise: { name: string; nameIt: string | null; primaryMuscle: string | null; trackingType: string };
    records: typeof best;
  }>();

  for (const r of best) {
    if (!grouped.has(r.exerciseId)) {
      grouped.set(r.exerciseId, { exerciseId: r.exerciseId, exercise: r.exercise, records: [] });
    }
    grouped.get(r.exerciseId)!.records.push(r);
  }

  // I record più recenti in alto: sono quelli che interessano dopo l'allenamento
  const result = Array.from(grouped.values()).sort(
    (a, b) => b.records[0].dateAchieved.getTime() - a.records[0].dateAchieved.getTime()
  );

  return NextResponse.json(result);
}
