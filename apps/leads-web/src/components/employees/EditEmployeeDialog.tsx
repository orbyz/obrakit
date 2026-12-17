"use client";

import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Employee } from "@/types";

import { EmployeeEditorSheet } from "./EmployeeEditorSheet";

interface EditEmployeeDialogProps {
  employee: Pick<Employee, "id" | "nombre">;
  onExternalClose?: () => void;
}

export function EditEmployeeDialog({ employee, onExternalClose }: EditEmployeeDialogProps) {
  return (
    <EmployeeEditorSheet mode="edit" employeeId={employee.id} onExternalClose={onExternalClose} trigger={onExternalClose ? undefined : (
      <Button variant="outline" size="sm" className="h-9 w-9 p-0" aria-label={`Editar empleado ${employee.nombre}`} title="Editar empleado">
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
    )} />
  );
}
