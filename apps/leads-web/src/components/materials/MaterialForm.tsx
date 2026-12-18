"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import {
  createMaterialAction,
  updateMaterialAction,
  type MaterialActionState,
} from "@/app/actions/materials";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";
import type { Material } from "@/types";

import { MATERIAL_CATEGORY_OPTIONS } from "./material-categories";
import { MATERIAL_UNIT_LABELS } from "./material-units";

const initialState: MaterialActionState = { error: null, success: false };

type MaterialFormGuard = { dirty: boolean; pending: boolean };

interface MaterialFormProps {
  material?: Material;
  onSuccess?: () => void;
  sheet?: {
    onCancel: () => void;
    onGuardChange: (patch: Partial<MaterialFormGuard>) => void;
  };
}

export function MaterialForm({ material, onSuccess, sheet }: MaterialFormProps) {
  const id = useId();
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setError(null);
    sheet?.onGuardChange({ pending: true });

    let saved = false;
    try {
      const result = material
        ? await updateMaterialAction(material.id, initialState, data)
        : await createMaterialAction(initialState, data);
      saved = result.success;
      if (!saved) setError(result.error ?? "No se pudo guardar el material.");
    } catch {
      setError("No se pudo guardar el material. Vuelve a intentarlo.");
    } finally {
      submitting.current = false;
      setPending(false);
      sheet?.onGuardChange({ pending: false });
    }

    if (saved) {
      sheet?.onGuardChange({ dirty: false });
      toast.success(material ? "Material actualizado correctamente." : "Material creado correctamente.");
      onSuccess?.();
    }
  }

  return (
    <form onSubmit={submit} onChange={() => sheet?.onGuardChange({ dirty: true })}
      className={sheet ? "flex min-h-0 flex-1 flex-col" : "space-y-4"}>
      <fieldset disabled={pending}
        className={sheet ? "min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6" : "space-y-4"}>
        {error && <Alert variant="error">{error}</Alert>}
        <div>
          <Label htmlFor={`${id}-nombre`}>Nombre</Label>
          <Input id={`${id}-nombre`} name="nombre" defaultValue={material?.nombre ?? ""} required />
        </div>
        <div>
          <Label htmlFor={`${id}-descripcion`}>Descripción</Label>
          <Input id={`${id}-descripcion`} name="descripcion" defaultValue={material?.descripcion ?? ""} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-categoria`}>Categoría</Label>
            <Select id={`${id}-categoria`} name="categoria" defaultValue={material?.categoria ?? "otro"}>
              {MATERIAL_CATEGORY_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor={`${id}-unidad`}>Unidad</Label>
            <Select id={`${id}-unidad`} name="unidad_base" defaultValue={material?.unidad_base ?? "und"}>
              {Object.entries(MATERIAL_UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor={`${id}-precio`}>Precio habitual (€)</Label>
          <Input id={`${id}-precio`} name="precio_habitual" type="number" min="0" step="0.01"
            defaultValue={material?.precio_habitual ?? ""} required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${id}-marca`}>Marca</Label>
            <Input id={`${id}-marca`} name="marca" defaultValue={material?.marca ?? ""} />
          </div>
          <div>
            <Label htmlFor={`${id}-referencia`}>Referencia</Label>
            <Input id={`${id}-referencia`} name="referencia" defaultValue={material?.referencia ?? ""} />
          </div>
        </div>
      </fieldset>
      <div className={sheet ? "flex flex-wrap justify-end gap-3 border-t border-border bg-surface px-4 py-4 sm:px-6" : undefined}>
        {sheet && <Button variant="outline" type="button" disabled={pending} onClick={sheet.onCancel}>Cancelar</Button>}
        <Button type="submit" disabled={pending} className={sheet ? undefined : "w-full"}>
          {pending ? "Guardando…" : material ? "Actualizar material" : "Guardar material"}
        </Button>
      </div>
    </form>
  );
}
