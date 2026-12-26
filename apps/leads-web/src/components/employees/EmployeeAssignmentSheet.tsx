"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { createEmployeeAssignmentAction } from "@/app/actions/employee-assignments";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Input, Select } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";
import { assignmentStatusConfig } from "@/lib/constants/assignment-status";

type AssignmentSheetProps = (
  | { projectId: string; employees: Array<{ id: string; nombre: string; apellidos: string | null }>; employeeId?: never; projects?: never }
  | { employeeId: string; projects: Array<{ id: string; name: string }>; projectId?: never; employees?: never }
) & {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseAutoFocus?: () => void;
  onExternalClose?: () => void;
};

const workDayOptions = [
  { value: "1", label: "L" },
  { value: "2", label: "M" },
  { value: "3", label: "X" },
  { value: "4", label: "J" },
  { value: "5", label: "V" },
  { value: "6", label: "S" },
  { value: "7", label: "D" },
];

export function EmployeeAssignmentSheet({
  projectId, employees, employeeId, projects, open, onOpenChange, onCloseAutoFocus, onExternalClose,
}: AssignmentSheetProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(Boolean(onExternalClose));
  const selectId = projectId ? "employee_id" : "project_id";
  const selectLabel = projectId ? "Empleado" : "Obra";
  const options = employees
    ? employees.map((employee) => ({ id: employee.id, label: [employee.nombre, employee.apellidos].filter(Boolean).join(" ") }))
    : (projects ?? []).map((project) => ({ id: project.id, label: project.name }));
  const restoreFocus = onExternalClose ?? onCloseAutoFocus;
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const dirty = useRef(false);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const setOpen = onOpenChange ?? setUncontrolledOpen;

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
    dirty.current = false;
    previousFocus.current = null;
    setError("");
    setConfirm(false);
    setOpen(false);
  }

  function requestClose() {
    if (busy.current) return;
    if (!dirty.current) close();
    else if (!confirm) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirm(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    setError("");

    try {
      const result = await createEmployeeAssignmentAction({ error: null, success: false }, data);
      if (result.success) {
        toast.success("Empleado asignado correctamente.");
        close();
      } else {
        const message = result.error ?? "No se pudo crear la asignación.";
        setError(message);
        toast.error(message);
      }
    } catch {
      setError("No se pudo crear la asignación. Vuelve a intentarlo.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Sheet open={open ?? uncontrolledOpen} onOpenChange={(next) => next ? setOpen(true) : requestClose()}>
      {open === undefined && !onExternalClose && <SheetTrigger asChild><Button>Nueva asignación</Button></SheetTrigger>}
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); closeButton.current?.focus(); }}
        onEscapeKeyDown={(event) => { event.preventDefault(); if (confirm) setConfirm(false); else requestClose(); }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
        onCloseAutoFocus={restoreFocus ? (event) => { event.preventDefault(); restoreFocus(); } : undefined}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
          <div>
            <SheetTitle>{projectId ? "Asignar empleado a la obra" : "Asignar empleado a una obra"}</SheetTitle>
            <SheetDescription className="mt-1">{projectId ? "Selecciona al empleado" : "Selecciona la obra"} e indica el rol, las fechas y la jornada habitual.</SheetDescription>
          </div>
          <Button ref={closeButton} variant="outline" size="sm" className="size-9 shrink-0 p-0" onClick={requestClose} aria-label="Cerrar editor">
            <X size={18} aria-hidden="true" />
          </Button>
        </header>
        {confirm && (
          <div role="group" aria-label="Confirmación de descarte" className="mx-4 mb-3 shrink-0 space-y-3 rounded-lg border border-border bg-surface-muted p-3 sm:mx-6">
            <p className="text-sm font-semibold">¿Descartar los cambios sin guardar?</p>
            <div className="flex flex-wrap gap-2">
              <Button ref={keepEditing} size="sm" variant="outline" onClick={() => setConfirm(false)}>Seguir editando</Button>
              <Button size="sm" variant="danger" onClick={close}>Descartar cambios</Button>
            </div>
          </div>
        )}
        <form inert={confirm} onSubmit={submit} onChange={() => { dirty.current = true; }} className="flex min-h-0 flex-1 flex-col">
          <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6">
            {error && <Alert variant="error">{error}</Alert>}
            {projectId ? <input type="hidden" name="project_id" value={projectId} />
              : <input type="hidden" name="employee_id" value={employeeId} />}
            <div>
              <label className="mb-1 block text-sm font-medium" htmlFor={selectId}>{selectLabel}</label>
              <Select id={selectId} name={selectId} required defaultValue="">
                <option value="" disabled>{projectId ? "Selecciona un empleado" : "Selecciona una obra"}</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              </Select>
            </div>

            <div>
              <label
                className="mb-1 block text-sm font-medium"
                htmlFor="role"
              >
                Rol
              </label>

              <Input id="role" name="role" required />
            </div>

            <div>
              <label
                className="mb-1 block text-sm font-medium"
                htmlFor="status"
              >
                Estado
              </label>

              <Select id="status" name="status" defaultValue="planned">
                <option value="planned">
                  {assignmentStatusConfig.planned.label}
                </option>

                <option value="active">
                  {assignmentStatusConfig.active.label}
                </option>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  className="mb-1 block text-sm font-medium"
                  htmlFor="start_date"
                >
                  Fecha de inicio
                </label>

                <Input
                  id="start_date"
                  name="start_date"
                  type="date"
                  required
                />
              </div>

              <div>
                <label
                  className="mb-1 block text-sm font-medium"
                  htmlFor="end_date"
                >
                  Fecha de fin
                </label>

                <Input
                  id="end_date"
                  name="end_date"
                  type="date"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <p className="text-sm font-medium">Jornada habitual</p>

              <p className="mt-1 text-xs text-muted">
                Se usará para registrar semanas más rápido. No crea jornadas
                automáticamente.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">
                    Días habituales
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {workDayOptions.map((day) => (
                      <label
                        key={day.value}
                        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          name="work_days"
                          value={day.value}
                          defaultChecked={["1", "2", "3", "4", "5"].includes(
                            day.value,
                          )}
                          className="h-4 w-4"
                        />

                        {day.label}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      className="mb-1 block text-sm font-medium"
                      htmlFor="default_start_time"
                    >
                      Inicio
                    </label>

                    <Input
                      id="default_start_time"
                      name="default_start_time"
                      type="time"
                      defaultValue="08:00"
                    />
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-sm font-medium"
                      htmlFor="default_end_time"
                    >
                      Fin
                    </label>

                    <Input
                      id="default_end_time"
                      name="default_end_time"
                      type="time"
                      defaultValue="17:00"
                    />
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-sm font-medium"
                      htmlFor="default_break_minutes"
                    >
                      Descanso
                    </label>

                    <Input
                      id="default_break_minutes"
                      name="default_break_minutes"
                      type="number"
                      min="0"
                      defaultValue="60"
                    />
                  </div>
                </div>
              </div>
            </div>

          </fieldset>
          <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
            <Button variant="outline" disabled={pending} onClick={requestClose}>Cancelar</Button>
            <Button type="submit" disabled={pending || options.length === 0}>
              {pending ? "Guardando…" : "Crear asignación"}
            </Button>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}
