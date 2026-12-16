import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { SportSettings } from "@/components/sports/sport-settings";

export const metadata = { title: "I tuoi sport" };

export default async function SportsPage() {
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");

  return (
    <div className="container mx-auto max-w-xl space-y-4 px-4 pb-6 pt-3">
      <div className="flex items-center gap-1">
        <Link
          href="/profile/settings"
          aria-label="Torna alle impostazioni"
          className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-muted"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-3xl font-bold uppercase tracking-wide">I tuoi sport</h1>
      </div>
      <SportSettings />
    </div>
  );
}
