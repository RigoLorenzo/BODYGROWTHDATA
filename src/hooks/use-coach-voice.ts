"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { canRecognize, canSynthesize, recognizeOnce } from "@/lib/coach/voice/browser";
import { canRecord, VoiceRecorder } from "@/lib/coach/voice/recorder";

export interface Listening {
  result: Promise<string>;
  /** Chiude e invia quanto detto */
  stop: () => void;
  /** Chiude senza inviare */
  cancel: () => void;
}

interface ListenOptions {
  onLevel?: (level: number) => void;
  onPartial?: (text: string) => void;
  silenceMs?: number;
  /** La registrazione è chiusa: da qui parte la trascrizione */
  onCaptured?: () => void;
}

/** Errore da mostrare così com'è (quota finita, microfono negato) */
export class VoiceError extends Error {}

async function transcribeOnServer(blob: Blob, seconds: number): Promise<string> {
  const form = new FormData();
  form.append("audio", blob);
  form.append("seconds", String(seconds));
  const res = await fetch("/api/coach/voice/transcribe", { method: "POST", body: form });
  const body = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
  if (!res.ok) throw new VoiceError(body?.error ?? "Non sono riuscito a capire l'audio. Riprova.");
  return body?.text ?? "";
}

const micError = (error: unknown) =>
  error instanceof VoiceError
    ? error
    : new VoiceError("Non riesco a usare il microfono. Controlla il permesso nelle impostazioni del telefono.");

/**
 * Voce del Coach: ascolta (registrazione + trascrizione sul server, oppure il
 * riconoscimento del telefono) e dice se si può leggere la risposta.
 */
export function useCoachVoice() {
  const config = useQuery<{ stt: boolean; tts: boolean }>({
    queryKey: ["coach", "voice"],
    queryFn: async () => {
      const res = await fetch("/api/coach/voice");
      if (!res.ok) throw new Error("voice");
      return res.json();
    },
    staleTime: 5 * 60_000,
  });

  const cloudStt = Boolean(config.data?.stt) && canRecord();
  const cloudTts = Boolean(config.data?.tts);
  const canListen = config.isSuccess && (cloudStt || canRecognize());
  const canSpeak = config.isSuccess && (cloudTts || canSynthesize());

  const listen = useCallback(
    ({ onLevel, onPartial, silenceMs, onCaptured }: ListenOptions = {}): Listening => {
      if (cloudStt) {
        const recorder = new VoiceRecorder();
        const result = recorder
          .record({ onLevel, silenceMs })
          .catch((error: unknown) => Promise.reject(micError(error)))
          .then((recording) => {
            onCaptured?.();
            return recording ? transcribeOnServer(recording.blob, recording.seconds) : "";
          });
        return { result, stop: () => recorder.stop(), cancel: () => recorder.cancel() };
      }
      const session = recognizeOnce(onPartial);
      return { result: session.result.catch((error: unknown) => Promise.reject(micError(error))), stop: session.stop, cancel: session.cancel };
    },
    [cloudStt]
  );

  return useMemo(() => ({ canListen, canSpeak, cloudTts, listen }), [canListen, canSpeak, cloudTts, listen]);
}
