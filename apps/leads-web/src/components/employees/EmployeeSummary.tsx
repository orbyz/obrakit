import { CalendarDays, Clock, HardHat, Wallet } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

import StatCard from "@/components/ui/stat-card/StatCard";
import { getCurrentEmployeePricing } from "@/lib/employee-pricing";
import { getCalendarWeekEnd, getCalendarWeekStart } from "@/lib/formatters/calendar-week";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import { formatWorkedHours } from "@/lib/formatters/duration";
import type { Employee, EmployeePricingModel, LabourCostSummary, LabourCostWorkLog } from "@/types";

import { EditEmployeeDialog } from "./EditEmployeeDialog";
import { EmployeeContactDetails } from "./EmployeeContactDetails";
import { getEmployeeAvailability } from "./EmployeeDirectoryFields";
import { summarizeLabourCostRows } from "./employee-labour-cost-weeks";

interface EmployeeSummaryProps {
  employee: Pick<Employee, "id" | "nombre" | "apellidos" | "especialidad" | "estado" | "tipo_contrato" | "fecha_alta" | "telefono" | "email" | "direccion"> & Parameters<typeof getCurrentEmployeePricing>[0];
  currentProjectCount: number | null;
  labourCost: LabourCostSummary | null;
  businessDate: string;
}

const pricingLabels: Record<EmployeePricingModel, { label: string; unit: string }> = {
  hourly: { label: "Por hora", unit: "/ hora" },
  daily: { label: "Por jornada", unit: "/ jornada" },
  monthly: { label: "Mensual", unit: "/ mes" },
  fixed: { label: "Importe fijo", unit: "" },
};

const contractLabels: Record<Employee["tipo_contrato"], string> = {
  empleado: "Empleado",
  autonomo: "Autónomo",
  temporal: "Temporal",
  subcontrata: "Subcontrata",
};

const employmentLabels: Record<Employee["estado"], string> = {
  activo: "Activo",
  inactivo: "Inactivo",
  vacaciones: "Vacaciones",
  baja: "De baja",
};


function describeCost(rows: LabourCostWorkLog[] | undefined) {
  if (!rows) return { value: "No disponible", subtext: "No se pudo consultar el periodo." };
  if (!rows.length) return { value: "—", subtext: "Sin jornadas en el periodo." };

  const { totalCost, knownCost, unknownCount } = summarizeLabourCostRows(rows);
  if (totalCost !== null) return { value: formatCurrency(totalCost), subtext: "Coste de las jornadas registradas." };

  const missing = unknownCount === 1 ? "1 jornada sin coste calculado." : `${unknownCount} jornadas sin coste calculado.`;
  return knownCost === null
    ? { value: "No calculado", subtext: missing }
    : { value: formatCurrency(knownCost), subtext: `Importe parcial. ${missing}` };
}

export function EmployeeSummary({ employee, currentProjectCount, labourCost, businessDate }: EmployeeSummaryProps) {
  const availability = getEmployeeAvailability(employee.estado, currentProjectCount);
  const pricing = getCurrentEmployeePricing(employee);
  const pricingLabel = pricingLabels[employee.pricing_model ?? "hourly"];
  const weekStart = getCalendarWeekStart(businessDate);
  const weekEnd = getCalendarWeekEnd(weekStart);
  const monthPrefix = `${businessDate.slice(0, 7)}-`;
  const weekRows = labourCost?.worklogs.filter(({ fecha }) => fecha >= weekStart && fecha <= weekEnd);
  const monthRows = labourCost?.worklogs.filter(({ fecha }) => fecha.startsWith(monthPrefix));
  const weekMinutes = weekRows?.reduce((total, row) => total + row.worked_minutes, 0);
  const weekCount = weekRows?.length;

  const nameParts = [employee.nombre.trim(), employee.apellidos?.trim() ?? ""].filter(Boolean);
  const initials = nameParts.map((part) => part.charAt(0)).join("").toLocaleUpperCase("es-ES");
  const specialty = employee.especialidad || "Sin indicar";
  const contract = contractLabels[employee.tipo_contrato];

  return (
    <section aria-label="Resumen del empleado" className="mb-6 space-y-4">
      <Link
        href="/empleados"
        className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        Volver a empleados
      </Link>

      <Card className="space-y-5 p-4 sm:p-6">
        <header className="flex items-start gap-3 sm:gap-4">
          <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-base font-semibold text-primary sm:size-14 sm:text-lg">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-xl font-semibold tracking-tight text-text sm:text-3xl">
              {nameParts.join(" ")}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {employee.especialidad ? `${employee.especialidad} · ${contract}` : contract}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge variant={employee.estado === "activo" ? "success" : "neutral"}>
                <span className="sr-only">Estado laboral: </span>{employmentLabels[employee.estado]}
              </Badge>
              <Badge variant={availability.variant}>
                <span className="sr-only">Disponibilidad: </span>{availability.label}
              </Badge>
            </div>
          </div>
          <div className="shrink-0">
            <EditEmployeeDialog employee={{ id: employee.id, nombre: employee.nombre }} />
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-4 border-t border-border pt-5">
          <div>
            <dt className="text-sm text-muted">Especialidad</dt>
            <dd className="mt-1 break-words font-semibold">{specialty}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Fecha de alta</dt>
            <dd className="mt-1 font-semibold">{employee.fecha_alta ? formatDate(employee.fecha_alta, "UTC") : "Sin indicar"}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Tipo de contrato</dt>
            <dd className="mt-1 font-semibold">{contract}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Modelo de remuneración</dt>
            <dd className="mt-1 font-semibold">{pricingLabel.label}</dd>
          </div>
        </dl>

        <EmployeeContactDetails telefono={employee.telefono} email={employee.email} direccion={employee.direccion} />

        <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted p-4">
          <dl>
            <dt className="text-sm font-medium text-muted">Tarifa acordada</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
              {pricing ? (
                <>
                  <span className="text-2xl font-semibold text-text">{formatCurrency(pricing.value)}</span>
                  {pricingLabel.unit && <span className="text-sm text-muted">{pricingLabel.unit}</span>}
                </>
              ) : <span className="font-semibold text-text">Sin tarifa configurada</span>}
            </dd>
          </dl>
          <Wallet aria-hidden="true" className="size-6 shrink-0 text-muted" />
        </div>

        <div className="grid gap-3 border-t border-border pt-5 sm:grid-cols-2">
          <StatCard
            label="Obras en curso"
            value={currentProjectCount ?? "No disponible"}
            subtext="Con asignaciones activas o pausadas."
            icon={<HardHat aria-hidden="true" className="size-4" />}
            variant="neutral"
            className="shadow-none"
          />
          <StatCard
            label="Horas esta semana"
            value={weekMinutes === undefined ? "No disponible" : formatWorkedHours(weekMinutes, { compact: true })}
            subtext={weekCount === undefined ? "No se pudo consultar la semana." : weekCount === 1 ? "1 jornada registrada" : `${weekCount} jornadas registradas`}
            icon={<Clock aria-hidden="true" className="size-4" />}
            variant="neutral"
            className="shadow-none"
          />
          <StatCard
            label="Coste esta semana"
            {...describeCost(weekRows)}
            icon={<Wallet aria-hidden="true" className="size-4" />}
            variant="neutral"
            className="shadow-none"
          />
          <StatCard
            label="Coste este mes"
            {...describeCost(monthRows)}
            icon={<CalendarDays aria-hidden="true" className="size-4" />}
            variant="neutral"
            className="shadow-none"
          />
        </div>
      </Card>
    </section>
  );
}
