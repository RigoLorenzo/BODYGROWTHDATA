"use client";

import { RECORDING_BITRATE } from "./config";

/**
 * Registra un messaggio vocale e si ferma da solo quando smetti di parlare.
 * Il livello del microfono si misura con un AnalyserNode: prima si stima il
 * rumore di fondo, poi la voce è ciò che lo supera con margine.
 */

export interface Recording {
  blob: Blob;
  seconds: number;
}

interface Options {
  /** Silenzio dopo la voce che chiude il messaggio */
  silenceMs?: number;
  /** Se non parli entro questo tempo, la registrazione si chiude vuota */
  noSpeechMs?: number;
  maxMs?: number;
  /** Livello 0..1 per l'animazione */
  onLevel?: (level: number) => void;
}

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/aac"];
const TICK_MS = 80;
const CALIBRATION_MS = 320;

export const canRecord = () =>
  typeof window !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";

const pickMime = () => MIME_TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";

export class VoiceRecorder {
  private stopRequested = false;
  private cancelled = false;
  private finish: (() => void) | null = null;

  /** Chiude adesso e invia quanto detto finora */
  stop() {
    this.stopRequested = true;
    this.finish?.();
  }

  /** Chiude e butta via l'audio */
  cancel() {
    this.cancelled = true;
    this.stop();
  }

  /** null se non hai detto niente (o se è stata annullata) */
  async record({ silenceMs = 1300, noSpeechMs = 8000, maxMs = 90_000, onLevel }: Options = {}): Promise<Recording | null> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const mimeType = pickMime();
    const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: RECORDING_BITRATE });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);

    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const context = new AudioCtx();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const started = Date.now();
    let floor = 0;
    let floorSamples = 0;
    let voiceSince = 0;
    let spoke = false;
    let lastVoice = 0;

    const done = new Promise<void>((resolve) => {
      this.finish = resolve;
      if (this.stopRequested) resolve();
    });

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const s of samples) sum += s * s;
      const rms = Math.sqrt(sum / samples.length);
      const now = Date.now();
      const elapsed = now - started;
      onLevel?.(Math.min(1, rms * 12));

      if (elapsed < CALIBRATION_MS) {
        floor = (floor * floorSamples + rms) / ++floorSamples;
        return;
      }
      const threshold = Math.max(0.015, floor * 2.5);
      if (rms > threshold) {
        voiceSince ||= now;
        if (now - voiceSince > 160) spoke = true;
        lastVoice = now;
      } else {
        voiceSince = 0;
      }
      const silentTooLong = spoke && now - lastVoice > silenceMs;
      const nobodySpoke = !spoke && elapsed > noSpeechMs;
      if (silentTooLong || nobodySpoke || elapsed > maxMs) this.finish?.();
    }, TICK_MS);

    recorder.start(250);
    await done;
    clearInterval(timer);
    onLevel?.(0);

    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    context.close().catch(() => undefined);

    if (this.cancelled || (!spoke && !this.stopRequested)) return null;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
    return blob.size > 0 ? { blob, seconds: Math.round((Date.now() - started) / 1000) } : null;
  }
}
