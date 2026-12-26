import { notFound } from "next/navigation";
import { z } from "zod";

import {
  getEmployeeAssignments,
  getProjectsForSelect,
  getCurrentEmployeeProjectCount,
} from "@/app/actions/employee-assignments";

import { getEmployeeById } from "@/app/actions/employees";
import { getEmployeeLabourCost } from "@/app/actions/labour-costs";
import { getEmployeeWorkLogs } from "@/app/actions/employee-worklogs";
import {
  EmployeeAssignmentsTable,
  EmployeeLabourCost,
  EmployeeWorkWeekSheet,
  EmployeeWorkLogsTable,
  EmployeeAssignmentSheet,
} from "@/components/employees";

import { EmployeePaymentsSection } from "@/components/employees/EmployeePaymentsSection";
import { EmployeeSummary } from "@/components/employees/EmployeeSummary";
import { Alert } from "@/components/ui/alert/Alert";
import { Card } from "@/components/ui/card";

import { getCurrentEmployeePricing } from "@/lib/employee-pricing";
import { getBusinessCalendarDate, getCalendarWeekEnd, getCalendarWeekStart } from "@/lib/formatters/calendar-week";

interface EmployeeDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ semana?: string | string[]; obra?: string | string[]; pagosDesde?: string | string[]; pagosHasta?: string | string[] }>;
}

export default async function EmployeeDetailPage({
  params,
  searchParams,
}: EmployeeDetailPageProps) {
  const [{ id }, { semana, obra, pagosDesde, pagosHasta }] = await Promise.all([params, searchParams]);
  const employee = await getEmployeeById(id);

  if (!employee) notFound();

  const businessDate = getBusinessCalendarDate();
  const currentWeekStart = getCalendarWeekStart(businessDate);
  const validDate = z.string().date();
  const requestedDate = validDate.safeParse(semana);
  const requestedWeek = requestedDate.success ? getCalendarWeekStart(requestedDate.data) : currentWeekStart;
  const weekStart = requestedWeek >= "0001-01-01" && validDate.safeParse(getCalendarWeekEnd(requestedWeek)).success
    ? requestedWeek
    : currentWeekStart;
  const requestedFrom = validDate.safeParse(pagosDesde);
  const requestedTo = validDate.safeParse(pagosHasta);
  const validPaymentRange = requestedFrom.success && requestedTo.success && requestedFrom.data <= requestedTo.data;
  const paymentFrom = validPaymentRange ? requestedFrom.data : weekStart;
  const paymentTo = validPaymentRange ? requestedTo.data : getCalendarWeekEnd(weekStart);
  const requestedProject = z.string().uuid().safeParse(obra);
  const projectId = requestedProject.success ? requestedProject.data.toLowerCase() : undefined;

  const [assignments, projects, workLogData, labourCost, currentProjectCount] = await Promise.all([
    getEmployeeAssignments(employee.tenant_id, employee.id),
    getProjectsForSelect(employee.tenant_id),
    getEmployeeWorkLogs(employee.tenant_id, employee.id, weekStart, projectId).catch((error: unknown) => {
      console.error("Could not load employee work logs", error);
      return null;
    }),
    getEmployeeLabourCost(employee.tenant_id, employee.id),
    getCurrentEmployeeProjectCount(employee.tenant_id, employee.id),
  ]);

  return (
      <div className="max-w-6xl mx-auto">
        <EmployeeSummary
          employee={employee}
          currentProjectCount={currentProjectCount}
          labourCost={labourCost}
          businessDate={businessDate}
        />

        <Card className="mb-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Asignaciones</h2>
            {projects.length > 0 ? (
              <EmployeeAssignmentSheet employeeId={employee.id} projects={projects} />
            ) : (
              <p className="text-sm text-muted">No hay obras abiertas para asignar.</p>
            )}
          </div>

          <EmployeeAssignmentsTable assignments={assignments} />
        </Card>

        <Card className="mb-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Coste de mano de obra</h2>
          </div>

          {labourCost ? (
            <EmployeeLabourCost summary={labourCost} currentWeekStart={currentWeekStart} />
          ) : (
            <Alert variant="error">No se pudo cargar el coste de mano de obra completo. Vuelve a cargar la página.</Alert>
          )}
        </Card>

        <Card id="jornadas" className="scroll-mt-24">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">Jornadas de trabajo</h2>
            <EmployeeWorkWeekSheet assignments={assignments} initialWeekStart={weekStart} />
          </div>

          {workLogData ? (
            <EmployeeWorkLogsTable
              {...workLogData}
              currentRate={getCurrentEmployeePricing(employee)}
              weekStart={weekStart}
              currentWeekStart={currentWeekStart}
              projectId={projectId}
            />
          ) : (
            <Alert variant="error">No se pudieron cargar las jornadas y sus filtros. Vuelve a cargar la página.</Alert>
          )}
        </Card>
        <EmployeePaymentsSection employeeId={employee.id} from={paymentFrom} to={paymentTo}
          today={businessDate} week={weekStart} projectId={projectId} />
      </div>
  );
}
