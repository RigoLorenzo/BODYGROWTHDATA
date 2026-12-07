"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Durante la seduta lo schermo è tutto per l'allenamento: niente spazio per la barra laterale */
export const isFocusPath = (pathname: string) => pathname.startsWith("/workout/active");

/** Contenitore dell'app: lascia spazio alla navigazione, tranne in modalità concentrazione */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const focus = isFocusPath(usePathname());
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
