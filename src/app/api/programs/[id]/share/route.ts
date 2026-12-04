export const runtime = "nodejs";
import { randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

interface Params { params: Promise<{ id: string }> }

/** Crea (o restituisce) il link pubblico di sola lettura del piano */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const program = await prisma.program.findFirst({ where: { id, creatorId: session.user.id }, select: { shareToken: true } });
  if (!program) return NextResponse.json({ error: "Not found" }, { status: 404 });
  // 128 bit casuali: il link non si indovina; si revoca con DELETE
  const token = program.shareToken ?? randomBytes(16).toString("base64url");
  if (!program.shareToken) await prisma.program.update({ where: { id }, data: { shareToken: token } });
  return NextResponse.json({ token, path: `/piano/${token}` });
}

/** Revoca il link: chi lo aveva non vede più il piano (le copie già salvate restano loro) */
export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await prisma.program.updateMany({ where: { id, creatorId: session.user.id }, data: { shareToken: null } });
  return NextResponse.json({ ok: true });
}
