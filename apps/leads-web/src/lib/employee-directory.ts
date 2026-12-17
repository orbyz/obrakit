import { getCurrentEmployeePricing } from "@/lib/employee-pricing";
import type { Employee } from "@/types";

export type DirectoryEmployee = Pick<Employee, "id" | "nombre" | "apellidos" | "especialidad" | "estado" | "tipo_contrato" | "pricing_model" | "hourly_rate" | "daily_rate" | "monthly_salary" | "fixed_rate" | "coste_hora">;
export type EmployeeAvailability = "available" | "assigned" | "unavailable";
export interface DirectoryEntry {
  employee: DirectoryEmployee;
  availability: EmployeeAvailability;
  projects: { id: string; name: string | null }[];
  pricing: ReturnType<typeof getCurrentEmployeePricing>;
  workedMinutes: number | null;
}

export function buildEmployeeDirectory(
  employees: DirectoryEmployee[],
  assignments: { employee_id: string; project_id: string; project: { name: string } | null }[],
  workLogs: { employee_id: string; worked_minutes: number }[],
): DirectoryEntry[] {
  const projectsByEmployee = new Map<string, Map<string, string | null>>();
  const minutesByEmployee = new Map<string, number>();
  for (const { employee_id, project_id, project } of assignments) {
    const projects = projectsByEmployee.get(employee_id) ?? new Map();
    projects.set(project_id, project?.name ?? null);
    projectsByEmployee.set(employee_id, projects);
  }
  for (const row of workLogs) {
    minutesByEmployee.set(row.employee_id, (minutesByEmployee.get(row.employee_id) ?? 0) + row.worked_minutes);
  }

  return employees.map<DirectoryEntry>((employee) => {
    const projects = [...(projectsByEmployee.get(employee.id) ?? [])]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? "").localeCompare(b.name ?? "", "es") || a.id.localeCompare(b.id));
    return {
      employee,
      projects,
      availability: employee.estado !== "activo" ? "unavailable" : projects.length ? "assigned" : "available",
      pricing: getCurrentEmployeePricing(employee),
      workedMinutes: minutesByEmployee.get(employee.id) ?? null,
    };
  }).sort((a, b) => a.employee.nombre.localeCompare(b.employee.nombre, "es") ||
    (a.employee.apellidos ?? "").localeCompare(b.employee.apellidos ?? "", "es") || a.employee.id.localeCompare(b.employee.id));
}
