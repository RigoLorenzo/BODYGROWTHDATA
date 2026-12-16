import Link from "next/link";
import { ChevronRight, Footprints } from "lucide-react";
import { Section } from "@/components/analytics/ui";
import { runSummary } from "@/lib/workout-share";

export interface RunPart {
  id: string;
  startedAt: Date | string;
  endedAt?: Date | string | null;
  duration?: number | null;
  run: {
    id: string;
    name: string;
    distance: number;
    movingTime: number;
    avgHeartRate?: number | null;
    elevationGain?: number | null;
  } | null;
}

/** Corse dell'orologio che fanno parte della seduta (es. la corsa di un Hyrox) */
export function RunParts({ parts }: { parts: RunPart[] }) {
  const runs = parts.flatMap((p) => (p.run ? [p.run] : []));
  if (!runs.length) return null;
  return (
    <Section title="Corsa" hint="Registrata dall'orologio e unita a questo allenamento">
      <ul className="space-y-2">
        {runs.map((run) => (
          <li key={run.id}>
            <Link
              href={`/run/${run.id}`}
              className="flex items-center gap-3 rounded-2xl bg-muted/60 px-4 py-3 active:bg-muted"
            >
              <Footprints className="h-4 w-4 shrink-0 text-run" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{run.name}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{runSummary(run)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
