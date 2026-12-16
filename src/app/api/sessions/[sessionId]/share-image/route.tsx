export const runtime = "nodejs";
import { ImageResponse } from "next/og";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadShareFonts } from "@/lib/share-image-assets";
import { buildWorkoutShareStats, safeTimeZone, zonedDateParts } from "@/lib/workout-share";
import { loadShareSubject } from "@/lib/share-subject";
import { WorkoutShareImage } from "@/components/session/share/workout-share-image";
import { WorkoutShareSticker, type StickerInk } from "@/components/session/share/workout-share-sticker";
import {
  shareImageSize,
  type ShareFormat,
  type ShareStyle,
} from "@/components/session/share/share-image-kit";

interface Params { params: Promise<{ sessionId: string }> }

const isShareFormat = (value: string | null): value is ShareFormat =>
  value === "story" || value === "post";

const isShareStyle = (value: string | null): value is ShareStyle =>
  value === "dark" || value === "light" || value === "transparent";

/**
 * PNG dell'allenamento da condividere sui social: scheda scura o chiara
 * (storia 9:16 o post 4:5) oppure sticker trasparente da mettere su una foto,
 * con testo bianco o nero (`ink`) a seconda della foto.
 * Vale per palestra, Hyrox (con la sua corsa) e corse; con `scope=day`
 * mette insieme tutti gli allenamenti del giorno.
 */
export async function GET(req: Request, { params }: Params) {
  const { sessionId } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const formatParam = url.searchParams.get("format");
  const format: ShareFormat = isShareFormat(formatParam) ? formatParam : "story";
  const styleParam = url.searchParams.get("style");
  const style: ShareStyle = isShareStyle(styleParam) ? styleParam : "dark";
  const ink: StickerInk = url.searchParams.get("ink") === "dark" ? "dark" : "light";
  const timeZone = safeTimeZone(url.searchParams.get("tz"));

  const scope = url.searchParams.get("scope") === "day" ? "day" : "session";

  // Solo le sedute dell'utente: l'immagine contiene i suoi dati di allenamento
  const subject = await loadShareSubject(session.user.id, sessionId, scope, timeZone);
  if (!subject) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const { workout, title } = subject;

  const { dateLabel, timeLabel } = zonedDateParts(workout.startedAt, timeZone);
  const fonts = await loadShareFonts();

  const stats = buildWorkoutShareStats(workout);
  const image =
    style === "transparent" ? (
      <WorkoutShareSticker ink={ink} stats={stats} title={title} dateLabel={dateLabel} timeLabel={timeLabel} />
    ) : (
      <WorkoutShareImage
        format={format}
        variant={style}
        stats={stats}
        title={title}
        dateLabel={dateLabel}
        timeLabel={timeLabel}
        athlete={session.user.name ?? null}
      />
    );

  const { width, height } = shareImageSize(style, format);
  return new ImageResponse(image, {
    width,
    height,
    fonts,
    headers: { "Cache-Control": "private, no-store" },
  });
}
