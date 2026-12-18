"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps } from "react";

import { getProjectEditorData } from "@/app/actions/projects";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import type { Project } from "@/types";

import { ProjectForm } from "./ProjectForm";

function EditForm({ projectId, ...formProps }: Omit<ComponentProps<typeof ProjectForm>, "project"> & { projectId: string }) {
  const [project, setProject] = useState<Project | null | undefined>();

  useEffect(() => {
    let cancelled = false;
    getProjectEditorData(projectId).then((result) => {
      if (!cancelled) setProject(result);
    }).catch(() => {
      if (!cancelled) setProject(null);
    });
    return () => { cancelled = true; };
  }, [projectId]);

  if (project === undefined) {
    return (
      <div className="space-y-4 px-4 sm:px-6" aria-busy="true">
        <p role="status" className="sr-only">Cargando datos de la obra</p>
        <Skeleton className="h-24" />
        <Skeleton className="h-44" />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="px-4 sm:px-6">
        <Alert variant="error">No se pudo cargar la obra. Cierra el panel y vuelve a intentarlo.</Alert>
      </div>
    );
  }
  return <ProjectForm project={project} {...formProps} />;
}

export function ProjectEditorSheet({ projectId, compact = false }: { projectId?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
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

  const formProps: Omit<ComponentProps<typeof ProjectForm>, "project"> = {
    onSuccess: close,
    onCancel: requestClose,
    onGuardChange: (patch) => { guard.current = { ...guard.current, ...patch }; },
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
      <SheetTrigger asChild>
        {projectId ? (
          <Button ref={trigger} size={compact ? "sm" : "md"} variant="outline">Editar obra</Button>
        ) : (
          <Button ref={trigger}><Plus size={18} aria-hidden="true" /> Nueva obra</Button>
        )}
      </SheetTrigger>
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) return;
          const heading = document.getElementById("project-page-heading");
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
            <SheetTitle>{projectId ? "Editar obra" : "Nueva obra"}</SheetTitle>
            <SheetDescription className="mt-1">Datos de la obra, ubicación y planificación.</SheetDescription>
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
          {projectId ? <EditForm key={projectId} projectId={projectId} {...formProps} /> : <ProjectForm {...formProps} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
