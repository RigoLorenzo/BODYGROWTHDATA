"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, X } from "lucide-react";
import type { useCoachChat } from "@/hooks/use-coach-chat";
import { useCoachVoice, VoiceError, type Listening } from "@/hooks/use-coach-voice";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { nextChunks, speakable } from "@/lib/coach/voice/speech-text";
import { Speaker } from "@/lib/coach/voice/speaker";
import { cn } from "@/lib/utils";

type Chat = ReturnType<typeof useCoachChat>;
type Voice = ReturnType<typeof useCoachVoice>;
type Phase = "listening" | "thinking" | "speaking" | "paused";

/** Dopo due ascolti a vuoto si mette in pausa: niente microfono aperto all'infinito */
const MAX_EMPTY_LISTENS = 2;

interface Turn {
  index: number;
  spoken: number;
  finished: boolean;
  /** Voce interrotta mentre la risposta arrivava: si aspetta la fine in silenzio */
  muted: boolean;
}

const STATUS: Record<Phase, string> = {
  listening: "Ti ascolto…",
  thinking: "Ci penso…",
  speaking: "Tocca per interrompere",
  paused: "Tocca per parlare",
};

/**
 * Conversazione a voce con il Coach, come una telefonata: ascolta, invia,
 * legge la risposta frase per frase mentre arriva e poi torna ad ascoltare.
 * Un tocco interrompe la voce o chiude il messaggio; i messaggi restano
 * nella chat scritta.
 */
export function VoiceMode({ chat, voice, onClose }: { chat: Chat; voice: Voice; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("paused");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const speaker = useRef<Speaker | null>(null);
  const listening = useRef<Listening | null>(null);
  const turn = useRef<Turn | null>(null);
  const open = useRef(true);
  const empties = useRef(0);
  const chatRef = useRef(chat);
  chatRef.current = chat;
  useWakeLock(true);

  speaker.current ??= new Speaker(voice.cloudTts);

  const startListening = useCallback(async () => {
    if (!open.current || chatRef.current.streaming) return;
    speaker.current?.stop();
    setNotice(null);
    setHeard("");
    setPhase("listening");
    const session = voice.listen({ onLevel: setLevel, onPartial: setHeard, onCaptured: () => setPhase("thinking") });
    listening.current = session;
    let text = "";
    try {
      text = (await session.result).trim();
    } catch (error) {
      if (!open.current) return;
      setNotice(error instanceof VoiceError ? error.message : "Non ho capito. Riprova.");
      setPhase("paused");
      return;
    } finally {
      if (listening.current === session) listening.current = null;
      setLevel(0);
    }
    if (!open.current) return;
    if (!text) {
      empties.current += 1;
      if (empties.current >= MAX_EMPTY_LISTENS) {
        empties.current = 0;
        setPhase("paused");
      } else void startListening();
      return;
    }
    empties.current = 0;
    setHeard(text);
    setPhase("thinking");
    turn.current = { index: chatRef.current.messages.length + 1, spoken: 0, finished: false, muted: false };
    void chatRef.current.send(text);
  }, [voice]);

  // Primo ascolto subito: la modalità si apre con un tocco, quindi l'audio è sbloccato
  useEffect(() => {
    open.current = true;
    speaker.current?.unlock();
    void startListening();
    return () => {
      open.current = false;
      listening.current?.cancel();
      speaker.current?.stop();
    };
  }, [startListening]);

  // La risposta si legge mentre arriva, una frase completa alla volta
  useEffect(() => {
    const current = turn.current;
    if (!current || current.finished) return;
    const message = chat.messages[current.index];
    if (chat.error && !chat.streaming) {
      turn.current = null;
      setNotice(chat.error);
      setPhase("paused");
      return;
    }
    if (!message || message.role !== "assistant") return;
    const final = !chat.streaming;
    const { chunks, spoken } = nextChunks(speakable(message.text), current.spoken, final);
    current.spoken = spoken;
    if (voice.canSpeak && chunks.length && !current.muted) {
      chunks.forEach((c) => speaker.current?.enqueue(c));
      setPhase("speaking");
    }
    if (!final) return;
    current.finished = true;
    const needsScreen = Boolean(message.questions?.length) || message.proposalIds.length > 0;
    void (speaker.current?.idle() ?? Promise.resolve()).then(() => {
      if (!open.current || turn.current !== current) return;
      turn.current = null;
      if (needsScreen) {
        setNotice("Il Coach ti ha lasciato una scelta sullo schermo: chiudi la voce per rispondere.");
        setPhase("paused");
      } else void startListening();
    });
  }, [chat.messages, chat.streaming, chat.error, voice.canSpeak, startListening]);

  const tap = () => {
    if (phase === "listening") listening.current?.stop();
    else if (phase === "speaking") {
      speaker.current?.stop();
      turn.current = null;
      void startListening();
    } else if (phase === "paused") {
      speaker.current?.unlock();
      void startListening();
    }
  };

  const assistant = turn.current ? chat.messages[turn.current.index] : null;
  const reply = assistant?.role === "assistant" ? speakable(assistant.text) : "";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">Coach · voce</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi la voce"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-muted active:scale-95"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8">
        <button
          type="button"
          onClick={tap}
          disabled={phase === "thinking"}
          aria-label={STATUS[phase]}
          className="relative flex h-44 w-44 items-center justify-center rounded-full"
        >
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 rounded-full bg-primary/15 transition-transform duration-100",
              phase === "speaking" && "animate-pulse"
            )}
            style={{ transform: `scale(${1 + level * 0.35})` }}
          />
          <span
            aria-hidden
            className={cn(
              "relative flex h-28 w-28 items-center justify-center rounded-full text-primary-foreground shadow-lg",
              phase === "paused" ? "bg-muted-foreground" : "bg-primary"
            )}
          >
            {phase === "thinking" ? (
              <Loader2 className="h-10 w-10 animate-spin" />
            ) : phase === "speaking" ? (
              <Square className="h-9 w-9 fill-current" />
            ) : (
              <Mic className="h-10 w-10" />
            )}
          </span>
        </button>
        <p className="text-lg font-semibold" aria-live="polite">
          {STATUS[phase]}
        </p>
        {notice && <p className="max-w-sm text-center text-sm text-muted-foreground">{notice}</p>}
        <p className="max-w-xs text-center text-xs text-muted-foreground/80">
          L&apos;audio serve solo a trascrivere: non viene salvato. Nella chat resta il testo.
        </p>
      </div>

      <div className="max-h-[30dvh] space-y-3 overflow-y-auto text-[15px]">
        {heard && <p className="text-right text-muted-foreground">{heard}</p>}
        {reply && <p className="whitespace-pre-line">{reply}</p>}
        {phase === "listening" && (
          <button
            type="button"
            onClick={() => listening.current?.stop()}
            className="mx-auto block min-h-11 rounded-full border border-border px-5 text-sm font-medium active:bg-muted"
          >
            Ho finito di parlare
          </button>
        )}
      </div>
    </div>
  );
}
