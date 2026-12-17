import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { clientEventSchema } from "@/lib/events/names";
import { recordEvent } from "@/lib/events/record";

const MAX_BODY = 2_000;

/** Eventi del client: solo utenti collegati e solo nomi previsti */
export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const text = await req.text();
  if (text.length > MAX_BODY) return NextResponse.json({ error: "Too large" }, { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = clientEventSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid event" }, { status: 400 });

  await recordEvent(session.user.id, parsed.data.name, parsed.data.props);
  return new NextResponse(null, { status: 204 });
}
