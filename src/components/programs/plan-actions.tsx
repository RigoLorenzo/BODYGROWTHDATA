"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Copy, FileUp, Library, Link2Off, Loader2, MoreHorizontal, Printer, Share2, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { PLAN_IMPORT_PATH } from "@/lib/routes";
import { cn } from "@/lib/utils";

interface ActionItem {
  icon: LucideIcon;
  title: string;
  text: string;
  /** Link di navigazione oppure azione */
  href?: string;
  onSelect?: () => void;
  busy?: boolean;
  danger?: boolean;
}

function ActionRow({ icon: Icon, title, text, href, onSelect, busy, danger }: ActionItem) {
  const body = (
    <>
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted", danger && "text-destructive-strong")}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className={cn("block text-sm font-semibold leading-tight", danger && "text-destructive-strong")}>{title}</span>
        <span className="block text-xs text-muted-foreground">{text}</span>
      </span>
      {href && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  );
  const className = "flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 py-2 active:bg-muted disabled:opacity-50";
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onSelect} disabled={busy} className={className}>
      {body}
    </button>
  );
}

function Group({ title, items }: { title: string; items: ActionItem[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      {items.map((item) => (
        <ActionRow key={item.title} {...item} />
      ))}
    </div>
  );
}

/** Condivisione: link di sola lettura (revocabile), aperto col foglio di condivisione o copiato */
function useShareLink(programId: string, initial: string | null) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(initial);

  const share = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${programId}/share`, { method: "POST" });
      if (!res.ok) throw new Error("Link non creato");
      return (await res.json()) as { token: string; path: string };
    },
    onSuccess: async ({ token: created, path }) => {
      setToken(created);
      queryClient.invalidateQueries({ queryKey: ["programs", programId] });
      const url = `${window.location.origin}${path}`;
      try {
        if (navigator.share) await navigator.share({ title: "Il mio piano di allenamento", url });
        else {
          await navigator.clipboard.writeText(url);
          toast({ title: "Link copiato", description: "Chi lo apre vede il piano e può salvarlo." });
        }
      } catch {
        // condivisione annullata dall'utente
      }
    },
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  const revoke = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${programId}/share`, { method: "DELETE" });
      if (!res.ok) throw new Error("Non riuscito");
    },
    onSuccess: () => {
      setToken(null);
      queryClient.invalidateQueries({ queryKey: ["programs", programId] });
      toast({ title: "Link disattivato", description: "Chi lo aveva non vede più il piano." });
    },
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  return { token, share, revoke };
}

/**
 * Tutte le azioni secondarie del piano in un menu solo, raggruppate e
 * spiegate: in pagina restano solo "Modifica" (e "Rendi attivo").
 */
export function PlanActions({
  programId,
  shareToken,
  showLibrary,
}: {
  programId: string;
  shareToken: string | null;
  /** Nella sezione Piano: anche "Carica" e "Tutti i piani" */
  showLibrary: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { token, share, revoke } = useShareLink(programId, shareToken);

  const duplicate = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/programs/${programId}/duplicate`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      return (await res.json()) as { id: string; name: string };
    },
    onSuccess: (copy) => {
      queryClient.invalidateQueries({ queryKey: ["programs"] });
      toast({ title: "Piano duplicato", description: copy.name });
      router.push(`/programs/${copy.id}/edit`);
    },
    onError: () => toast({ title: "Errore", description: "Impossibile duplicare il piano", variant: "destructive" }),
  });

  const close = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const shareItems: ActionItem[] = [
    {
      icon: Share2,
      title: token ? "Condividi il link" : "Condividi",
      text: "Un link di sola lettura: chi lo apre vede il piano e può salvarlo.",
      onSelect: close(() => share.mutate()),
      busy: share.isPending,
    },
    { icon: Printer, title: "Stampa o salva in PDF", text: "Una scheda pulita da portare in palestra.", href: `/programs/${programId}/stampa` },
    ...(token
      ? [
          {
            icon: Link2Off,
            title: "Disattiva il link",
            text: "Chi aveva il link non vedrà più il piano.",
            onSelect: close(() => revoke.mutate()),
            busy: revoke.isPending,
            danger: true,
          },
        ]
      : []),
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Altre azioni del piano"
        aria-haspopup="dialog"
        className="flex h-10 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-medium active:scale-95"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden /> Opzioni
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-sm gap-4 overflow-y-auto rounded-3xl p-4">
          <div className="px-2 pr-8">
            <DialogTitle className="font-display text-2xl font-bold uppercase tracking-wide">Opzioni del piano</DialogTitle>
            <DialogDescription className="text-xs">Per modificare esercizi e giorni usa &quot;Modifica piano&quot;.</DialogDescription>
          </div>
          <Group
            title="Varianti"
            items={[
              {
                icon: Copy,
                title: "Duplica",
                text: "Una copia da modificare, per provare una variante senza toccare questo piano.",
                onSelect: close(() => duplicate.mutate()),
                busy: duplicate.isPending,
              },
            ]}
          />
          <Group title="Condividi" items={shareItems} />
          {showLibrary && (
            <Group
              title="Altri piani"
              items={[
                { icon: FileUp, title: "Carica un piano", text: "Da PDF, Excel o una foto della scheda.", href: PLAN_IMPORT_PATH },
                { icon: Library, title: "Tutti i piani", text: "Scegli, crea o attiva un altro piano.", href: "/programs" },
              ]}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
