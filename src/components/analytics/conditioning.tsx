"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistance, formatDuration } from "@/lib/tracking";
import type { ConditioningTotal } from "@/lib/conditioning";
import { Block } from "./ui";

function useConditioning(from: Date | null, to: Date | null) {
  const fromIso = from?.toISOString() ?? null;
  const toIso = to?.toISOString() ?? null;
  return useQuery<ConditioningTotal[]>({
    queryKey: ["analytics", "conditioning", fromIso, toIso],
    queryFn: async () => {
      const params = new URLSearchParams({ type: "conditioning" });
      if (fromIso) params.set("from", fromIso);
      else params.set("weeks", "520");
      if (toIso) params.set("to", toIso);
      const res = await fetch(`/api/analytics?${params}`);
      return res.ok ? res.json() : [];
    },
    staleTime: 5 * 60 * 1000,
    placeholderData: (previous) => previous,
  });
}

/** Il numero principale di ogni esercizio: metri, calorie o tempo */
function main(t: ConditioningTotal): string {
  if ((t.trackingType === "DISTANCE_TIME" || t.trackingType === "WEIGHT_DISTANCE") && t.distance > 0) return formatDistance(t.distance);
  if (t.trackingType === "CALORIES_TIME" && t.calories > 0) return `${t.calories} kcal`;
  if (t.duration > 0) return formatDuration(t.duration);
  return `${t.sets} serie`;
}

function detail(t: ConditioningTotal): string {
  const parts = [`${t.sets} serie`];
  if (t.trackingType !== "TIME" && t.duration > 0) parts.push(formatDuration(t.duration));
  if (t.trackingType === "WEIGHT_DISTANCE" && t.maxWeight > 0) parts.push(`fino a ${String(t.maxWeight).replace(".", ",")} kg`);
  return parts.join(" · ");
}

/**
 * SkiErg, vogatore, slitta, Assault Bike, plank: quanto lavoro nel periodo.
 * Per gli ibridi è il condizionamento fatto in palestra, accanto alla corsa.
 */
export function Conditioning({ from, to }: { from: Date | null; to: Date | null }) {
  const { data } = useConditioning(from, to);
  if (!data?.length) return null;
  return (
    <Block title="Metri, tempo e calorie">
      <ul className="divide-y divide-border/60">
        {data.map((t) => (
          <li key={t.exerciseId} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{t.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{detail(t)}</span>
            </span>
            <span className="shrink-0 font-display text-xl font-bold tabular-nums">{main(t)}</span>
          </li>
        ))}
      </ul>
    </Block>
  );
}
