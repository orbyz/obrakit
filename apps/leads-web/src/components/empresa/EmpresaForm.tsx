"use client";

import { Pencil, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { updateTenantAction } from "@/app/actions/tenant";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Input, Label, Select } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";

import type { CompanyField } from "./company-sections";

export default function EmpresaForm({ title, fields, initialField, issue }: {
  title: string;
  fields: (CompanyField & { value: string })[];
  initialField?: CompanyField["name"];
  issue?: string;
}) {
  const [open, setOpen] = useState(Boolean(initialField));
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const guard = useRef({ dirty: false, pending: false });
  const closeButton = useRef<HTMLButtonElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (confirm) {
      keepEditing.current?.focus();
    } else if (previousFocus.current) {
      const target = previousFocus.current;
      previousFocus.current = null;
      (target.isConnected && !target.matches(":disabled") ? target : closeButton.current)?.focus();
    }
  }, [confirm]);

  function close() {
    previousFocus.current = null;
    setOpen(false);
    setConfirm(false);
    setError("");
  }

  function requestClose() {
    if (guard.current.pending) return;
    if (!guard.current.dirty) {
      close();
    } else if (!confirm) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setConfirm(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (guard.current.pending) return;
    const data = new FormData(event.currentTarget);
    if (data.get("tipo_entidad") === "") data.delete("tipo_entidad");
    guard.current.pending = true;
    setPending(true);
    setError("");

    try {
      const result = await updateTenantAction({ error: null, success: false }, data);
      if (result.success) {
        guard.current.dirty = false;
        toast.success("Cambios guardados correctamente.");
        close();
      } else {
        setError(result.error ?? "No se pudo guardar este bloque.");
      }
    } catch {
      setError("No se pudo guardar este bloque. Vuelve a intentarlo.");
    } finally {
      guard.current.pending = false;
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (next) {
        guard.current = { dirty: false, pending: false };
        setOpen(true);
      } else {
        requestClose();
      }
    }}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Editar ${title.toLowerCase()}`}>
          <Pencil size={15} aria-hidden="true" /> Editar
        </Button>
      </SheetTrigger>
      <SheetContent ref={content}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const field = initialField && content.current?.querySelector<HTMLElement>(`[name="${initialField}"]`);
          (field || closeButton.current)?.focus();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (confirm) setConfirm(false);
          else requestClose();
        }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
          <div>
            <SheetTitle>Editar {title.toLowerCase()}</SheetTitle>
            <SheetDescription className="mt-1">Guarda los cambios de este bloque.</SheetDescription>
          </div>
          <Button ref={closeButton} variant="outline" size="sm" className="size-9 shrink-0 p-0"
            onClick={requestClose} aria-label="Cerrar editor">
            <X size={18} aria-hidden="true" />
          </Button>
        </header>
        {confirm && (
          <div role="group" aria-label="Confirmación de descarte"
            className="mx-4 mb-3 shrink-0 space-y-3 rounded-lg border border-border bg-surface-muted p-3 sm:mx-6">
            <p className="text-sm font-semibold">¿Descartar los cambios sin guardar?</p>
            <div className="flex flex-wrap gap-2">
              <Button ref={keepEditing} size="sm" variant="outline" onClick={() => setConfirm(false)}>Seguir editando</Button>
              <Button size="sm" variant="danger" onClick={close}>Descartar cambios</Button>
            </div>
          </div>
        )}
        <form inert={confirm} onSubmit={submit} onChange={() => { guard.current.dirty = true; }}
          className="flex min-h-0 flex-1 flex-col">
          <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-6">
            {error && <Alert variant="error" className="mb-4">{error}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(({ name, label, value, type, maxLength, autoComplete, wide }) => {
                const id = `empresa-${name}`;
                const hint = name === initialField && issue ? issue : undefined;
                return (
                  <div key={name} className={wide ? "min-w-0 space-y-1 sm:col-span-2" : "min-w-0 space-y-1"}>
                    <Label htmlFor={id}>{label}</Label>
                    {name === "tipo_entidad" ? (
                      <Select id={id} name={name} defaultValue={value}>
                        <option value="" disabled>Sin indicar</option>
                        <option value="autonomo">Autónomo</option>
                        <option value="empresa">Empresa</option>
                      </Select>
                    ) : (
                      <Input id={id} name={name} defaultValue={value} type={type ?? "text"} maxLength={maxLength}
                        autoComplete={autoComplete} required={name === "nombre_legal"}
                        aria-describedby={hint ? `${id}-aviso` : undefined} />
                    )}
                    {hint && <p id={`${id}-aviso`} className="text-sm text-muted">{hint}</p>}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-wrap justify-end gap-3 border-t border-border bg-surface px-4 py-4 sm:px-6">
            <Button type="button" variant="outline" disabled={pending} onClick={requestClose}>Cancelar</Button>
            <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
