"use client";

import { useRef, useState } from "react";

import GastoForm from "@/components/gastos/GastoForm";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";

export function NewProjectExpenseSheet({ projectId, onSuccess }: {
  projectId: string;
  onSuccess?: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const busy = useRef(false);

  function cancel() {
    if (!busy.current) setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => next ? setOpen(true) : cancel()}>
      <SheetTrigger asChild><Button>Nuevo gasto</Button></SheetTrigger>
      <SheetContent>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Registrar gasto</SheetTitle>
          <SheetDescription className="mt-1">Indica el concepto, el importe y la fecha del gasto de esta obra.</SheetDescription>
        </header>
        <GastoForm
          projectIdFijo={projectId}
          onCancel={cancel}
          onPending={(pending) => { busy.current = pending; }}
          onSuccess={() => { setOpen(false); return onSuccess?.(); }}
        />
      </SheetContent>
    </Sheet>
  );
}
