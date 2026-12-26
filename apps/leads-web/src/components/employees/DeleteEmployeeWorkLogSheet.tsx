"use client";

import { useState, useTransition } from "react";

import { deleteEmployeeWorkLogAction } from "@/app/actions/employee-worklogs";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { toast } from "@/components/ui/toast/toast";

interface DeleteEmployeeWorkLogSheetProps {
  workLogId: string;
}

export function DeleteEmployeeWorkLogSheet({
  workLogId,
}: DeleteEmployeeWorkLogSheetProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleDelete() {
    startTransition(async () => {
      const result = await deleteEmployeeWorkLogAction(workLogId);

      if (result.success) {
        toast.success("Jornada eliminada correctamente.");
        setOpen(false);
        return;
      }

      toast.error(result.error ?? "Error al eliminar la jornada.");
    });
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <SheetTrigger asChild>
        <Button variant="danger" size="sm">
          Eliminar jornada
        </Button>
      </SheetTrigger>

      <SheetContent>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Eliminar jornada</SheetTitle>
          <SheetDescription className="mt-1">
            ¿Deseas eliminar esta jornada? Esta acción no se puede deshacer.
          </SheetDescription>
        </header>

        <footer className="mt-auto flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancelar</Button>

          <Button
            variant="danger"
            type="button"
            disabled={pending}
            onClick={handleDelete}
          >
            {pending ? "Eliminando..." : "Eliminar"}
          </Button>
        </footer>
      </SheetContent>
    </Sheet>
  );
}
