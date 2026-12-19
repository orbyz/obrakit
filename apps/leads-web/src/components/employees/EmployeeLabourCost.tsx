"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import { formatWorkedHours } from "@/lib/formatters/duration";
import type { LabourCostSummary } from "@/types";

import {
  groupLabourCostWeeks,
  summarizeLabourCostRows,
  type LabourCostWeek,
} from "./employee-labour-cost-weeks";

interface EmployeeLabourCostProps {
  summary: LabourCostSummary;
  currentWeekStart: string;
}

interface CostAmountProps {
  totalCost: number | null;
  knownCost: number | null;
  unknownCount: number;
}


function formatHours(hours: number) {
  return `${hours.toLocaleString("es-ES", { maximumFractionDigits: 2 })} h`;
}

function formatWorkDate(date: string) {
  return formatDate(date, "UTC");
}

function CostAmount({ totalCost, knownCost, unknownCount }: CostAmountProps) {
  if (totalCost !== null) return <>{formatCurrency(totalCost)}</>;

  return (
    <>
      {knownCost === null ? "No calculado" : `${formatCurrency(knownCost)} (parcial)`}
      {unknownCount > 0 && (
        <span className="block text-xs font-normal text-muted">
          {unknownCount === 1 ? "1 jornada sin coste calculado" : `${unknownCount} jornadas sin coste calculado`}
        </span>
      )}
    </>
  );
}

function WeeklyCostTable({ week }: { week: LabourCostWeek }) {
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-1/5">Fecha</TableHead>
          <TableHead className="w-2/5">Obra</TableHead>
          <TableHead className="w-1/5">Horas</TableHead>
          <TableHead className="w-1/5">Coste</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {week.worklogs.map((workLog) => (
          <TableRow key={workLog.id}>
            <TableCell className="whitespace-nowrap">{formatWorkDate(workLog.fecha)}</TableCell>
            <TableCell className="max-w-0 truncate" title={workLog.obra?.nombre}>
              {workLog.obra?.nombre ?? "Obra no disponible"}
            </TableCell>
            <TableCell className="whitespace-nowrap">{formatHours(workLog.horas)}</TableCell>
            <TableCell>
              {workLog.coste !== null ? formatCurrency(workLog.coste)
                : workLog.pricing_model === "fixed" || workLog.pricing_model === "monthly"
                  ? "Pendiente de imputar" : "No calculado"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <tfoot className="border-t border-border bg-background font-semibold">
        <TableRow>
          <TableHead scope="row" colSpan={2}>Total semanal</TableHead>
          <TableCell className="whitespace-nowrap">{formatWorkedHours(week.minutes)}</TableCell>
          <TableCell><CostAmount {...week} /></TableCell>
        </TableRow>
      </tfoot>
    </Table>
  );
}

function LabourCostWeekPanel({ week, isCurrent }: { week: LabourCostWeek; isCurrent: boolean }) {
  const [expanded, setExpanded] = useState(isCurrent);
  const id = useId();
  const range = `${formatWorkDate(week.start)} – ${formatWorkDate(week.end)}`;

  return (
    <Card className="min-w-0 overflow-hidden p-0">
      <h3>
        <button
          type="button"
          id={`${id}-heading`}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
          className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-background focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        >
          <span className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {range}
              {isCurrent && <Badge variant="primary">Semana actual</Badge>}
            </span>
            <span className="text-sm text-muted">
              {week.worklogs.length === 1 ? "1 jornada" : `${week.worklogs.length} jornadas`}
              {" · "}{formatWorkedHours(week.minutes)}
            </span>
            <span className="text-sm font-semibold">
              Coste: <CostAmount {...week} />
            </span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-5 shrink-0 ${expanded ? "rotate-180" : ""}`} />
        </button>
      </h3>
      <div id={id} role="region" aria-labelledby={`${id}-heading`} hidden={!expanded}>
        {expanded && <WeeklyCostTable week={week} />}
      </div>
    </Card>
  );
}

export function EmployeeLabourCost({ summary, currentWeekStart }: EmployeeLabourCostProps) {
  const weeks = groupLabourCostWeeks(summary.worklogs);
  const currentWeek = weeks.find(({ start }) => start === currentWeekStart);
  const accumulated = summarizeLabourCostRows(summary.worklogs);

  return (
    <div className="min-w-0 space-y-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-background p-4">
          <dt className="text-sm text-muted">Coste esta semana</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {currentWeek ? <CostAmount {...currentWeek} /> : "Sin jornadas"}
          </dd>
          <dd className="mt-1 text-sm text-muted">{formatWorkedHours(currentWeek?.minutes ?? 0)} trabajados</dd>
        </div>
        <div className="rounded-xl border border-border bg-background p-4">
          <dt className="text-sm text-muted">Coste acumulado</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {summary.worklogs.length > 0
              ? <CostAmount {...accumulated} totalCost={summary.total_cost} />
              : "Sin jornadas"}
          </dd>
          <dd className="mt-1 text-sm text-muted">{formatWorkedHours(summary.total_minutes)} trabajados</dd>
        </div>
      </dl>

      {!currentWeek && (
        <EmptyState
          title="No hay jornadas en la semana actual."
          description={weeks.length === 0
            ? "No hay jornadas con una duración válida para este empleado."
            : "Consulta las demás semanas para ver las jornadas registradas."}
        />
      )}
      {weeks.map((week) => (
        <LabourCostWeekPanel key={week.start} week={week} isCurrent={week === currentWeek} />
      ))}
    </div>
  );
}
