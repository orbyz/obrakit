"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/dialog/Sheet";
import type { Material } from "@/types";

import { MaterialConsumptionForm } from "./MaterialConsumptionForm";

export function NewMaterialConsumptionSheet({ projectId, materials, open, onOpenChange, onCloseAutoFocus }: {
  projectId: string;
  materials: Material[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: () => void;
}) {
  const router = useRouter();
  const busy = useRef(false);

  function cancel() {
    if (!busy.current) onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={(next) => next ? onOpenChange(true) : cancel()}>
      <SheetContent onCloseAutoFocus={(event) => { event.preventDefault(); onCloseAutoFocus(); }}>
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>Registrar consumo de material</SheetTitle>
          <SheetDescription className="mt-1">Selecciona un material del catálogo e indica la cantidad utilizada en esta obra.</SheetDescription>
        </header>
        <MaterialConsumptionForm
          mode="create"
          projectId={projectId}
          materials={materials}
          onCancel={cancel}
          onPending={(pending) => { busy.current = pending; }}
          onSuccess={() => { onOpenChange(false); router.refresh(); }}
        />
      </SheetContent>
    </Sheet>
  );
}
