"use client";

import { useEffect } from "react";

const NON_TEXT_INPUTS = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"]);

/** Campo che apre la tastiera sul telefono */
export function opensKeyboard(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/** Sotto questa frazione dell'altezza piena, la tastiera è aperta */
const KEYBOARD_RATIO = 0.8;

/**
 * Con la tastiera aperta (telefono) segna `<html data-keyboard="open">`: il CSS
 * nasconde la barra in basso e aggancia le barre che le stavano sopra al bordo
 * della parte visibile (`--vv-top` + `--vv-height`), subito sopra la tastiera.
 * Su iOS la pagina non si accorcia e scorre sotto la tastiera: senza questo
 * la barra resta sospesa a metà schermo. Serve un campo di
 * testo attivo e, dove c'è visualViewport, uno schermo visibilmente ridotto:
 * su Android il tasto Indietro chiude la tastiera lasciando il campo attivo.
 */
export function useKeyboardFlag() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    // Altezza piena per orientamento: su Android anche innerHeight si riduce con la tastiera
    const fullHeight = { portrait: 0, landscape: 0 };
    const orientation = () => (window.innerWidth > window.innerHeight ? "landscape" : "portrait");

    // iOS non rimpicciolisce il layout: le barre agganciate seguono la parte visibile
    let frame = 0;
    const track = () => {
      if (!vv || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty("--vv-top", `${vv.offsetTop}px`);
        root.style.setProperty("--vv-height", `${vv.height}px`);
      });
    };

    const sync = () => {
      track();
      let shrunk = true;
      if (vv) {
        const key = orientation();
        fullHeight[key] = Math.max(fullHeight[key], vv.height);
        shrunk = vv.height < fullHeight[key] * KEYBOARD_RATIO;
      }
      if (shrunk && opensKeyboard(document.activeElement)) root.dataset.keyboard = "open";
      else delete root.dataset.keyboard;
    };
    // focusout arriva prima che il fuoco passi al campo successivo; la tastiera si apre dopo il focus
    const later = () => setTimeout(sync, 300);
    document.addEventListener("focusin", later);
    document.addEventListener("focusout", later);
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", track);
    sync();
    return () => {
      document.removeEventListener("focusin", later);
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", track);
      cancelAnimationFrame(frame);
      delete root.dataset.keyboard;
    };
  }, []);
}
