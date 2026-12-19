"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { EmployeePricingModel, EmployeeWorkLog } from "@/types";

import { EmployeeWorkLogForm } from "./EmployeeWorkLogForm";

interface EditEmployeeWorkLogDialogProps {
  workLog: EmployeeWorkLog;
  currentRate: { model: EmployeePricingModel; value: number } | null;
}

export function EditEmployeeWorkLogDialog({
  workLog,
  currentRate,
}: EditEmployeeWorkLogDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Editar jornada
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar jornada</DialogTitle>
        </DialogHeader>

        <EmployeeWorkLogForm
          mode="edit"
          workLog={workLog}
          currentRate={currentRate}
          onSuccess={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
