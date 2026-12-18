"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import type { Lead } from "@/types";

import { LeadForm } from "./LeadForm";

export function LeadEditorSheet({ lead, hasQuotes = false }: { lead?: Lead; hasQuotes?: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const guard = useRef({ dirty: false, pending: false });
  const closeButton = useRef<HTMLButtonElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (confirm) {
      keepEditing.current?.focus();
    } else if (previousFocus.current) {
      const target = previousFocus.current;
      previousFocus.current = null;
      (target.isConnected && !target.matches(":disabled") ? target : closeButton.current)?.focus();
    }
  }, [confirm]);

  function close() {
    previousFocus.current = null;
    setOpen(false);
    setConfirm(false);
  }

  function requestClose() {
    if (guard.current.pending) return;
    if (!guard.current.dirty) {
      close();
    } else if (!confirm) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirm(true);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (next) {
        guard.current = { dirty: false, pending: false };
        setOpen(true);
      } else {
        requestClose();
      }
    }}>
      <SheetTrigger asChild>
        {lead
          ? <Button variant="outline">Editar oportunidad</Button>
          : <Button><Plus size={18} aria-hidden="true" /> Nueva oportunidad</Button>}
      </SheetTrigger>
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (confirm) setConfirm(false);
          else requestClose();
        }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
          <div>
            <SheetTitle>{lead ? "Editar oportunidad" : "Nueva oportunidad"}</SheetTitle>
            <SheetDescription className="mt-1">
              {lead?.estado === "cerrado" ? "Actualiza los datos de contacto." : "Datos del cliente, oportunidad y planificación."}
            </SheetDescription>
          </div>
          <Button ref={closeButton} variant="outline" size="sm" className="size-9 shrink-0 p-0"
            onClick={requestClose} aria-label="Cerrar editor">
            <X size={18} aria-hidden="true" />
          </Button>
        </header>
        {confirm && (
          <div className="mx-4 mb-3 shrink-0 rounded-lg border border-border bg-surface-muted p-3 sm:mx-6"
            role="group" aria-label="Confirmación de descarte">
            <p className="text-sm font-semibold">¿Descartar los cambios sin guardar?</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button ref={keepEditing} size="sm" variant="outline" onClick={() => setConfirm(false)}>Seguir editando</Button>
              <Button size="sm" variant="danger" onClick={close}>Descartar cambios</Button>
            </div>
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col" inert={confirm}>
          <LeadForm lead={lead} hasQuotes={hasQuotes} onSuccess={close} onCancel={requestClose}
            onGuardChange={(patch) => { guard.current = { ...guard.current, ...patch }; }} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
