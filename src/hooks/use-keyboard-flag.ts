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

/**
 * Con la tastiera aperta (telefono) segna `<html data-keyboard="open">`: il CSS
 * nasconde la barra in basso e aggancia al bordo le barre che le stavano sopra,
 * così non restano sospese a metà schermo sopra la tastiera.
 */
export function useKeyboardFlag() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const sync = () => {
      if (opensKeyboard(document.activeElement)) root.dataset.keyboard = "open";
      else delete root.dataset.keyboard;
    };
    // focusout arriva prima che il fuoco passi al campo successivo
    const onFocusOut = () => setTimeout(sync, 50);
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", onFocusOut);
      delete root.dataset.keyboard;
    };
  }, []);
}
