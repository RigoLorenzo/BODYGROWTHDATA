import { Activity, Bike, Dumbbell, Flame, Footprints, PersonStanding, Waves, type LucideIcon } from "lucide-react";
import type { Sport } from "@/lib/sports";

/** Icona e colori di ogni sport, come nel resto delle statistiche */
export const SPORT_STYLE: Record<Sport, { icon: LucideIcon; tile: string }> = {
  gym: { icon: Dumbbell, tile: "bg-foreground/10" },
  run: { icon: Footprints, tile: "bg-run/15 text-run-strong" },
  hyrox: { icon: Flame, tile: "bg-orange-500/15 text-orange-700 dark:text-orange-400" },
  ride: { icon: Bike, tile: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
  swim: { icon: Waves, tile: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-400" },
  walk: { icon: PersonStanding, tile: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  other: { icon: Activity, tile: "bg-violet-500/15 text-violet-700 dark:text-violet-400" },
};
