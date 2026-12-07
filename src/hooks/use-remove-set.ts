"use client";

import { useCallback } from "react";
import { useSessionStore } from "@/store/session-store";
import { toast } from "@/hooks/use-toast";

/** Quanto resta disponibile "Annulla" dopo l'eliminazione di una serie */
const UNDO_MS = 6000;

/**
 * Elimina una serie della seduta e propone "Annulla": un tocco sbagliato
 * con le mani sudate non costa una serie.
 */
export function useRemoveSetWithUndo() {
  const removeSet = useSessionStore((s) => s.removeSet);
  const insertSet = useSessionStore((s) => s.insertSet);

  return useCallback(
    (exerciseId: string, index: number) => {
      const exercise = useSessionStore.getState().activeSession?.exercises.find((e) => e.id === exerciseId);
      const removed = exercise?.sets[index];
      if (!removed) return;
      removeSet(exerciseId, index);
      toast({
        title: `Serie ${index + 1} eliminata`,
        duration: UNDO_MS,
        action: { label: "Annulla", onClick: () => insertSet(exerciseId, index, removed) },
      });
    },
    [removeSet, insertSet]
  );
}
