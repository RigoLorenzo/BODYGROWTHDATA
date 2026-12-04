"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Loader2, Share } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";
import { KIND_INFO, NOTIFICATION_KINDS, type NotificationKind, type NotificationPrefs } from "@/lib/notifications/kinds";
import { currentSubscription, disablePush, enablePush, pushSupport, type PushSupport } from "./push-client";

interface Settings {
  configured: boolean;
  publicKey: string | null;
  prefs: NotificationPrefs;
  devices: number;
}

const KEY = ["notification-settings"];

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? "Operazione non riuscita");
  return body as T;
}

export function IosHint() {
  return (
    <div className="rounded-3xl bg-card p-5 ring-1 ring-border/60">
      <p className="font-semibold">Su iPhone serve l&apos;app nella schermata Home</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>
          In Safari tocca <Share className="inline h-4 w-4 align-text-bottom" aria-label="Condividi" />
        </li>
        <li>Scegli &quot;Aggiungi alla schermata Home&quot;</li>
        <li>Apri l&apos;app dall&apos;icona e torna qui</li>
      </ol>
    </div>
  );
}

/** Attivazione delle push su questo dispositivo e scelta dei tipi di avviso */
export function NotificationSettings() {
  const queryClient = useQueryClient();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);

  useEffect(() => {
    const value = pushSupport();
    setSupport(value);
    if (value === "supported") currentSubscription().then((s) => setSubscribed(!!s && Notification.permission === "granted"));
    else setSubscribed(false);
  }, []);

  const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => fetch("/api/notifications/settings").then(json<Settings>) });

  const toggleDevice = useMutation({
    mutationFn: async (on: boolean) => {
      if (on) await enablePush(data!.publicKey!);
      else await disablePush();
      return on;
    },
    onSuccess: (on) => {
      setSubscribed(on);
      queryClient.invalidateQueries({ queryKey: KEY });
      toast({ title: on ? "Notifiche attive su questo dispositivo" : "Notifiche disattivate su questo dispositivo" });
    },
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  const setPref = useMutation({
    mutationFn: (change: Partial<NotificationPrefs>) =>
      fetch("/api/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      }).then(json<{ prefs: NotificationPrefs }>),
    onMutate: async (change) => {
      const previous = queryClient.getQueryData<Settings>(KEY);
      if (previous) queryClient.setQueryData<Settings>(KEY, { ...previous, prefs: { ...previous.prefs, ...change } });
      return { previous };
    },
    onError: (e, _change, context) => {
      if (context?.previous) queryClient.setQueryData(KEY, context.previous);
      toast({ title: "Errore", description: e.message, variant: "destructive" });
    },
  });

  const test = useMutation({
    mutationFn: () => fetch("/api/notifications/test", { method: "POST" }).then(json<{ delivered: number }>),
    onSuccess: () => toast({ title: "Notifica di prova inviata" }),
    onError: (e) => toast({ title: "Errore", description: e.message, variant: "destructive" }),
  });

  if (isLoading || support == null || subscribed == null) {
    return <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" aria-label="Caricamento" />;
  }
  if (!data?.configured) {
    return <p className="rounded-3xl bg-muted/60 p-5 text-sm">Le notifiche non sono ancora disponibili.</p>;
  }

  return (
    <div className="space-y-5">
      {support === "ios-needs-install" && <IosHint />}
      {support === "unsupported" && (
        <p className="rounded-3xl bg-muted/60 p-5 text-sm">Questo browser non supporta le notifiche. Prova con Chrome, Edge, Firefox o Safari aggiornati.</p>
      )}

      {support === "supported" && (
        <div className="flex items-center gap-4 rounded-3xl bg-card p-5 ring-1 ring-border/60">
          <BellRing className="h-6 w-6 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Notifiche su questo dispositivo</p>
            <p className="text-sm text-muted-foreground">
              {subscribed ? "Attive" : "Disattivate"}
              {data.devices > (subscribed ? 1 : 0) ? ` · attive anche su altri ${data.devices - (subscribed ? 1 : 0)} dispositivi` : ""}
            </p>
          </div>
          {toggleDevice.isPending ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-label="Attendi" />
          ) : (
            <Switch checked={subscribed} onCheckedChange={(on) => toggleDevice.mutate(on)} aria-label="Notifiche su questo dispositivo" />
          )}
        </div>
      )}

      <section aria-label="Tipi di notifica" className="divide-y divide-border/60 overflow-hidden rounded-3xl bg-card ring-1 ring-border/60">
        {NOTIFICATION_KINDS.map((kind: NotificationKind) => (
          <label key={kind} className="flex cursor-pointer items-start gap-4 p-4">
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{KIND_INFO[kind].title}</span>
              <span className="block text-sm text-muted-foreground">{KIND_INFO[kind].description}</span>
            </span>
            <Switch checked={data.prefs[kind]} onCheckedChange={(on) => setPref.mutate({ [kind]: on })} aria-label={KIND_INFO[kind].title} />
          </label>
        ))}
      </section>

      {subscribed && (
        <button
          type="button"
          onClick={() => test.mutate()}
          disabled={test.isPending}
          className="flex min-h-12 w-full items-center justify-center rounded-2xl text-sm font-semibold text-muted-foreground active:bg-muted disabled:opacity-50"
        >
          Invia una notifica di prova
        </button>
      )}
    </div>
  );
}
