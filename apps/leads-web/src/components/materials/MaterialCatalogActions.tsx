"use client";

import { RotateCcw } from "lucide-react";
import { useTransition } from "react";

import { reactivateMaterialAction } from "@/app/actions/materials";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast/toast";
import type { Material } from "@/types";

import { DeactivateMaterialDialog } from "./DeactivateMaterialDialog";
import { MaterialEditorSheet } from "./MaterialEditorSheet";

export function MaterialCatalogActions({ material }: { material: Pick<Material, "id" | "nombre" | "activo"> }) {
  const { id, nombre, activo } = material;
  const [pending, startTransition] = useTransition();

  function reactivate() {
    startTransition(async () => {
      try {
        const result = await reactivateMaterialAction(id);
        if (result.success) toast.success("Material reactivado correctamente.");
        else toast.error(result.error ?? "Error al reactivar el material.");
      } catch {
        toast.error("No se pudo reactivar el material. Vuelve a intentarlo.");
      }
    });
  }

  return (
    <div role="group" aria-label={`Acciones de ${nombre}`} className="flex flex-wrap gap-2">
      {activo ? (
        <>
          <MaterialEditorSheet selection={{ id, nombre }} />
          <DeactivateMaterialDialog material={{ id, nombre }} />
        </>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={reactivate}
          className="size-9 p-0" aria-label={`Reactivar material ${nombre}`} title="Reactivar material">
          <RotateCcw size={16} aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
