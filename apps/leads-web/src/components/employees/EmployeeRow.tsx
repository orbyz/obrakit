
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import type { DirectoryEntry } from "@/lib/employee-directory";

import { EmployeeAvatar } from "./EmployeeAvatar";
import { EmployeeQuickActions } from "./EmployeeQuickActions";
import { EmployeeAvailabilityBadge, EmployeeCurrentProject, EmployeeCurrentRate, EmployeeWeeklyHours, employmentStatus } from "./EmployeeDirectoryFields";

export function EmployeeRow({ entry }: { entry: DirectoryEntry }) {
  const { employee, availability, projects, pricing, workedMinutes } = entry;
  const status = employmentStatus[employee.estado];
  const name = [employee.nombre, employee.apellidos].filter(Boolean).join(" ");
  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          <EmployeeAvatar firstName={employee.nombre} lastName={employee.apellidos} />
          <div className="min-w-32">
            <Link href={`/empleados/${employee.id}`} className="font-semibold text-text hover:underline">{name}</Link>
            <p className="text-sm text-muted">{employee.especialidad || "Sin especialidad"}</p>
          </div>
        </div>
      </TableCell>
      <TableCell><Badge variant={status.variant}>{status.label}</Badge></TableCell>
      <TableCell><EmployeeAvailabilityBadge value={availability} /></TableCell>
      <TableCell><div className="max-w-52"><EmployeeCurrentProject projects={projects} /></div></TableCell>
      <TableCell><EmployeeCurrentRate pricing={pricing} /></TableCell>
      <TableCell className="whitespace-nowrap"><EmployeeWeeklyHours workedMinutes={workedMinutes} /></TableCell>
      <TableCell>
        <EmployeeQuickActions employee={employee} />
      </TableCell>
    </TableRow>
  );
}
