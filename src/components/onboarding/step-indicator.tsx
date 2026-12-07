import { cn } from "@/lib/utils";
import type { StepPosition } from "@/lib/onboarding-steps";

/** "Passo 2 di 4" con un trattino per passo: dice quanto manca alla fine del benvenuto */
export function StepIndicator({ current, total, className }: StepPosition & { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn("h-1 w-6 rounded-full", i < current ? "bg-foreground" : "bg-muted")} />
        ))}
      </div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Passo {current} di {total}
      </p>
    </div>
  );
}
