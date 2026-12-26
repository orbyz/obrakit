"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import type { EmployeePricingModel, EmployeeWorkLog } from "@/types";

import { EmployeeWorkLogForm } from "./EmployeeWorkLogForm";

interface EditEmployeeWorkLogSheetProps {
  workLog: EmployeeWorkLog;
  currentRate: { model: EmployeePricingModel; value: number } | null;
}

export function EditEmployeeWorkLogSheet({
  workLog,
  currentRate,
}: EditEmployeeWorkLogSheetProps) {
  const [open, setOpen] = useState(false);

  const pending = useRef(false);

  function cancel() {
    if (!pending.current) setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => next ? setOpen(true) : cancel()}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          Editar jornada
        </Button>
      </SheetTrigger>

      <SheetContent>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Editar jornada</SheetTitle>
          <SheetDescription className="mt-1">Actualiza el horario, las observaciones o la tarifa de esta jornada.</SheetDescription>
        </header>

        <EmployeeWorkLogForm
          workLog={workLog}
          currentRate={currentRate}
          onSuccess={() => setOpen(false)}
          onCancel={cancel}
          onPending={(value) => { pending.current = value; }}
        />
      </SheetContent>
    </Sheet>
  );
}
