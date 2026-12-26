import Link from "next/link";

import { getProjectAssignments } from "@/app/actions/employees";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";

import { EmployeeAssignmentSheet } from "@/components/employees/EmployeeAssignmentSheet";
import { EmployeeAssignmentEmptyAction } from "./EmployeeAssignmentEmptyAction";

interface EmployeeAssignmentsCardProps {
  projectId: string;
  tenantId: string;
  canAssignEmployees: boolean;

  employees: {
    id: string;
    nombre: string;
    apellidos: string | null;
  }[];
}

export async function EmployeeAssignmentsCard({
  projectId,
  tenantId,
  employees,
  canAssignEmployees,
}: EmployeeAssignmentsCardProps) {

  const assignments = await getProjectAssignments(tenantId, projectId);

  return (
      <Card className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Empleados asignados
          </h2>

          {canAssignEmployees && assignments.length > 0 && (
            <EmployeeAssignmentSheet
              projectId={projectId}
              employees={employees}
            />
          )}
        </div>

        {!canAssignEmployees && (
          <p className="text-sm text-muted">No se pueden añadir asignaciones a una obra cerrada.</p>
        )}

        {assignments.length === 0 ? (
          <EmptyState
            title={
              canAssignEmployees && employees.length === 0
                ? "Aún no tienes empleados disponibles."
                : "No hay empleados asignados."
            }
            description={canAssignEmployees ? (
              employees.length === 0
                ? "Crea un empleado para poder asignarlo a esta obra."
                : "Asigna empleados para comenzar el seguimiento de la obra."
            ) : undefined}
            action={canAssignEmployees && (
              <EmployeeAssignmentEmptyAction
                projectId={projectId}
                employees={employees}
              />
            )}
          />
        ) : (
          <div className="space-y-3">
            {assignments.map((assignment) => (
              <Card
                key={assignment.id}
                className="flex items-center justify-between"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">
                      {assignment.employee
                        ? [assignment.employee.nombre, assignment.employee.apellidos].filter(Boolean).join(" ")
                        : "Empleado no disponible"}
                    </p>

                    <p className="text-sm text-muted">
                      {assignment.employee?.especialidad ?? "-"}
                    </p>

                    {assignment.employee && (
                      <Link
                        href={`/empleados/${assignment.employee.id}`}
                        className="text-sm font-medium text-primary hover:underline justify-end"
                      >
                        Ver empleado
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Card>
  );
}
