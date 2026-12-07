/** Sotto questa quota del muscolo più allenato, il muscolo "resta indietro" */
export const BEHIND_SHARE = 0.35;

/** Prima di questa quota del periodo trascorsa, nessun muscolo è "indietro": è presto per dirlo */
export const MIN_ELAPSED = 0.5;

/** Quota del periodo già trascorsa (0..1). Senza inizio o fine il periodo è concluso. */
export function elapsedRatio(from: Date | null, to: Date | null, now = new Date()): number {
  if (!from || !to) return 1;
  const total = to.getTime() - from.getTime();
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - from.getTime()) / total));
}

/** Il muscolo è indietro solo se il periodo è avanzato abbastanza per giudicarlo */
export const isBehind = ({ value, max, elapsed }: { value: number; max: number; elapsed: number }) =>
  elapsed >= MIN_ELAPSED && max > 0 && value < max * BEHIND_SHARE;
