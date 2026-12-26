"use client";

import { useRef, useState, type FormEvent } from "react";

import {
  createMaterialConsumptionAction,
  type MaterialConsumptionActionState,
  updateMaterialConsumptionAction,
} from "@/app/actions/material-consumptions";

import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/forms/Input";
import { Select } from "@/components/ui/forms/Select";
import { Textarea } from "@/components/ui/forms/Textarea";

import type {
  Material,
  MaterialConsumption,
} from "@/types";

import { toast } from "@/components/ui/toast/toast";

interface MaterialConsumptionFormProps {
  projectId: string;
  materials?: Material[];
  mode: "create" | "edit";
  onSuccess: () => void;
  consumption?: MaterialConsumption;
  onCancel?: () => void;
  onPending?: (pending: boolean) => void;
}

const initialState: MaterialConsumptionActionState = {
  error: null,
  success: false,
};

export function MaterialConsumptionForm({
  projectId,
  materials = [],
  mode,
  onSuccess,
  consumption,
  onCancel,
  onPending,
}: MaterialConsumptionFormProps) {

  const action =
    mode === "edit" && consumption
      ? updateMaterialConsumptionAction.bind(null, consumption.id)
      : createMaterialConsumptionAction;

  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const activeMaterials = materials.filter((material) => material.activo);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    onPending?.(true);
    setError("");

    try {
      const result = await action(initialState, data);
      if (result.success) {
        toast.success(mode === "edit" ? "Consumo actualizado correctamente." : "Material agregado correctamente.");
        onSuccess();
      } else {
        const message = result.error ?? "No se pudo guardar el consumo.";
        if (onCancel) setError(message);
        else toast.error(message);
      }
    } catch {
      const message = "No se pudo guardar el consumo. Vuelve a intentarlo.";
      if (onCancel) setError(message);
      else toast.error(message);
    } finally {
      busy.current = false;
      setPending(false);
      onPending?.(false);
    }
  }

  if (
    mode === "create" &&
    activeMaterials.length === 0
  ) {
    return (
      <div className={onCancel ? "space-y-4 p-4 sm:px-6" : "space-y-4"}>
        <p className="text-sm text-muted">Debes tener al menos un material activo para registrar un consumo.</p>
        {onCancel && <Button variant="outline" onClick={onCancel}>Cerrar</Button>}
      </div>
    );
  }
  return (
    <form onSubmit={submit} className={onCancel ? "flex min-h-0 flex-1 flex-col" : "space-y-4"} aria-busy={pending}>
      <fieldset disabled={pending}
        className={onCancel ? "min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6" : "space-y-4"}>
        {error && <Alert variant="error">{error}</Alert>}
      {mode === "create" && (
        <>
          <input type="hidden" name="project_id" value={projectId} />

          <div>
            <label
              className="mb-1 block text-sm font-medium"
              htmlFor="material_id"
            >
              Material
            </label>

            <Select
              id="material_id"
              name="material_id"
              required
              defaultValue=""
            >
              <option value="" disabled>
                Selecciona un material
              </option>

              {activeMaterials.map((material) => (
                <option
                  key={material.id}
                  value={material.id}
                >
                  {material.nombre}
                </option>
              ))}
            </Select>
          </div>
        </>
      )}
          <div>
            <label
              className="mb-1 block text-sm font-medium"
              htmlFor="fecha"
            >
              Fecha
            </label>

            <Input
              id="fecha"
              name="fecha"
              type="date"
              defaultValue={
                consumption?.fecha ??
                new Date().toISOString().split("T")[0]
              }
              required
            />
          </div>



      <div>
        <label
          className="mb-1 block text-sm font-medium"
          htmlFor="cantidad"
        >
          Cantidad
        </label>

        <Input
          id="cantidad"
          name="cantidad"
          type="number"
          min="0.01"
          step="0.01"
          defaultValue={consumption?.cantidad ?? ""}
          required
        />
      </div>

      <div>
        <label
          className="mb-1 block text-sm font-medium"
          htmlFor="notas"
        >
          Observaciones
        </label>

        <Textarea
          id="notas"
          name="notas"
          defaultValue={consumption?.notas ?? ""}
        />
      </div>

      </fieldset>
      {onCancel ? (
        <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
          <Button variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button>
          <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Registrar consumo"}</Button>
        </footer>
      ) : (
        <DialogFooter>
          <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</Button>
        </DialogFooter>
      )}
    </form>
  );
}
