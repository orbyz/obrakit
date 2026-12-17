"use client";

import { Clock, EllipsisVertical, HardHat, Pencil, UserCheck, UserMinus, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { getEmployeeQuickActionOptions } from "@/app/actions/employee-assignments";
import { reactivateEmployeeAction } from "@/app/actions/employees";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast/toast";
import type { DirectoryEmployee } from "@/lib/employee-directory";
import { getCurrentCalendarWeekStart } from "@/lib/formatters/calendar-week";
import type { EmployeeAssignment } from "@/types";

import { DeactivateEmployeeDialog } from "./DeactivateEmployeeDialog";
import { EditEmployeeDialog } from "./EditEmployeeDialog";
import { EmployeeWorkLogDialog } from "./EmployeeWorkLogDialog";
import { NewEmployeeAssignmentDialog } from "./NewEmployeeAssignmentDialog";

type ActiveDialog = { kind: "edit" | "deactivate" } |
  { kind: "assign"; projects: { id: string; name: string }[] } |
  { kind: "worklog"; assignments: EmployeeAssignment[]; weekStart: string };

const itemClass = "flex min-h-10 w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-text hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";

function positionPopover(trigger: HTMLButtonElement, panel: HTMLDivElement) {
  const anchor = trigger.getBoundingClientRect();
  const gap = 6;
  const margin = 8;
  const below = window.innerHeight - anchor.bottom - gap - margin;
  const above = anchor.top - gap - margin;
  const naturalHeight = panel.scrollHeight + 2;
  const placeAbove = below < naturalHeight && above > below;
  const maxHeight = Math.max(0, placeAbove ? above : below);
  panel.style.maxHeight = `${maxHeight}px`;
  panel.style.left = `${Math.max(margin, Math.min(anchor.right - panel.offsetWidth, window.innerWidth - panel.offsetWidth - margin))}px`;
  panel.style.top = `${placeAbove ? anchor.top - gap - Math.min(naturalHeight, maxHeight) : anchor.bottom + gap}px`;
}

function restoreDirectoryFocus() {
  requestAnimationFrame(() => {
    if (document.activeElement === document.body) document.getElementById("employee-directory-heading")?.focus();
  });
}

export function EmployeeQuickActions({ employee }: { employee: DirectoryEmployee }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const locked = useRef(false);
  const restoreOnUnmount = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const name = [employee.nombre, employee.apellidos].filter(Boolean).join(" ");
  const label = `Acciones de ${name}`;
  const active = employee.estado === "activo";
  const inactive = employee.estado === "inactivo";

  useEffect(() => {
    if (!expanded) return;
    function reposition() {
      if (!trigger.current || !panel.current?.matches(":popover-open")) return;
      const rect = trigger.current.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) {
        panel.current.hidePopover();
        return;
      }
      positionPopover(trigger.current, panel.current);
    }
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [expanded]);

  useEffect(() => () => {
    if (restoreOnUnmount.current) restoreDirectoryFocus();
  }, []);

  function closeMenu() {
    if (panel.current?.matches(":popover-open")) panel.current.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }

  function closeDialog() {
    setDialog(null);
    if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    else restoreDirectoryFocus();
  }

  function run(action: "assign" | "worklog" | "reactivate") {
    if (locked.current) return;
    closeMenu();
    locked.current = true;
    startTransition(async () => {
      try {
        if (action === "reactivate") {
          restoreOnUnmount.current = true;
          const result = await reactivateEmployeeAction(employee.id);
          if (result.success) toast.success("Empleado reactivado correctamente.");
          else toast.error(result.error ?? "Error al reactivar el empleado.");
          return;
        }
        const options = await getEmployeeQuickActionOptions(employee.id, action);
        if (options.error !== undefined) {
          toast.error(options.error);
        } else if (options.action === "assign") {
          if (!options.projects.length) toast.error("No hay obras abiertas para asignar.");
          else setDialog({ kind: "assign", projects: options.projects });
        } else if (!options.assignments.length) {
          toast.error("No hay asignaciones activas en obras abiertas para registrar jornadas.");
        } else {
          setDialog({ kind: "worklog", assignments: options.assignments, weekStart: getCurrentCalendarWeekStart() });
        }
      } catch {
        toast.error(action === "reactivate" ? "No se pudo reactivar el empleado." : "No se pudieron cargar los datos de la acción. Vuelve a intentarlo.");
      } finally {
        locked.current = false;
      }
    });
  }

  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        className="size-9 p-0"
        aria-label={label}
        title={label}
        aria-expanded={expanded}
        aria-controls={id}
        aria-disabled={pending}
        popoverTarget={id}
        onClick={(event) => { if (locked.current || pending) event.preventDefault(); }}
      >
        <EllipsisVertical size={18} aria-hidden="true" />
      </Button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="fixed inset-auto m-0 w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-surface p-1 text-text shadow-elevated"
        onToggle={(event) => {
          const element = event.currentTarget;
          const open = element.matches(":popover-open");
          setExpanded(open);
          if (open && trigger.current) {
            positionPopover(trigger.current, element);
            element.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeMenu();
          }
        }}
      >
        <Link href={`/empleados/${employee.id}`} onClick={closeMenu} className={itemClass}><UserRound size={16} aria-hidden="true" />Ver ficha</Link>
        {active && <button type="button" className={itemClass} onClick={() => { closeMenu(); restoreOnUnmount.current = true; setDialog({ kind: "edit" }); }}><Pencil size={16} aria-hidden="true" />Editar empleado</button>}
        <button type="button" className={itemClass} onClick={() => run("assign")}><HardHat size={16} aria-hidden="true" />Asignar a obra</button>
        <button type="button" className={itemClass} onClick={() => run("worklog")}><Clock size={16} aria-hidden="true" />Registrar jornada</button>
        {(active || inactive) && <hr className="my-1 border-border" />}
        {active && <button type="button" className={`${itemClass} text-danger`} onClick={() => { closeMenu(); restoreOnUnmount.current = true; setDialog({ kind: "deactivate" }); }}><UserMinus size={16} aria-hidden="true" />Desactivar empleado</button>}
        {inactive && <button type="button" className={itemClass} onClick={() => run("reactivate")}><UserCheck size={16} aria-hidden="true" />Reactivar empleado</button>}
      </div>
      {dialog?.kind === "edit" && <EditEmployeeDialog employee={employee} onExternalClose={closeDialog} />}
      {dialog?.kind === "deactivate" && <DeactivateEmployeeDialog employee={employee} onExternalClose={closeDialog} />}
      {dialog?.kind === "assign" && <NewEmployeeAssignmentDialog employeeId={employee.id} projects={dialog.projects} onExternalClose={closeDialog} />}
      {dialog?.kind === "worklog" && <EmployeeWorkLogDialog assignments={dialog.assignments} weekStart={dialog.weekStart} onExternalClose={closeDialog} />}
    </>
  );
}
