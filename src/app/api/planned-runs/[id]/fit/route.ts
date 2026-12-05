export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { encodeWorkoutFit, fitFileName } from "@/lib/run/fit-workout";
import { getPlannedRun, markPlannedRunSent } from "@/lib/run/planned";

/** File FIT dell'allenamento, da copiare sull'orologio */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const planned = await getPlannedRun(session.user.id, (await params).id);
  if (!planned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const file = encodeWorkoutFit(planned.workout, planned.name);
  await markPlannedRunSent(session.user.id, planned.id);
  return new NextResponse(Buffer.from(file), {
    headers: {
      "Content-Type": "application/vnd.ant.fit",
      "Content-Disposition": `attachment; filename="${fitFileName(planned.date, planned.workout)}"`,
      "Cache-Control": "no-store",
    },
  });
}
