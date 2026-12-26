"use client";

import { useRef, useState, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { MaterialEditorSheet } from "@/components/materials/MaterialEditorSheet";
import { MaterialConsumptionSummary } from "../materials/MaterialConsumptionSummary";

import type {
  Material,
  MaterialConsumption,
} from "@/types";

import { MaterialConsumptionTable } from "../materials/MaterialConsumptionTable";
import { NewMaterialConsumptionSheet } from "../materials/NewMaterialConsumptionSheet";

interface MaterialConsumptionsCardProps {
  projectId: string;
  materials: Material[];
  consumptions: MaterialConsumption[];
}

export function MaterialConsumptionsCard({
  projectId,
  materials,
  consumptions,
}: MaterialConsumptionsCardProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [consumptionOpen, setConsumptionOpen] = useState(false);
  const createdMaterial = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const activeMaterials = materials.filter((material) => material.activo);

  function restoreFocus() {
    const target = trigger.current?.isConnected ? trigger.current : document.getElementById("materiales");
    target?.focus({ preventScroll: true });
  }
  const handlePrimaryAction = (event: MouseEvent<HTMLButtonElement>) => {
    trigger.current = event.currentTarget;
    if (activeMaterials.length > 0) {
      setConsumptionOpen(true);
    } else {
      setCreateOpen(true);
    }
  };

  return (
      <Card className="space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">
              Materiales consumidos
            </h2>

          <p className="text-sm text-muted">
            Gestiona todos los materiales utilizados en esta obra.
          </p>
        </div>

        {consumptions.length > 0 && (
          <Button onClick={handlePrimaryAction}>
            {activeMaterials.length > 0 ? "Añadir material" : "Crear material"}
          </Button>
        )}
      </div>

      <MaterialConsumptionSummary
        consumptions={consumptions}
      />

      {consumptions.length === 0 ? (
        <EmptyState
          title={
            activeMaterials.length === 0
              ? "Aún no tienes materiales activos."
              : "Aún no hay consumos registrados."
          }
          description={
            activeMaterials.length === 0
              ? "Crea un material para registrar su consumo en esta obra."
              : "Registra los materiales utilizados en esta obra."
          }
          action={
            <Button onClick={handlePrimaryAction}>
              {activeMaterials.length > 0
                ? "Registrar consumo"
                : "Crear material"}
            </Button>
          }
        />
      ) : (
        <MaterialConsumptionTable consumptions={consumptions} />
      )}

      {createOpen && (
        <MaterialEditorSheet
          onSuccess={() => { createdMaterial.current = true; }}
          onExternalClose={() => {
            setCreateOpen(false);
            restoreFocus();
            if (createdMaterial.current) {
              createdMaterial.current = false;
              setConsumptionOpen(true);
              router.refresh();
            }
          }}
        />
      )}

      <NewMaterialConsumptionSheet
        projectId={projectId}
        materials={activeMaterials}
        open={consumptionOpen && activeMaterials.length > 0}
        onOpenChange={setConsumptionOpen}
        onCloseAutoFocus={restoreFocus}
      />
    </Card>
  );
}
