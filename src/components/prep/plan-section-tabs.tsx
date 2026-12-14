"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { PLAN_PATH, PREP_PATH } from "@/lib/routes";
import { usePrep } from "@/hooks/use-prep";

/**
 * Piano diviso in due sezioni: la scheda di palestra e la preparazione
 * (Hyrox). Le schede compaiono solo se c'è una preparazione attiva.
 */
export function PlanSectionTabs({ current }: { current: "gym" | "hyrox" }) {
  const { data: prep } = usePrep("hyrox");
  if (current === "gym" && !prep) return null;

  const tabs = [
    { key: "gym", label: "Palestra", href: PLAN_PATH },
    { key: "hyrox", label: "Hyrox", href: PREP_PATH },
  ] as const;

  return (
    <nav aria-label="Sezioni del piano" className="flex gap-6 border-b border-border/60">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={current === tab.key ? "page" : undefined}
          className={cn(
            "-mb-px flex h-11 items-center border-b-2 text-base font-semibold transition-colors",
            current === tab.key ? "border-foreground text-foreground" : "border-transparent text-muted-foreground"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
