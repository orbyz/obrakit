"use client";

import { ChevronDown } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Label } from "@/components/ui/forms/Label";
import { Select } from "@/components/ui/forms/Select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { addCalendarDays, getCalendarWeekEnd } from "@/lib/formatters/calendar-week";
import { formatDate } from "@/lib/formatters/date";
import type { EmployeePricingModel, EmployeeWorkLogProject, EmployeeWorkLogWithProject } from "@/types";

import { DeleteEmployeeWorkLogDialog } from "./DeleteEmployeeWorkLogDialog";
import { EditEmployeeWorkLogDialog } from "./EditEmployeeWorkLogDialog";

interface EmployeeWorkLogsTableProps {
  workLogs: EmployeeWorkLogWithProject[];
  projects: EmployeeWorkLogProject[];
  weekStart: string;
  currentWeekStart: string;
  projectId?: string;
  currentRate: { model: EmployeePricingModel; value: number } | null;
}

function formatMinutes(total: number) {
  const hours = Math.floor(total / 60);
  return `${hours} h ${(total % 60).toString().padStart(2, "0")} min`;
}

function WorkLogRow({ workLog, currentRate }: {
  workLog: EmployeeWorkLogWithProject;
  currentRate: EmployeeWorkLogsTableProps["currentRate"];
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const date = formatDate(workLog.work_date, "UTC");
  const projectName = workLog.project?.name ?? "Obra no disponible";

  return (
    <>
      <TableRow>
        <TableCell className="whitespace-nowrap">{date}</TableCell>
        <TableCell className="max-w-0 truncate" title={projectName}>{projectName}</TableCell>
        <TableCell className="whitespace-nowrap">
          {workLog.start_time.slice(0, 5)} – {workLog.end_time.slice(0, 5)}
        </TableCell>
        <TableCell className="whitespace-nowrap">{formatMinutes(workLog.worked_minutes)}</TableCell>
        <TableCell>
          <div className="flex flex-wrap items-center gap-2">
            <EditEmployeeWorkLogDialog workLog={workLog} currentRate={currentRate} />
            <DeleteEmployeeWorkLogDialog workLogId={workLog.id} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={`Detalles de la jornada del ${date} en ${projectName}`}
              onClick={() => setExpanded(!expanded)}
            >
              Detalles
              <ChevronDown aria-hidden="true" className={`ml-1 size-4 ${expanded ? "rotate-180" : ""}`} />
            </Button>
          </div>
        </TableCell>
      </TableRow>
      <TableRow id={detailsId} hidden={!expanded} className="bg-background">
        <TableCell colSpan={5}>
          <dl className="grid max-w-xl gap-3 sm:grid-cols-[auto_1fr]">
            <div>
              <dt className="text-sm font-semibold">Descanso</dt>
              <dd>{formatMinutes(workLog.break_minutes)}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold">Observaciones</dt>
              <dd className="whitespace-pre-wrap break-words">{workLog.notes?.trim() || "Sin observaciones."}</dd>
            </div>
          </dl>
        </TableCell>
      </TableRow>
    </>
  );
}

export function EmployeeWorkLogsTable({
  workLogs,
  projects,
  weekStart,
  currentWeekStart,
  projectId,
  currentRate,
}: EmployeeWorkLogsTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const projectSelectId = useId();
  const [pending, startTransition] = useTransition();

  function navigate(nextWeek: string, nextProject?: string) {
    if (pending || (nextWeek === weekStart && nextProject === projectId)) return;

    const query = new URLSearchParams(window.location.search);
    if (nextWeek === currentWeekStart) query.delete("semana");
    else query.set("semana", nextWeek);
    if (nextProject) query.set("obra", nextProject);
    else query.delete("obra");
    const search = query.toString();
    startTransition(() => router.push(search ? `${pathname}?${search}` : pathname, { scroll: false }));
  }

  const totals = workLogs.reduce((total, workLog) => ({
    worked: total.worked + workLog.worked_minutes,
    breaks: total.breaks + workLog.break_minutes,
  }), { worked: 0, breaks: 0 });
  const indicators = [
    { label: "Jornadas registradas", value: workLogs.length },
    { label: "Horas trabajadas", value: formatMinutes(totals.worked) },
    { label: "Tiempo de descanso", value: formatMinutes(totals.breaks) },
  ];
  const range = `${formatDate(weekStart, "UTC")} – ${formatDate(getCalendarWeekEnd(weekStart), "UTC")}`;

  return (
    <div className="min-w-0 space-y-4" aria-busy={pending}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="font-semibold" aria-live="polite">{range}</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Navegación semanal">
            <Button type="button" variant="outline" size="sm" aria-disabled={pending} onClick={() => navigate(addCalendarDays(weekStart, -7), projectId)}>
              Semana anterior
            </Button>
            <Button type="button" variant="outline" size="sm" aria-disabled={pending || weekStart === currentWeekStart} onClick={() => navigate(currentWeekStart, projectId)}>
              Esta semana
            </Button>
            <Button type="button" variant="outline" size="sm" aria-disabled={pending} onClick={() => navigate(addCalendarDays(weekStart, 7), projectId)}>
              Semana siguiente
            </Button>
          </div>
        </div>
        <div className="w-full min-w-0 sm:w-64">
          <Label htmlFor={projectSelectId} className="mb-1 block">Obra</Label>
          <Select id={projectSelectId} value={projectId ?? ""} disabled={pending} onChange={(event) => navigate(weekStart, event.target.value || undefined)}>
            <option value="">Todas las obras</option>
            {projectId && !projects.some((project) => project.id === projectId) && (
              <option value={projectId}>Obra seleccionada (sin jornadas disponibles)</option>
            )}
            {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </Select>
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {indicators.map(({ label, value }) => (
          <div key={label} className="rounded-xl border border-border bg-background p-4">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {workLogs.length === 0 ? (
        projects.length === 0 ? (
          <EmptyState title="Este empleado aún no tiene jornadas registradas." />
        ) : (
          <EmptyState
            title="No hay jornadas en esta semana."
            description={projectId ? "Prueba otra semana u otra obra." : "Navega a otra semana para consultar el histórico."}
          />
        )
      ) : (
        <Table className="min-w-[760px] table-fixed" aria-label="Jornadas de la semana seleccionada">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[14%]">Fecha</TableHead>
              <TableHead className="w-[22%]">Obra</TableHead>
              <TableHead className="w-[18%]">Entrada y salida</TableHead>
              <TableHead className="w-[16%]">Horas trabajadas</TableHead>
              <TableHead className="w-[30%]">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {workLogs.map((workLog) => <WorkLogRow key={workLog.id} workLog={workLog} currentRate={currentRate} />)}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
