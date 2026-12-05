import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RUN_HOME } from "@/lib/routes";
import { easyPaceFrom } from "@/lib/run/builder";
import { RunBuilder } from "@/components/run-plan/run-builder";

export const metadata = { title: "Allenamento di corsa" };

export default async function RunPlanPage() {
  const session = await auth();
  if (!session) redirect("/login");
  // Il passo di partenza viene dalle corse vere degli ultimi due mesi
  const recent = await prisma.runActivity.findMany({
    where: { userId: session.user.id, startedAt: { gte: new Date(Date.now() - 60 * 86_400_000) } },
    orderBy: { startedAt: "desc" },
    take: 30,
    select: { distance: true, movingTime: true },
  });

  return (
    <div className="container mx-auto max-w-xl space-y-5 px-4 pb-6 pt-3">
      <div className="flex items-center gap-2">
        <Link href={RUN_HOME} aria-label="Indietro" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-muted">
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide">Allenamento di corsa</h1>
      </div>
      <RunBuilder easyPace={easyPaceFrom(recent)} />
    </div>
  );
}
