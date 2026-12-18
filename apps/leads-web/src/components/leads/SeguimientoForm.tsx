"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import { createSeguimientoAction } from "@/app/actions/seguimientos";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";

import { followUpLabels } from "./lead-ui";

export default function SeguimientoForm({ leadId }: { leadId: string }) {
  const id = useId();
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    saving.current = true;
    setPending(true);
    setError("");
    try {
      const result = await createSeguimientoAction(leadId, { error: null, success: false }, data);
      if (result.success) {
        form.reset();
        toast.success("Seguimiento registrado.");
      } else {
        setError(result.error ?? "No se pudo guardar el seguimiento.");
      }
    } catch {
      setError("No se pudo guardar el seguimiento. Vuelve a intentarlo.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-surface-muted p-4">
      <fieldset disabled={pending} className="min-w-0 space-y-3">
        {error && <Alert variant="error">{error}</Alert>}
        <div>
          <Label htmlFor={`${id}-tipo`}>Tipo de seguimiento</Label>
          <Select id={`${id}-tipo`} name="tipo" required defaultValue="">
            <option value="">Selecciona un tipo</option>
            {Object.entries(followUpLabels).map(([value, label]) => (
              <option key={value} value={value}>{value === "presupuesto" ? "Presupuesto enviado" : label}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`${id}-descripcion`}>Descripción</Label>
          <Textarea id={`${id}-descripcion`} name="descripcion" required rows={3}
            placeholder="Ej. El cliente confirma la visita del jueves." />
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="secondary">{pending ? "Guardando…" : "Añadir seguimiento"}</Button>
        </div>
      </fieldset>
    </form>
  );
}
