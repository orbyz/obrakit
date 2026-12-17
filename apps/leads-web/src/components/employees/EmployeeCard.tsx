import { ArrowRight, HardHat } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { DirectoryEntry } from "@/lib/employee-directory";

import { EmployeeAvatar } from "./EmployeeAvatar";
import { EmployeeQuickActions } from "./EmployeeQuickActions";
import { EmployeeAvailabilityBadge, EmployeeCurrentProject, EmployeeCurrentRate, EmployeeWeeklyHours, employmentStatus } from "./EmployeeDirectoryFields";

const contracts = { empleado: "Empleado", autonomo: "Autónomo", temporal: "Temporal", subcontrata: "Subcontrata" };

export function EmployeeCard({ entry }: { entry: DirectoryEntry }) {
  const { employee, availability, projects, pricing, workedMinutes } = entry;
  const status = employmentStatus[employee.estado];
  const name = [employee.nombre, employee.apellidos].filter(Boolean).join(" ");
  return (
    <Card className="flex min-w-0 flex-col gap-4 rounded-xl p-4 sm:p-5">
      <div className="flex min-w-0 items-center gap-3">
        <EmployeeAvatar firstName={employee.nombre} lastName={employee.apellidos} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold text-text" title={name}>{name}</h2>
          <p className="truncate text-sm text-muted" title={employee.especialidad ?? undefined}>{employee.especialidad || "Sin especialidad"}</p>
        </div>
        <div className="flex min-h-9 shrink-0 items-center gap-1" aria-label={`Acciones de ${name}`} role="group">
          <EmployeeQuickActions employee={employee} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge variant={status.variant}>{status.label}</Badge>
        <EmployeeAvailabilityBadge value={availability} />
      </div>
      <div className="min-w-0 space-y-1.5 border-t border-border pt-4">
        <p className="text-xs font-medium text-muted">Asignación actual</p>
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-text">
          <HardHat size={17} className="shrink-0 text-muted" aria-hidden="true" />
          <EmployeeCurrentProject projects={projects} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-lg bg-surface-muted p-3">
          <dt className="text-xs font-medium text-muted">Tarifa actual</dt>
          <dd className="mt-1 break-words"><EmployeeCurrentRate pricing={pricing} /></dd>
        </div>
        <div className="min-w-0 rounded-lg bg-surface-muted p-3">
          <dt className="text-xs font-medium text-muted">Esta semana</dt>
          <dd className="mt-1"><EmployeeWeeklyHours workedMinutes={workedMinutes} /></dd>
        </div>
      </dl>
      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <span className="text-sm text-muted">{contracts[employee.tipo_contrato]}</span>

        <Link href={`/empleados/${employee.id}`} aria-label={`Ver ficha de ${name}`} className="inline-flex items-center gap-1 rounded text-sm font-semibold text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          Ver ficha <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </footer>
    </Card>
  );
}
