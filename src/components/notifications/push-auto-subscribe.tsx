"use client";

import { useEffect } from "react";
import { subscribeIfGranted } from "./push-client";

/** Permesso già dato su questo dispositivo: notifiche attive senza chiedere di nuovo */
export function PushAutoSubscribe() {
  useEffect(() => {
    subscribeIfGranted().catch(() => undefined);
  }, []);
  return null;
}
