"use client";

import { useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { ChevronRight, Share2 } from "lucide-react";
import type { ActivityItem } from "@/lib/insights";
import { SPORT_INFO } from "@/lib/sports";
import { cn } from "@/lib/utils";
import { SPORT_STYLE } from "@/components/sports/sport-style";
import { ShareWorkoutDialog } from "@/components/session/share/share-workout-dialog";
import { activityMetric } from "./activity-kind";
import { itemSport } from "./sport-cards";
import { activityHref } from "./use-activity";

/**
 * Gli allenamenti di un giorno, in ordine di orario, ognuno apribile; sotto,
 * la condivisione della giornata intera.
 */
export function DayWorkouts({ items, isToday }: { items: ActivityItem[]; isToday: boolean }) {
  const [shareOpen, setShareOpen] = useState(false);
  const sorted = [...items].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());

  if (!sorted.length) {
    return (
      <div className="rounded-2xl bg-muted/60 p-5 text-center">
        <p className="text-sm text-muted-foreground">{isToday ? "Ancora nessun allenamento oggi." : "Giorno di riposo."}</p>
        {isToday && (
          <Link href="/dashboard" className="mt-2 inline-flex h-10 items-center text-sm font-semibold underline-offset-4 active:underline">
            Allenati oggi
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-border/50 overflow-hidden rounded-2xl bg-muted/60">
        {sorted.map((item) => {
          const sport = itemSport(item);
          const { icon: Icon, tile } = SPORT_STYLE[sport];
          return (
            <li key={item.id}>
              <Link href={activityHref(item)} className="flex items-center gap-3 px-4 py-3 active:bg-muted">
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tile)}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {format(item.startedAt, "HH:mm")} · {SPORT_INFO[sport].label}
                  </span>
                </span>
                <span className="shrink-0 font-display text-lg font-bold tabular-nums">{activityMetric(item)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setShareOpen(true)}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-foreground text-sm font-semibold text-background active:scale-[0.99]"
      >
        <Share2 className="h-4 w-4" aria-hidden />
        {sorted.length > 1 ? `Condividi la giornata · ${sorted.length} allenamenti` : "Condividi l'allenamento"}
      </button>
      <ShareWorkoutDialog
        sessionId={sorted[0].id}
        open={shareOpen}
        onOpenChange={setShareOpen}
        daySessions={sorted.length}
        initialScope="day"
      />
    </div>
  );
}
