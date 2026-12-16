"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export interface TabOption<T extends string> {
  value: T;
  label: string;
  /** colore della linea sotto la scheda scelta (variante "underline"), es. "bg-rose-500" */
  accent?: string;
}

/**
 * Scheda scelta nell'URL (?tab=): la predefinita (la prima, o `defaultValue`)
 * non compare. `aliases`: vecchi nomi di schede rinominate, così i link
 * salvati funzionano.
 */
export function useUrlTab<T extends string>(
  tabs: readonly TabOption<T>[],
  aliases: Partial<Record<string, T>> = {},
  defaultValue?: T
) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get("tab");
  const requested = (raw && aliases[raw]) ?? raw;
  const fallback = defaultValue ?? tabs[0].value;
  const tab = tabs.find((t) => t.value === requested)?.value ?? fallback;

  const select = (value: T) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete("tab");
    else next.set("tab", value);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return [tab, select] as const;
}

/**
 * Schede scorrevoli. "pill" (base): pillole fissate in alto. "underline":
 * testo con una linea sotto la scelta, da mettere in una testata fissa.
 */
export function TabStrip<T extends string>({
  tabs,
  value,
  onChange,
  label,
  variant = "pill",
}: {
  tabs: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  variant?: "pill" | "underline";
}) {
  const active = useRef<HTMLButtonElement>(null);

  // La scheda scelta resta visibile nella barra scorrevole
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [value]);

  if (variant === "underline") {
    return (
      <div role="tablist" aria-label={label} className="-mx-4 flex gap-6 overflow-x-auto border-b border-border/60 px-4 [scrollbar-width:none]">
        {tabs.map((t) => {
          const selected = t.value === value;
          return (
            <button
              key={t.value}
              ref={selected ? active : undefined}
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(t.value)}
              className={cn(
                "relative flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-[15px] font-semibold transition-colors",
                selected ? "text-foreground" : "text-muted-foreground active:text-foreground"
              )}
            >
              {selected && <span className={cn("h-1.5 w-1.5 rounded-full", t.accent ?? "bg-foreground")} aria-hidden />}
              {t.label}
              <span
                className={cn(
                  "absolute inset-x-0 -bottom-px h-[3px] rounded-full transition-opacity",
                  t.accent ?? "bg-foreground",
                  selected ? "opacity-100" : "opacity-0"
                )}
                aria-hidden
              />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="sticky top-0 z-30 -mx-4 bg-background/95 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t.value}
            ref={t.value === value ? active : undefined}
            role="tab"
            aria-selected={t.value === value}
            onClick={() => onChange(t.value)}
            className={cn(
              "h-10 shrink-0 rounded-full px-4 text-sm font-medium transition-colors",
              t.value === value ? "bg-foreground text-background" : "bg-muted text-muted-foreground active:bg-muted/70"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
