import { Skeleton } from "@/components/ui/skeleton";

/** Seduta in apertura: intestazione e lista degli esercizi, senza la pagina generica */
export default function ActiveWorkoutLoading() {
  return (
    <div aria-busy="true" className="mx-auto max-w-2xl">
      <span role="status" className="sr-only">
        Apertura dell&apos;allenamento…
      </span>
      <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
        <Skeleton className="h-9 w-9 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
        <Skeleton className="h-11 w-16 rounded-xl" />
      </div>
      <div className="space-y-3 p-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
