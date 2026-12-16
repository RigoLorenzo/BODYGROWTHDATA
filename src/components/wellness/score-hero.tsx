import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScoreFactor, Tone } from "@/lib/wellness/insights";
import { INVERSE_TONE, ScoreRing, factorTone } from "./visuals";

/** Un alone del colore del giudizio dietro l'anello: il numero si legge a colpo d'occhio */
const GLOW: Record<Tone, string> = {
  good: "rgba(74, 222, 128, 0.22)",
  neutral: "rgba(161, 161, 170, 0.18)",
  warn: "rgba(251, 191, 36, 0.22)",
  bad: "rgba(248, 113, 113, 0.22)",
};

/**
 * Punteggio 0-100 in evidenza (prontezza, sonno): anello, giudizio, una
 * riga su cosa fare e il contributo di ogni fattore.
 */
export function ScoreHero({
  icon: Icon,
  title,
  value,
  advice,
  note,
}: {
  icon: LucideIcon;
  title: string;
  value: { score: number; label: string; tone: Tone; factors: ScoreFactor<string>[] };
  /** una frase su cosa significa per oggi */
  advice?: React.ReactNode;
  note?: React.ReactNode;
}) {
  const tone = INVERSE_TONE[value.tone];
  return (
    <section
      className="relative overflow-hidden rounded-3xl bg-foreground p-5 text-background"
      style={{ backgroundImage: `radial-gradient(circle at 18% 22%, ${GLOW[value.tone]} 0%, transparent 55%)` }}
    >
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-background/70">
        <Icon className="h-4 w-4" aria-hidden /> {title}
      </div>

      <div className="mt-4 flex items-center gap-5">
        <ScoreRing value={value.score} strokeClass={tone.stroke} label={`${title}: ${value.score} su 100, ${value.label}`}>
          <span className="font-display text-5xl font-bold leading-none tabular-nums">{value.score}</span>
          <span className="mt-0.5 text-[11px] font-medium text-background/60">su 100</span>
        </ScoreRing>
        <div className="min-w-0">
          <p className={cn("font-display text-2xl font-bold uppercase leading-tight tracking-wide", tone.text)}>{value.label}</p>
          {advice && <p className="mt-1 text-sm text-background/75">{advice}</p>}
        </div>
      </div>

      {value.factors.length > 0 && (
        <ul className="mt-5 grid gap-3 border-t border-background/15 pt-4">
          {value.factors.map((f) => (
            <li key={f.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">{f.label}</span>
                <span className="text-right text-xs tabular-nums text-background/70">{f.detail}</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background/15">
                <div className={cn("h-full rounded-full", INVERSE_TONE[factorTone(f.score)].bar)} style={{ width: `${Math.max(4, f.score)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="mt-4 text-xs text-background/60">{note}</p>}
    </section>
  );
}
