"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { canRecognize, canSynthesize, recognizeOnce } from "@/lib/coach/voice/browser";

export interface Listening {
  result: Promise<string>;
  /** Chiude e invia quanto detto */
  stop: () => void;
  /** Chiude senza inviare */
  cancel: () => void;
}

interface ListenOptions {
  onPartial?: (text: string) => void;
}

/** Errore da mostrare così com'è (microfono negato) */
export class VoiceError extends Error {}

const micError = () => new VoiceError("Non riesco a usare il microfono. Controlla il permesso nelle impostazioni del telefono.");

/**
 * Voce del Coach con il riconoscimento e la voce del telefono (Web Speech):
 * gratis, senza fornitori esterni a pagamento. Se il telefono non li offre,
 * i pulsanti della voce non compaiono.
 */
export function useCoachVoice() {
  // Si legge dopo il montaggio: sul server window non esiste
  const [support, setSupport] = useState({ canListen: false, canSpeak: false });
  useEffect(() => setSupport({ canListen: canRecognize(), canSpeak: canSynthesize() }), []);

  const listen = useCallback(({ onPartial }: ListenOptions = {}): Listening => {
    const session = recognizeOnce(onPartial);
    return { result: session.result.catch(() => Promise.reject(micError())), stop: session.stop, cancel: session.cancel };
  }, []);

  return useMemo(() => ({ ...support, listen }), [support, listen]);
}
