import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { loadPlanSheet } from "@/lib/plan-sheet";
import { PlanSheetView } from "@/components/plan-sheet/plan-sheet-view";
import { PrintButton } from "@/components/plan-sheet/print-button";
import { SaveSharedPlan } from "@/components/plan-sheet/save-shared-plan";

export const metadata = { title: "Piano condiviso", robots: { index: false, follow: false } };

interface Props {
  params: Promise<{ token: string }>;
}

/**
 * Piano ricevuto con un link: pagina pubblica di sola lettura. Mostra solo il
 * contenuto del piano; chi ha un account lo salva tra i suoi piani.
 */
export default async function SharedPlanPage({ params }: Props) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound();
  const [sheet, session] = await Promise.all([loadPlanSheet({ shareToken: token }), auth().catch(() => null)]);
  if (!sheet) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4 pb-safe pt-safe print:max-w-none print:p-0">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground print:hidden">Piano condiviso con te</p>
      <PlanSheetView sheet={sheet} />
      <div className="space-y-2 print:hidden">
        {session ? (
          <SaveSharedPlan token={token} />
        ) : (
          <div className="rounded-3xl bg-muted/60 p-5 text-sm">
            <p className="font-semibold">Vuoi seguirlo con BodyGrowth?</p>
            <p className="mt-1 text-muted-foreground">Accedi o registrati, poi riapri questo link e tocca &quot;Salva nei miei piani&quot;.</p>
            <div className="mt-3 flex gap-2">
              <Link href="/login" className="flex h-11 flex-1 items-center justify-center rounded-2xl bg-foreground text-sm font-semibold text-background">
                Accedi
              </Link>
              <Link href="/register" className="flex h-11 flex-1 items-center justify-center rounded-2xl border border-border text-sm font-semibold">
                Registrati
              </Link>
            </div>
          </div>
        )}
        <PrintButton />
      </div>
    </div>
  );
}
