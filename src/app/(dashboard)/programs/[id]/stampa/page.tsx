import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { auth } from "@/lib/auth";
import { loadPlanSheet } from "@/lib/plan-sheet";
import { PlanSheetView } from "@/components/plan-sheet/plan-sheet-view";
import { PrintButton } from "@/components/plan-sheet/print-button";

export const metadata = { title: "Stampa il piano" };

interface Props {
  params: Promise<{ id: string }>;
}

/** Il proprio piano pronto da stampare o salvare in PDF: il menu di stampa si apre da solo */
export default async function PrintPlanPage({ params }: Props) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session) redirect("/login");
  const sheet = await loadPlanSheet({ id, creatorId: session.user.id });
  if (!sheet) notFound();

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4 pb-8 print:max-w-none print:p-0">
      <Link
        href={`/programs/${id}`}
        className="-ml-2 flex h-10 w-fit items-center gap-1 rounded-full pl-1 pr-3 text-sm text-muted-foreground active:bg-muted print:hidden"
      >
        <ChevronLeft className="h-5 w-5" /> Piano
      </Link>
      <PlanSheetView sheet={sheet} />
      <PrintButton auto />
    </div>
  );
}
