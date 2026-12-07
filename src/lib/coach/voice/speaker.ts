"use client";

import { canSynthesize, speakWithDevice } from "./browser";

/**
 * Coda di lettura delle frasi del Coach con la voce del telefono: una dopo
 * l'altra, interrompibile in ogni momento.
 */
export class Speaker {
  private queue: string[] = [];
  private running = false;
  private generation = 0;
  private idleWaiters: (() => void)[] = [];

  /** Da chiamare dentro un tocco dell'utente: iOS sblocca la voce solo con un gesto */
  unlock() {
    if (canSynthesize()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
  }

  enqueue(text: string) {
    if (!text.trim() || !canSynthesize()) return;
    this.queue.push(text);
    if (!this.running) void this.run();
  }

  /** Interrompe la lettura e svuota la coda */
  stop() {
    this.generation++;
    this.queue = [];
    if (canSynthesize()) window.speechSynthesis.cancel();
    this.setIdle();
  }

  /** Si risolve quando non c'è più niente da leggere */
  idle(): Promise<void> {
    return this.running ? new Promise((resolve) => this.idleWaiters.push(resolve)) : Promise.resolve();
  }

  private setIdle() {
    this.running = false;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    waiters.forEach((w) => w());
  }

  private async run() {
    const generation = this.generation;
    this.running = true;
    while (this.queue.length && generation === this.generation) {
      await speakWithDevice(this.queue.shift()!);
    }
    if (generation === this.generation) this.setIdle();
  }
}
