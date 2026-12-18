"use client";

import { useRef, useState, type FormEvent } from "react";

import {
  createProjectAction,
  updateProjectAction,
  type ProjectActionState,
} from "@/app/actions/projects";

import type { Project } from "@/types";

import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import {
  FormSection,
  Input,
  Label,
  Textarea,
} from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";

interface ProjectFormProps {
  project?: Project;
  onSuccess: () => void;
  onCancel: () => void;
  onGuardChange: (patch: { dirty?: boolean; pending?: boolean }) => void;
}

const initialState: ProjectActionState = { success: false, message: "" };

export function ProjectForm({ project, onSuccess, onCancel, onGuardChange }: ProjectFormProps) {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setError("");
    onGuardChange({ pending: true });

    try {
      const result = project
        ? await updateProjectAction(project.id, initialState, data)
        : await createProjectAction(initialState, data);
      if (result.success) {
        toast.success(project ? "Obra actualizada correctamente." : "Obra creada correctamente.");
        onSuccess();
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    } catch {
      const message = "No se pudo guardar la obra. Vuelve a intentarlo.";
      setError(message);
      toast.error(message);
    } finally {
      submitting.current = false;
      setPending(false);
      onGuardChange({ pending: false });
    }
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}
      onChange={() => onGuardChange({ dirty: true })}>
      <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto px-4 pb-6 sm:px-6">
        {error && <Alert variant="error">{error}</Alert>}
        <FormSection title="Información general">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="name">Nombre de la obra *</Label>
              <Input
                id="name"
                name="name"
                required
                defaultValue={project?.name ?? ""}
              />
            </div>

            <div>
              <Label htmlFor="reference">Referencia</Label>
              <Input
                id="reference"
                name="reference"
                defaultValue={project?.reference ?? ""}
              />
            </div>

            <div>
              <Label htmlFor="client_name">Cliente *</Label>
              <Input
                id="client_name"
                name="client_name"
                required
                defaultValue={project?.client_name ?? ""}
              />
            </div>

            <div>
              <Label htmlFor="client_phone">Teléfono</Label>
              <Input
                id="client_phone"
                name="client_phone"
                defaultValue={project?.client_phone ?? ""}
              />
            </div>

            <div className="md:col-span-2">
              <Label htmlFor="client_email">
                Correo electrónico
              </Label>

              <Input
                id="client_email"
                name="client_email"
                type="email"
                defaultValue={project?.client_email ?? ""}
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Ubicación">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label htmlFor="address">Dirección</Label>
              <Input
                id="address"
                name="address"
                defaultValue={project?.address ?? ""}
              />
            </div>

            <div>
              <Label htmlFor="city">Ciudad</Label>
              <Input
                id="city"
                name="city"
                defaultValue={project?.city ?? ""}
              />
            </div>

            <div>
              <Label htmlFor="postal_code">
                Código postal
              </Label>

              <Input
                id="postal_code"
                name="postal_code"
                defaultValue={project?.postal_code ?? ""}
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Planificación">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label htmlFor="planned_start_date">
                Inicio previsto
              </Label>

              <Input
                id="planned_start_date"
                name="planned_start_date"
                type="date"
                defaultValue={
                  project?.planned_start_date ?? ""
                }
              />
            </div>

            <div>
              <Label htmlFor="planned_end_date">
                Fin previsto
              </Label>

              <Input
                id="planned_end_date"
                name="planned_end_date"
                type="date"
                defaultValue={
                  project?.planned_end_date ?? ""
                }
              />
            </div>

            <div>
              <Label htmlFor="approved_budget">
                Presupuesto aprobado
              </Label>

              <Input
                id="approved_budget"
                name="approved_budget"
                type="number"
                min="0"
                step="0.01"
                defaultValue={
                  project?.approved_budget ?? ""
                }
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Observaciones">
          <Label htmlFor="notes">Notas</Label>

          <Textarea
            id="notes"
            name="notes"
            rows={4}
            defaultValue={project?.notes ?? ""}
          />
        </FormSection>

      </fieldset>
      <div className="flex flex-wrap justify-end gap-3 border-t border-border bg-surface px-4 py-4 sm:px-6">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>

        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : project ? "Guardar cambios" : "Crear obra"}
        </Button>
      </div>
    </form>
  );
}
