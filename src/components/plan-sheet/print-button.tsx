"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

/** Stampa o salva come PDF (dal menu di stampa del telefono o del computer) */
export function PrintButton({ auto = false }: { auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => window.print(), 400);
    return () => clearTimeout(timer);
  }, [auto]);
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border text-sm font-semibold active:scale-[0.98] print:hidden"
    >
      <Printer className="h-4 w-4" aria-hidden /> Stampa o salva PDF
    </button>
  );
}
