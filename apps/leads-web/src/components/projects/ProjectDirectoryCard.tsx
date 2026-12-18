import { HardHat, MapPin, Users } from "lucide-react";

import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatters/currency";
import type { ProjectDirectoryEntry } from "@/lib/project-directory";

import { ProjectDirectoryActions } from "./ProjectDirectoryActions";
import { ProjectStatusBadge } from "./ProjectStatusBadge";

export function ProjectDirectoryCard({ project }: { project: ProjectDirectoryEntry }) {
  const budget = project.approved_budget;
  const percent = budget != null && budget > 0 ? (project.totalCost / budget) * 100 : null;
  const percentLabel = percent == null
    ? "Sin calcular"
    : `${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 }).format(percent)} %`;

  return (
    <Card className="flex h-full min-w-0 flex-col gap-5 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <HardHat size={22} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold leading-tight text-text">{project.name}</h2>
          <p className="mt-1 flex items-start gap-1.5 break-words text-sm text-muted">
            <MapPin size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{project.city || project.address || "Ubicación sin indicar"}</span>
          </p>
        </div>
        <ProjectStatusBadge status={project.status} />
      </div>
      <p className="flex items-center gap-2 text-sm text-muted">
        <Users size={17} aria-hidden="true" />
        {project.employeeCount} {project.employeeCount === 1 ? "empleado asignado" : "empleados asignados"}
      </p>
      <div className="space-y-4 rounded-lg bg-surface-muted p-3 sm:p-4">
        <dl className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <dt className="text-sm text-muted">Presupuesto</dt>
            <dd className="mt-1 break-words text-base font-semibold tabular-nums text-text sm:text-lg">
              {budget == null ? "Sin indicar" : formatCurrency(budget)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted">Coste registrado</dt>
            <dd className="mt-1 break-words text-base font-semibold tabular-nums text-text sm:text-lg">{formatCurrency(project.totalCost)}</dd>
          </div>
        </dl>
        <div className="space-y-1.5">
          <div className="flex flex-wrap justify-between gap-x-2 text-sm">
            <span className="text-muted">Presupuesto consumido en costes</span>
            <strong className={percent != null && percent > 100 ? "text-danger" : "text-text"}>{percentLabel}</strong>
          </div>
          {percent != null && (
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-border">
              <div className={`h-full rounded-full ${percent > 100 ? "bg-danger" : "bg-primary"}`}
                style={{ width: `${Math.min(percent, 100)}%` }} />
            </div>
          )}
          {project.hasUncalculatedLaborCost && (
            <p className="text-xs text-muted">{percent == null ? "Coste provisional." : "Coste y porcentaje provisionales."} Hay jornadas pendientes de valorar.</p>
          )}
        </div>
      </div>
      <footer className="mt-auto border-t border-border pt-3">
        <ProjectDirectoryActions id={project.id} name={project.name} />
      </footer>
    </Card>
  );
}
