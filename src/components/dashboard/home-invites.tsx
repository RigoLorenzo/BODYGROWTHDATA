"use client";

import { useEffect, useState } from "react";
import { isPushInviteSnoozed, shouldAskPush } from "@/components/notifications/push-client";
import { PushInvite } from "./push-invite";
import { WatchInvite } from "./watch-invite";

/**
 * In cima alla Home un invito alla volta, mai una pila: prima le notifiche
 * (attive di base, serve solo il tocco del permesso), poi l'orologio.
 */
export function HomeInvites({ hasDevice }: { hasDevice: boolean }) {
  // Deciso dopo il montaggio: permesso e scelte salvate esistono solo nel browser
  const [askPush, setAskPush] = useState<boolean | null>(null);
  useEffect(() => setAskPush(shouldAskPush() && !isPushInviteSnoozed()), []);

  if (askPush == null) return null;
  if (askPush) return <PushInvite onDone={() => setAskPush(false)} />;
  return hasDevice ? null : <WatchInvite />;
}
