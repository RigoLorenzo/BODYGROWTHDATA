/**
 * Elementi comuni alle immagini di condivisione (Satori / next/og).
 *
 * Vincoli di Satori: solo stili inline, ogni <div> con più figli deve essere
 * flex, testo in un unico nodo stringa, niente hook React. I font coprono solo
 * il latino: niente emoji o simboli fuori set (stelle, ≈…), le icone sono SVG.
 */

import type { WorkoutShareStats } from "@/lib/workout-share";
import { formatNumberIt, formatRunTime, formatShareDuration, splitTonnage } from "@/lib/workout-share";
import { formatKm, formatPace } from "@/lib/run/format";

export const DISPLAY = "Barlow Condensed";
export const BODY = "Inter";

export type ShareFormat = "story" | "post";
export type ShareStyle = "dark" | "light" | "transparent";

export const SHARE_FORMATS: Record<ShareFormat, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
};

/** Lo sticker trasparente ha un solo formato: si ridimensiona sopra la foto */
export const STICKER_SIZE = { width: 1080, height: 1350 };

export function shareImageSize(style: ShareStyle, format: ShareFormat) {
  return style === "transparent" ? STICKER_SIZE : SHARE_FORMATS[format];
}

export interface Palette {
  bg: string;
  bgImage: string;
  text: string;
  muted: string;
  faint: string;
  line: string;
}

const INK = "#09090b";

export const PALETTES: Record<"dark" | "light", Palette> = {
  dark: {
    bg: INK,
    bgImage:
      "radial-gradient(circle at 92% 4%, rgba(163,230,53,0.20) 0%, rgba(9,9,11,0) 42%), radial-gradient(circle at 0% 100%, rgba(59,130,246,0.16) 0%, rgba(9,9,11,0) 48%)",
    text: "#fafafa",
    muted: "rgba(250,250,250,0.6)",
    faint: "rgba(250,250,250,0.38)",
    line: "rgba(250,250,250,0.12)",
  },
  light: {
    bg: "#f5f5f0",
    bgImage:
      "radial-gradient(circle at 92% 4%, rgba(190,242,100,0.55) 0%, rgba(245,245,240,0) 45%), radial-gradient(circle at 0% 100%, rgba(147,197,253,0.35) 0%, rgba(245,245,240,0) 50%)",
    text: INK,
    muted: "rgba(9,9,11,0.62)",
    faint: "rgba(9,9,11,0.42)",
    line: "rgba(9,9,11,0.12)",
  },
};

export function SectionLabel({
  children,
  size,
  color,
  shadow,
}: {
  children: string;
  size: number;
  color: string;
  shadow?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: BODY,
        fontWeight: 600,
        fontSize: size,
        letterSpacing: size * 0.18,
        textTransform: "uppercase",
        color,
        // Satori non accetta textShadow undefined
        ...(shadow ? { textShadow: shadow } : {}),
      }}
    >
      {children}
    </div>
  );
}

export function CalendarIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Data dell'allenamento ben leggibile: chi guarda il post capisce subito
 * quando è stato fatto, non si può spacciare una seduta vecchia per nuova.
 */
export function WorkoutDate({
  dateLabel,
  timeLabel,
  size,
  color,
  mutedColor,
  shadow,
}: {
  dateLabel: string;
  timeLabel: string;
  size: number;
  color: string;
  mutedColor: string;
  shadow?: string;
}) {
  const text = {
    fontFamily: BODY,
    fontSize: size,
    letterSpacing: size * 0.1,
    textTransform: "uppercase",
    ...(shadow ? { textShadow: shadow } : {}),
  } as const;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.45 }}>
      <CalendarIcon size={size * 1.15} color={color} />
      <div style={{ display: "flex", ...text, fontWeight: 700, color }}>{dateLabel}</div>
      <div style={{ display: "flex", ...text, fontWeight: 600, color: mutedColor }}>{`· ${timeLabel}`}</div>
    </div>
  );
}

export interface ShareMetric {
  label: string;
  value: string;
  unit?: string;
}

/**
 * I quattro numeri dell'allenamento, tutti con lo stesso peso: nessuno fa
 * da copertina. A corpo libero (niente carichi) il volume lascia il posto
 * al numero di esercizi.
 */
/** Solo corsa: i numeri di una corsa, come su Strava */
function runOnlyMetrics(run: NonNullable<WorkoutShareStats["run"]>): ShareMetric[] {
  const fourth: ShareMetric = run.avgHeartRate
    ? { label: "FC media", value: formatNumberIt(run.avgHeartRate), unit: "bpm" }
    : run.elevationGain
      ? { label: "Dislivello", value: formatNumberIt(run.elevationGain), unit: "m" }
      : { label: "Velocità", value: ((run.distance / run.movingTime) * 3.6).toFixed(1).replace(".", ","), unit: "km/h" };
  return [
    { label: "Distanza", value: formatKm(run.distance), unit: "km" },
    { label: "Passo medio", value: formatPace(run.pace), unit: "/km" },
    { label: "Tempo", value: formatRunTime(run.movingTime) },
    fourth,
  ];
}

export function shareMetrics(stats: WorkoutShareStats): ShareMetric[] {
  if (stats.run && stats.exerciseCount === 0) return runOnlyMetrics(stats.run);
  const volume = splitTonnage(stats.tonnage);
  const meters: ShareMetric = { label: "Metri", value: formatNumberIt(stats.distance), unit: "m" };
  const exercises: ShareMetric = { label: "Esercizi", value: formatNumberIt(stats.exerciseCount) };
  const reps: ShareMetric = { label: "Ripetizioni", value: formatNumberIt(stats.reps) };
  // Senza pesi (SkiErg, slitta, corsa sul tapis) i metri prendono il posto del volume
  const second: ShareMetric =
    stats.tonnage > 0 ? { label: "Volume", value: volume.value, unit: volume.unit } : stats.distance > 0 ? meters : exercises;
  // Le ripetizioni se ci sono; in una seduta ibrida senza ripetizioni i metri
  const fourth: ShareMetric =
    stats.reps > 0 ? reps : stats.tonnage > 0 && stats.distance > 0 ? meters : second === exercises ? reps : exercises;
  // Seduta con corsa (es. Hyrox): i km corsi al posto del dato meno parlante
  if (stats.run) {
    const km: ShareMetric = { label: "Corsa", value: formatKm(stats.run.distance), unit: "km" };
    return [
      { label: "Durata", value: stats.durationSeconds ? formatShareDuration(stats.durationSeconds) : "—" },
      km,
      { label: "Serie", value: formatNumberIt(stats.workingSets) },
      second === exercises && stats.reps > 0 ? reps : second,
    ];
  }
  return [
    { label: "Durata", value: stats.durationSeconds ? formatShareDuration(stats.durationSeconds) : "—" },
    second,
    { label: "Serie", value: formatNumberIt(stats.workingSets) },
    fourth,
  ];
}

export const hiddenExercisesText = (hidden: number) =>
  hidden === 1 ? "+ 1 altro esercizio" : `+ ${hidden} altri esercizi`;

/** Solo nel riepilogo in app: i record restano tuoi, non finiscono nell'immagine condivisa */
export const recordCountText = (count: number) =>
  count === 1 ? "1 record personale" : `${count} record personali`;
