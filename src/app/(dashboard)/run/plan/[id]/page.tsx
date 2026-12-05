import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { RUN_HOME } from "@/lib/routes";
import { PlannedRunDetail } from "@/components/run-plan/planned-run-detail";

export const metadata = { title: "Allenamento di corsa" };

export default async function PlannedRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invia?: string }>;
}) {
  const [{ id }, { invia }] = await Promise.all([params, searchParams]);
  return (
    <div className="container mx-auto max-w-xl space-y-5 px-4 pb-6 pt-3">
      <Link href={RUN_HOME} aria-label="Indietro" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-muted">
        <ChevronLeft className="h-5 w-5" />
      </Link>
      <PlannedRunDetail id={id} openSend={invia === "1"} />
    </div>
  );
}
