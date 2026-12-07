import { Skeleton } from "@/components/ui/skeleton";

/**
 * Pagina in caricamento: titolo, card principale e due card, nella stessa
 * colonna delle pagine. Compare subito al tocco su un link, mentre il server
 * prepara la pagina.
 */
export function PageSkeleton() {
  return (
    <div aria-busy="true" className="container mx-auto max-w-xl space-y-5 px-4 pb-6 pt-3">
      <span role="status" className="sr-only">
        Caricamento…
      </span>
      <div className="space-y-2 pt-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-44" />
      </div>
      <Skeleton className="h-64 rounded-3xl" />
      <Skeleton className="h-36 rounded-3xl" />
      <Skeleton className="h-36 rounded-3xl" />
    </div>
  );
}
