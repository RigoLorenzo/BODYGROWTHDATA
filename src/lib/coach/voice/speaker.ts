"use client";

import { canSynthesize, speakWithDevice } from "./browser";

/**
 * Coda di lettura delle frasi del Coach: una dopo l'altra, con la frase
 * successiva già scaricata mentre si ascolta la precedente. Con il fornitore
 * cloud usa un solo elemento <audio>, sbloccato al primo tocco (iOS non
 * permette di far partire l'audio senza un gesto).
 */

/** 50 ms di silenzio: basta a sbloccare l'audio su iOS */
function silentWav(): string {
  const samples = 400;
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 16000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples * 2, true);
  let binary = "";
  new Uint8Array(buffer).forEach((b) => (binary += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(binary)}`;
}

interface Item {
  text: string;
  audio: Promise<Blob | null>;
}

export class Speaker {
  private queue: string[] = [];
  private running = false;
  private generation = 0;
  private audio: HTMLAudioElement | null = null;
  private current: { stop: () => void } | null = null;
  private idleWaiters: (() => void)[] = [];
  private cloud: boolean;

  constructor(cloud: boolean, private onSpeaking?: (speaking: boolean) => void) {
    this.cloud = cloud;
  }

  get available() {
    return this.cloud || canSynthesize();
  }

  /** Da chiamare dentro un tocco dell'utente */
  unlock() {
    if (this.cloud) {
      this.audio ??= new Audio();
      this.audio.src = silentWav();
      this.audio.play().catch(() => undefined);
    } else if (canSynthesize()) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
    }
  }

  enqueue(text: string) {
    if (!text.trim()) return;
    this.queue.push(text);
    if (!this.running) void this.run();
  }

  /** Interrompe la lettura e svuota la coda */
  stop() {
    this.generation++;
    this.queue = [];
    this.current?.stop();
    if (canSynthesize()) window.speechSynthesis.cancel();
    this.setIdle();
  }

  get busy() {
    return this.running;
  }

  /** Si risolve quando non c'è più niente da leggere */
  idle(): Promise<void> {
    return this.running ? new Promise((resolve) => this.idleWaiters.push(resolve)) : Promise.resolve();
  }

  private setIdle() {
    if (this.running) {
      this.running = false;
      this.onSpeaking?.(false);
    }
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    waiters.forEach((w) => w());
  }

  private async run() {
    const generation = this.generation;
    this.running = true;
    this.onSpeaking?.(true);
    let pending: Item | null = null;
    while (generation === this.generation) {
      const item: Item | null = pending ?? (this.queue.length ? this.prepare(this.queue.shift()!) : null);
      if (!item) break;
      // Scarica la frase dopo mentre questa suona
      pending = this.cloud && this.queue.length ? this.prepare(this.queue.shift()!) : null;
      await this.say(item, generation);
    }
    if (generation === this.generation) this.setIdle();
  }

  private prepare(text: string): Item {
    return { text, audio: this.cloud ? this.fetchAudio(text) : Promise.resolve(null) };
  }

  private async say(item: Item, generation: number) {
    if (this.cloud) {
      const blob = await item.audio;
      if (generation !== this.generation) return;
      if (blob) return this.play(blob);
      // Fornitore non disponibile o quota finita: si continua con la voce del telefono
      this.cloud = false;
    }
    if (canSynthesize() && generation === this.generation) await speakWithDevice(item.text);
  }

  private async fetchAudio(text: string): Promise<Blob | null> {
    try {
      const res = await fetch("/api/coach/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      return res.ok ? await res.blob() : null;
    } catch {
      return null;
    }
  }

  private play(blob: Blob): Promise<void> {
    const audio = (this.audio ??= new Audio());
    const url = URL.createObjectURL(blob);
    return new Promise<void>((resolve) => {
      const end = () => {
        audio.onended = audio.onerror = null;
        URL.revokeObjectURL(url);
        this.current = null;
        resolve();
      };
      this.current = {
        stop: () => {
          audio.pause();
          end();
        },
      };
      audio.onended = end;
      audio.onerror = end;
      audio.src = url;
      audio.play().catch(end);
    });
  }
}
