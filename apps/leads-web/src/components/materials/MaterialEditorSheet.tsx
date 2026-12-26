"use client";

import { Pencil, Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";

import { getMaterialById } from "@/app/actions/materials";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import type { Material } from "@/types";

import { MaterialForm } from "./MaterialForm";

type Selection = Pick<Material, "id" | "nombre">;
type FormProps = Omit<ComponentProps<typeof MaterialForm>, "material">;

function EditMaterialForm({ materialId, ...form }: FormProps & { materialId: string }) {
  const [material, setMaterial] = useState<Material | null | undefined>();

  useEffect(() => {
    let cancelled = false;
    getMaterialById(materialId).then((result) => {
      if (!cancelled) setMaterial(result);
    }).catch(() => {
      if (!cancelled) setMaterial(null);
    });
    return () => { cancelled = true; };
  }, [materialId]);

  if (material === undefined) {
    return (
      <div className="space-y-4 px-4 sm:px-6" aria-busy="true">
        <p role="status" className="sr-only">Cargando material</p>
        <Skeleton className="h-24" />
        <Skeleton className="h-44" />
      </div>
    );
  }
  if (!material) {
    return <div className="px-4 sm:px-6"><Alert variant="error">No se pudo cargar el material.</Alert></div>;
  }
  return <MaterialForm material={material} {...form} />;
}

export function MaterialEditorSheet({ selection, onExternalClose, onSuccess }: {
  selection?: Selection;
  onExternalClose?: () => void;
  onSuccess?: () => void;
}) {
  const [open, setOpen] = useState(Boolean(onExternalClose));
  const [confirm, setConfirm] = useState(false);
  const guard = useRef({ dirty: false, pending: false });
  const trigger = useRef<HTMLButtonElement>(null);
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

  const form: FormProps = {
    onSuccess: () => { close(); onSuccess?.(); },
    sheet: {
      onCancel: requestClose,
      onGuardChange: (patch) => { guard.current = { ...guard.current, ...patch }; },
    },
  };

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (next) {
        guard.current = { dirty: false, pending: false };
        setOpen(true);
      } else {
        requestClose();
      }
    }}>
      {!onExternalClose && <SheetTrigger asChild>
        {selection ? (
          <Button ref={trigger} variant="outline" size="sm" className="size-9 p-0"
            aria-label={`Editar material ${selection.nombre}`} title="Editar material">
            <Pencil size={16} aria-hidden="true" />
          </Button>
        ) : (
          <Button ref={trigger}><Plus size={18} aria-hidden="true" /> Nuevo material</Button>
        )}
      </SheetTrigger>}
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onCloseAutoFocus={(event) => {
          if (onExternalClose) {
            event.preventDefault();
            onExternalClose();
            return;
          }
          if (trigger.current?.isConnected) return;
          const heading = document.getElementById("material-catalog-heading");
          if (heading) {
            event.preventDefault();
            heading.focus();
          }
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (confirm) setConfirm(false);
          else requestClose();
        }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
          <div>
            <SheetTitle>{selection ? "Editar material" : "Nuevo material"}</SheetTitle>
            <SheetDescription className="mt-1">Datos del catálogo y precio habitual por unidad.</SheetDescription>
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
          {selection ? <EditMaterialForm key={selection.id} materialId={selection.id} {...form} /> : <MaterialForm {...form} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
