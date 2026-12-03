export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { importErrorResponse } from "@/lib/plan-import/http";
import { getImport } from "@/lib/plan-import/store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json(await getImport(session.user.id, (await params).id));
  } catch (error) {
    return importErrorResponse(error);
  }
}
