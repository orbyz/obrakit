import type { DirectoryEntry } from "@/lib/employee-directory";

import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { EmployeeRow } from "./EmployeeRow";

interface EmployeeTableProps {
  employees: DirectoryEntry[];
}

export function EmployeeTable({ employees }: EmployeeTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Empleado</TableHead>
          <TableHead>Estado laboral</TableHead>
          <TableHead>Disponibilidad</TableHead>
          <TableHead>Obra actual</TableHead>
          <TableHead>Tarifa actual</TableHead>
          <TableHead>Esta semana</TableHead>
          <TableHead>Acciones</TableHead>
        </TableRow>
      </TableHeader>

      <TableBody>
        {employees.map((entry) => <EmployeeRow key={entry.employee.id} entry={entry} />)}
      </TableBody>
    </Table>
  );
}
