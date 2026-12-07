"use client";

/**
 * Riconoscimento e voce del telefono (Web Speech): gratis, senza chiavi.
 * Usati quando sul server non c'è il fornitore cloud.
 */

interface RecognitionResultList {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

const recognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const canRecognize = () => recognitionCtor() != null;
export const canSynthesize = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Ascolta una frase e restituisce il testo. `stop()` chiude subito */
export function recognizeOnce(onPartial?: (text: string) => void): { result: Promise<string>; stop: () => void; cancel: () => void } {
  const Ctor = recognitionCtor();
  if (!Ctor) return { result: Promise.resolve(""), stop: () => undefined, cancel: () => undefined };
  const recognition = new Ctor();
  recognition.lang = "it-IT";
  recognition.interimResults = true;
  recognition.continuous = false;
  let finalText = "";
  let partial = "";
  let cancelled = false;

  const result = new Promise<string>((resolve, reject) => {
    recognition.onresult = (e) => {
      partial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else partial += r[0].transcript;
      }
      onPartial?.((finalText + partial).trim());
    };
    recognition.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") reject(new Error("microfono"));
    };
    recognition.onend = () => resolve(cancelled ? "" : (finalText || partial).trim());
  });
  recognition.start();
  return {
    result,
    stop: () => recognition.stop(),
    cancel: () => {
      cancelled = true;
      recognition.abort();
    },
  };
}

/** La voce italiana migliore disponibile sul telefono */
function italianVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("it"));
  const score = (v: SpeechSynthesisVoice) =>
    (/(premium|enhanced|natural|neural)/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Legge un testo con la voce del telefono; si risolve a fine lettura */
export function speakWithDevice(text: string): Promise<void> {
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "it-IT";
    const voice = italianVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}
