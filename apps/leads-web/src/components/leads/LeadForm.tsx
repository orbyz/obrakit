"use client";

import { MapPinned } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { createLeadAction, updateClosedLeadContactAction, updateLeadAction } from "@/app/actions/leads";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { FormSection, Input, Select, Textarea } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";
import type { Lead } from "@/types";

import { leadOrigins, leadTypes } from "./lead-ui";

const initialState = { error: null, success: false };

type Guard = { dirty: boolean; pending: boolean };

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-text">{label}</label>
      {children}
    </div>
  );
}

export function LeadForm({ lead, hasQuotes, onSuccess, onCancel, onGuardChange }: {
  lead?: Lead;
  hasQuotes: boolean;
  onSuccess: () => void;
  onCancel: () => void;
  onGuardChange: (patch: Partial<Guard>) => void;
}) {
  const id = useId();
  const closed = lead?.estado === "cerrado";
  const address = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function openMaps() {
    const value = address.current?.value.trim();
    const maps = "https://www.google.com/maps";
    const open = (query?: string) => window.open(query
      ? `${maps}/search/?api=1&query=${encodeURIComponent(query)}`
      : maps, "_blank", "noopener,noreferrer");

    if (value) open(value);
    else if (!navigator.geolocation) open();
    else navigator.geolocation.getCurrentPosition(
      ({ coords }) => open(`${coords.latitude},${coords.longitude}`),
      () => open(),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    setError("");
    onGuardChange({ pending: true });
    let saved = false;
    try {
      const result = lead
        ? await (closed ? updateClosedLeadContactAction : updateLeadAction)(lead.id, initialState, data)
        : await createLeadAction(initialState, data);
      saved = result.success;
      if (!saved) setError(result.error ?? "No se pudo guardar la oportunidad.");
    } catch {
      setError("No se pudo guardar la oportunidad. Vuelve a intentarlo.");
    } finally {
      submitting.current = false;
      setPending(false);
      onGuardChange({ pending: false });
    }
    if (saved) {
      onGuardChange({ dirty: false });
      toast.success(lead ? "Cambios guardados correctamente." : "Oportunidad creada correctamente.");
      onSuccess();
    }
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}
      onChange={() => onGuardChange({ dirty: true })}>
      <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto px-4 pb-6 sm:px-6">
        {error && <Alert variant="error">{error}</Alert>}
        <FormSection title="Datos del cliente">
          <Field id={`${id}-nombre`} label="Nombre del cliente">
            <Input id={`${id}-nombre`} name="nombre" defaultValue={lead?.nombre ?? ""} required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${id}-telefono`} label="Teléfono de contacto">
              <Input id={`${id}-telefono`} name="telefono" type="tel" defaultValue={lead?.telefono ?? ""} />
            </Field>
            <Field id={`${id}-email`} label="Correo electrónico">
              <Input id={`${id}-email`} name="email" type="email" defaultValue={lead?.email ?? ""} />
            </Field>
          </div>
          {!closed && (
            <>
              <Field id={`${id}-direccion`} label="Dirección de la obra">
                <div className="flex gap-2">
                  <Input id={`${id}-direccion`} name="direccion" ref={address} className="min-w-0 flex-1"
                    defaultValue={lead?.direccion ?? ""} />
                  {!lead && (
                    <Button type="button" variant="outline" aria-label="Abrir ubicación en Google Maps" onClick={openMaps}>
                      <MapPinned size={18} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </Field>
              <Field id={`${id}-zona`} label="Zona / Municipio">
                <Input id={`${id}-zona`} name="zona" defaultValue={lead?.zona ?? ""} />
              </Field>
            </>
          )}
        </FormSection>

        {!closed && (
          <>
            <FormSection title="Oportunidad">
              {hasQuotes && <p className="text-sm text-muted">Registra la aceptación del presupuesto para cerrar la oportunidad.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${id}-tipo`} label="Tipo de obra">
                  <Select id={`${id}-tipo`} name="tipo_obra" defaultValue={lead?.tipo_obra ?? ""}>
                    <option value="">No especificado</option>
                    {Object.entries(leadTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </Select>
                </Field>
                <Field id={`${id}-origen`} label="Origen">
                  <Select id={`${id}-origen`} name="origen" defaultValue={lead?.origen ?? ""}>
                    <option value="">No especificado</option>
                    {Object.entries(leadOrigins).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </Select>
                </Field>
                {lead && (
                  <>
                    <Field id={`${id}-estado`} label="Estado">
                      <Select id={`${id}-estado`} name="estado" defaultValue={lead.estado}>
                        <option value="nuevo">Nuevo</option>
                        <option value="en_curso">En curso</option>
                        {!hasQuotes && <option value="cerrado">Cerrado</option>}
                      </Select>
                    </Field>
                    <Field id={`${id}-ofertado`} label="Importe ofertado (€)">
                      <Input id={`${id}-ofertado`} name="importe_ofertado" type="number" step="0.01"
                        defaultValue={lead.importe_ofertado ?? ""} />
                    </Field>
                    {!hasQuotes && (
                      <Field id={`${id}-cerrado`} label="Importe cerrado (€)">
                        <Input id={`${id}-cerrado`} name="importe_cerrado" type="number" step="0.01"
                          defaultValue={lead.importe_cerrado ?? ""} />
                      </Field>
                    )}
                    <Field id={`${id}-perdida`} label="Motivo de pérdida">
                      <Input id={`${id}-perdida`} name="motivo_perdida" defaultValue={lead.motivo_perdida ?? ""} />
                    </Field>
                  </>
                )}
              </div>
              {lead && (
                <Field id={`${id}-notas`} label="Notas">
                  <Textarea id={`${id}-notas`} name="notas" rows={4} defaultValue={lead.notas ?? ""} />
                </Field>
              )}
            </FormSection>
            <FormSection title="Planificación">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${id}-inicio`} label="Fecha de inicio">
                  <Input id={`${id}-inicio`} name="fecha_inicio" type="date" defaultValue={lead?.fecha_inicio ?? ""} />
                </Field>
                <Field id={`${id}-dias`} label="Días estimados">
                  <Input id={`${id}-dias`} name="dias_estimados" type="number" min="1" step="1"
                    defaultValue={lead?.dias_estimados ?? ""} />
                </Field>
              </div>
            </FormSection>
          </>
        )}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3 border-t border-border bg-surface px-4 py-4 sm:px-6">
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : lead ? "Guardar cambios" : "Crear oportunidad"}
        </Button>
      </div>
    </form>
  );
}
