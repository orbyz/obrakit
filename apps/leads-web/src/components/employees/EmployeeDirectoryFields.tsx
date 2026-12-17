import { Badge } from "@/components/ui/badge";
import type { DirectoryEntry, EmployeeAvailability } from "@/lib/employee-directory";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatWorkedHours } from "@/lib/formatters/duration";
import type { EstadoEmpleado } from "@/types";

export const employmentStatus = {
  activo: { label: "Activo", variant: "success" },
  inactivo: { label: "Inactivo", variant: "neutral" },
  vacaciones: { label: "Vacaciones", variant: "warning" },
  baja: { label: "Baja", variant: "danger" },
} as const;

export const availabilityStatus = {
  available: { label: "Disponible", variant: "success" },
  assigned: { label: "Asignado", variant: "primary" },
  unavailable: { label: "No disponible", variant: "neutral" },
} as const;

export function getEmployeeAvailability(status: EstadoEmpleado, count: number | null) {
  if (status !== "activo") return availabilityStatus.unavailable;
  if (count === null) return { label: "Sin comprobar", variant: "neutral" } as const;
  return count > 0 ? availabilityStatus.assigned : availabilityStatus.available;
}

const units = { hourly: "/ hora", daily: "/ jornada", monthly: "/ mes", fixed: "Importe fijo" };

export function EmployeeAvailabilityBadge({ value }: { value: EmployeeAvailability }) {
  const { label, variant } = availabilityStatus[value];
  return <Badge variant={variant}>{label}</Badge>;
}

export function EmployeeCurrentProject({ projects }: Pick<DirectoryEntry, "projects">) {
  const [first, ...others] = projects;
  if (!first) return <span className="text-muted">Sin obra asignada</span>;
  const name = first.name ?? "Obra no disponible";
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="truncate" title={name}>{name}</span>
      {others.length > 0 && (
        <Badge variant="neutral">
          <span aria-hidden="true">+{others.length}</span>
          <span className="sr-only">{others.length} {others.length === 1 ? "obra adicional" : "obras adicionales"}</span>
        </Badge>
      )}
    </span>
  );
}

export function EmployeeCurrentRate({ pricing }: Pick<DirectoryEntry, "pricing">) {
  if (!pricing) return <span className="text-sm text-muted">Sin tarifa configurada</span>;
  return <><span className="font-semibold tabular-nums">{formatCurrency(pricing.value)}</span>{" "}<span className="text-xs text-muted">{units[pricing.model]}</span></>;
}

export function EmployeeWeeklyHours({ workedMinutes }: Pick<DirectoryEntry, "workedMinutes">) {
  return workedMinutes === null
    ? <span className="text-sm text-muted">Sin jornadas</span>
    : <span className="font-semibold tabular-nums">{formatWorkedHours(workedMinutes, { compact: true })}</span>;
}
