"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackAppOpened } from "@/lib/events/track";
import { cn } from "@/lib/utils";

/** Durante la seduta lo schermo è tutto per l'allenamento: niente spazio per la barra laterale */
export const isFocusPath = (pathname: string) => pathname.startsWith("/workout/active");

/** Contenitore dell'app: lascia spazio alla navigazione, tranne in modalità concentrazione */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const focus = isFocusPath(usePathname());
  // Una volta al giorno per dispositivo: quante persone tornano e se usano la PWA installata
  useEffect(trackAppOpened, []);
  return (
    <div
      className={cn(
        "min-h-screen bg-background pt-safe pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0",
        focus ? "md:pl-0" : "md:pl-64"
      )}
    >
      {children}
    </div>
  );
}
