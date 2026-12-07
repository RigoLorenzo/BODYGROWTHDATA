"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { primaryActionClass } from "@/components/ui/primary-action";

/** Copia il piano condiviso tra i propri piani (non lo attiva) */
export function SaveSharedPlan({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/shared-plans/${encodeURIComponent(token)}/copy`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? "Non riuscito");
      router.push(`/programs/${body.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Non riuscito");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 print:hidden">
      <button type="button" onClick={save} disabled={busy} className={primaryActionClass("brand")}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Salva nei miei piani
      </button>
      {error && <p role="alert" className="text-sm text-destructive-strong">{error}</p>}
    </div>
  );
}
