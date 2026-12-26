"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { EmployeeEditorSheet } from "@/components/employees/EmployeeEditorSheet";
import { Button } from "@/components/ui/button";

import { EmployeeAssignmentSheet } from "@/components/employees/EmployeeAssignmentSheet";

interface EmployeeAssignmentEmptyActionProps {
  projectId: string;
  employees: { id: string; nombre: string; apellidos: string | null }[];
}

export function EmployeeAssignmentEmptyAction({ projectId, employees }: EmployeeAssignmentEmptyActionProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const createdEmployee = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const hasEmployees = employees.length > 0;

  function restoreFocus() {
    const target = trigger.current ?? document.getElementById("equipo");
    target?.focus({ preventScroll: true });
  }

  return (
    <>
      <Button ref={trigger} onClick={() => hasEmployees ? setAssignmentOpen(true) : setCreateOpen(true)}>
        {hasEmployees ? "Asignar empleado" : "Crear empleado"}
      </Button>

      {createOpen && (
        <EmployeeEditorSheet
          mode="create"
          onSuccess={() => { createdEmployee.current = true; }}
          onExternalClose={() => {
            setCreateOpen(false);
            restoreFocus();
            if (createdEmployee.current) {
              createdEmployee.current = false;
              setAssignmentOpen(true);
              router.refresh();
            }
          }}
        />
      )}

      <EmployeeAssignmentSheet
        projectId={projectId}
        employees={employees}
        open={assignmentOpen && hasEmployees}
        onOpenChange={setAssignmentOpen}
        onCloseAutoFocus={restoreFocus}
      />
    </>
  );
}
