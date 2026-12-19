"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement } from "react";

import { getEmployeeEditorData } from "@/app/actions/employees";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import { toast } from "@/components/ui/toast/toast";

import { EmployeeForm, type EmployeeFormGuard } from "./EmployeeForm";

type EditorProps = ({ mode: "create"; employeeId?: never } | { mode: "edit"; employeeId: string }) & {
  trigger?: ReactElement;
  onExternalClose?: () => void;
  onSuccess?: () => void;
};

type EmployeeData = NonNullable<Awaited<ReturnType<typeof getEmployeeEditorData>>>;

function EditForm({ employeeId, onGuardChange, onCancel, onSuccess }: {
  employeeId: string;
  onGuardChange: (patch: Partial<EmployeeFormGuard>) => void;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  const [data, setData] = useState<EmployeeData | null | undefined>();
  useEffect(() => {
    let cancelled = false;
    getEmployeeEditorData(employeeId).then((employee) => {
      if (cancelled) return;
      setData(employee);
      if (!employee) toast.error("No se pudo acceder al empleado.");
    }).catch(() => {
      if (cancelled) return;
      setData(null);
      toast.error("No se pudieron cargar los datos del empleado.");
    });
    return () => { cancelled = true; };
  }, [employeeId]);

  if (data === undefined) return (
    <div className="space-y-4 px-4 sm:px-6" aria-busy="true">
      <p role="status" className="sr-only">Cargando datos del empleado</p>
      <Skeleton className="h-24" /><Skeleton className="h-44" />
    </div>
  );
  if (!data) return <div className="px-4 sm:px-6"><Alert variant="error">No se pudo cargar el empleado. Cierra el panel y vuelve a intentarlo.</Alert></div>;

  return <EmployeeForm mode="edit" employee={data} onSuccess={onSuccess} sheet={{ onGuardChange, onCancel }} />;
}

export function EmployeeEditorSheet({ mode, employeeId, trigger, onExternalClose, onSuccess }: EditorProps) {
  const [open, setOpen] = useState(Boolean(onExternalClose));
  const [confirm, setConfirm] = useState(false);
  const [session, setSession] = useState(0);
  const guard = useRef<EmployeeFormGuard>({ dirty: false, pending: false });
  const keepEditing = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const editing = mode === "edit";

  useEffect(() => {
    if (confirm) {
      keepEditing.current?.focus();
    } else if (previousFocus.current) {
      const target = previousFocus.current;
      previousFocus.current = null;
      (target.isConnected && !target.matches(":disabled") ? target : closeButton.current)?.focus();
    }
  }, [confirm]);

  function updateGuard(patch: Partial<EmployeeFormGuard>) {
    guard.current = { ...guard.current, ...patch };
  }

  function close() {
    previousFocus.current = null;
    setOpen(false);
    setConfirm(false);
  }

  function closeAfterSave() {
    close();
    onSuccess?.();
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

  function resume() {
    setConfirm(false);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (!next) return requestClose();
      guard.current = { dirty: false, pending: false };
      setSession((value) => value + 1);
      setOpen(true);
    }}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onEscapeKeyDown={(event) => { event.preventDefault(); if (confirm) resume(); else requestClose(); }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
        onCloseAutoFocus={onExternalClose ? (event) => { event.preventDefault(); onExternalClose(); } : undefined}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
          <div>
            <SheetTitle>{editing ? "Editar empleado" : "Nuevo empleado"}</SheetTitle>
            <SheetDescription className="mt-1">{editing ? "Actualiza los datos personales, laborales y económicos." : "Añade a una persona a tu equipo y configura su remuneración."}</SheetDescription>
          </div>
          <Button ref={closeButton} variant="outline" size="sm" className="size-9 shrink-0 p-0" onClick={requestClose} aria-label="Cerrar editor">
            <X size={18} aria-hidden="true" />
          </Button>
        </header>
        {confirm && (
          <div className="mx-4 mb-3 shrink-0 rounded-lg border border-border bg-surface-muted p-3 sm:mx-6" role="group" aria-label="Confirmación de descarte">
            <p className="text-sm font-semibold" role="status">¿Descartar los cambios sin guardar?</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button ref={keepEditing} variant="outline" size="sm" onClick={resume}>Seguir editando</Button>
              <Button variant="danger" size="sm" onClick={() => { if (!guard.current.pending) close(); }}>Descartar cambios</Button>
            </div>
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col" inert={confirm}>
          {editing ? <EditForm key={`${employeeId}-${session}`} employeeId={employeeId} onGuardChange={updateGuard} onCancel={requestClose} onSuccess={closeAfterSave} />
            : <EmployeeForm key={`create-${session}`} onSuccess={closeAfterSave} sheet={{ onGuardChange: updateGuard, onCancel: requestClose }} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
