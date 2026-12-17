"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal, Plus, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium outline-none data-[highlighted]:bg-muted";

interface MenuProps {
  onAddExercise: () => void;
  onAbandon: () => void;
}

/** Azioni secondarie della seduta: "Abbandona" non è più a un tocco dalla X */
export function SessionMenu({ onAddExercise, onAbandon }: MenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label="Altre azioni della seduta"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground touch-manipulation active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-52 rounded-xl border border-border bg-card p-1 shadow-lg"
        >
          <DropdownMenu.Item onSelect={onAddExercise} className={itemClass}>
            <Plus className="h-4 w-4" aria-hidden /> Aggiungi esercizio
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item onSelect={onAbandon} className={`${itemClass} text-destructive-strong`}>
            <Trash2 className="h-4 w-4" aria-hidden /> Abbandona seduta
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface AbandonProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doneSets: number;
  pending: boolean;
  onConfirm: () => void;
}

/** Conferma con il conto delle serie che si perdono: Esc e tocco fuori chiudono */
export function AbandonDialog({ open, onOpenChange, doneSets, pending, onConfirm }: AbandonProps) {
  const lost =
    doneSets === 0
      ? "Non hai ancora spuntato nessuna serie."
      : `Le ${doneSets} serie fatte verranno eliminate e non conteranno nei progressi.`;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[calc(100%-2rem)] rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Eliminare la seduta?</AlertDialogTitle>
          <AlertDialogDescription>
            {lost} Per uscire senza perdere nulla usa la freccia in alto a sinistra.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-12">Torna alla seduta</AlertDialogCancel>
          <Button variant="destructive" className="h-12" disabled={pending} onClick={onConfirm}>
            {pending ? "Eliminazione..." : "Elimina seduta"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
