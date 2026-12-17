"use client";

import { useId, useRef, useState, type FormEvent } from "react";

import { createEmployeeAction, updateEmployeeAction } from "@/app/actions/employees";
import { Alert } from "@/components/ui/alert/Alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/forms";
import { Tabs } from "@/components/ui/tabs/Tabs";
import { toast } from "@/components/ui/toast/toast";
import { employeeContactFields, employeeContactLimits, employeeFormSchema, type EmployeeFormField } from "@/lib/employee-form-schema";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import type { Employee, EmployeePricingModel } from "@/types";

import { EmployeeAvatar } from "./EmployeeAvatar";
import { employmentStatus, getEmployeeAvailability } from "./EmployeeDirectoryFields";

export type EditableEmployee = Pick<Employee, "id" | "nombre" | "apellidos" | "especialidad" | "tipo_contrato" | "pricing_model" | "hourly_rate" | "daily_rate" | "monthly_salary" | "fixed_rate" | "coste_hora">;
export type EmployeeFormGuard = { dirty: boolean; pending: boolean };

type EmployeeFormData = EditableEmployee & Partial<Pick<Employee, "estado" | "telefono" | "email" | "direccion" | "fecha_alta">> & { currentProjectCount?: number | null };

const contactInputs = {
  telefono: { type: "tel", autoComplete: "tel" },
  email: { type: "email", autoComplete: "email" },
  direccion: { type: "text", autoComplete: "street-address" },
} as const;

type Section = "personal" | "laboral" | "economico";
const sections: { value: Section; label: string }[] = [
  { value: "personal", label: "Personal" }, { value: "laboral", label: "Laboral" }, { value: "economico", label: "Económico" },
];
const fieldSection: Record<EmployeeFormField, Section> = {
  nombre: "personal", apellidos: "personal", telefono: "personal", email: "personal", direccion: "personal",
  especialidad: "laboral", tipo_contrato: "laboral",
  pricing_model: "economico", hourly_rate: "economico", daily_rate: "economico", monthly_salary: "economico", fixed_rate: "economico",
};
const models = {
  hourly: { name: "hourly_rate", label: "Por hora", rate: "Tarifa por hora", unit: "/ hora" },
  daily: { name: "daily_rate", label: "Por jornada", rate: "Tarifa por jornada", unit: "/ jornada" },
  monthly: { name: "monthly_salary", label: "Mensual", rate: "Salario mensual", unit: "/ mes" },
  fixed: { name: "fixed_rate", label: "Fijo", rate: "Importe fijo", unit: "" },
} as const;
const legacyRateLabels = { hourly: "€/hora", daily: "€/día", monthly: "Salario mensual", fixed: "Precio fijo" };
const contracts = { empleado: "Empleado", autonomo: "Autónomo", temporal: "Temporal", subcontrata: "Subcontrata" };

function initialValues(employee?: EmployeeFormData): Record<EmployeeFormField, string> {
  return {
    nombre: employee?.nombre ?? "", apellidos: employee?.apellidos ?? "", especialidad: employee?.especialidad ?? "",
    telefono: employee?.telefono ?? "", email: employee?.email ?? "", direccion: employee?.direccion ?? "",
    tipo_contrato: employee?.tipo_contrato ?? "empleado", pricing_model: employee?.pricing_model ?? "hourly",
    hourly_rate: String(employee?.hourly_rate ?? employee?.coste_hora ?? ""), daily_rate: String(employee?.daily_rate ?? ""),
    monthly_salary: String(employee?.monthly_salary ?? ""), fixed_rate: String(employee?.fixed_rate ?? ""),
  };
}

type FieldErrors = Partial<Record<EmployeeFormField, string>>;

interface EmployeeFormProps {
  mode?: "create" | "edit";
  employee?: EmployeeFormData;
  onSuccess?: () => void;
  sheet?: { onGuardChange: (patch: Partial<EmployeeFormGuard>) => void; onCancel: () => void };
}

export function EmployeeForm({ mode = "create", employee, onSuccess, sheet }: EmployeeFormProps) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => initialValues(employee));
  const [values, setValues] = useState(initial);
  const [section, setSection] = useState<Section>("personal");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string>();
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const pricing = models[values.pricing_model as EmployeePricingModel];
  const rate = values[pricing.name];
  const knownRate = rate !== "" && Number.isFinite(Number(rate)) && Number(rate) >= 0;
  const name = [values.nombre.trim(), values.apellidos.trim()].filter(Boolean).join(" ");
  const status = employee?.estado ? employmentStatus[employee.estado] : null;
  const availability = employee?.estado ? getEmployeeAvailability(employee.estado, employee.currentProjectCount ?? null) : null;

  function update(field: EmployeeFormField, value: string) {
    const next = { ...values, [field]: value };
    sheet?.onGuardChange({ dirty: Object.entries(next).some(([key, text]) => initial[key as EmployeeFormField] !== text) });
    setValues(next);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setServerError(undefined);
  }

  function reveal(field: EmployeeFormField) {
    setSection(fieldSection[field]);
    requestAnimationFrame(() => {
      const target = form.current?.elements.namedItem(field);
      if (target instanceof HTMLElement) target.focus();
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setServerError(undefined);
    // Keep unsaved drafts for all models, but send only the selected rate.
    const payload = { ...values, hourly_rate: "", daily_rate: "", monthly_salary: "", fixed_rate: "", [pricing.name]: rate };
    // The creation dialog in Obras does not collect contact details.
    if (!sheet) {
      for (const field of employeeContactFields) delete (payload as Partial<typeof payload>)[field];
    }
    const result = employeeFormSchema.safeParse(payload);
    const rateInput = form.current?.elements.namedItem(pricing.name);
    const nextErrors: FieldErrors = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as EmployeeFormField;
        nextErrors[field] ??= issue.message;
      }
    }
    if (rateInput instanceof HTMLInputElement && rateInput.validity.badInput) nextErrors[pricing.name] = "El importe debe ser un número válido.";
    setErrors(nextErrors);
    const first = Object.keys(nextErrors)[0] as EmployeeFormField | undefined;
    if (first) {
      reveal(first);
      if (!sheet) toast.error(nextErrors[first] ?? "Revisa los datos del empleado.");
      return;
    }

    const data = new FormData();
    for (const [field, value] of Object.entries(payload)) data.set(field, value);
    submitting.current = true;
    sheet?.onGuardChange({ pending: true });
    setPending(true);
    let saved = false;
    try {
      const state = mode === "edit" && employee
        ? await updateEmployeeAction(employee.id, { error: null, success: false }, data)
        : await createEmployeeAction({ error: null, success: false }, data);
      saved = state.success;
      if (!saved) {
        const message = state.error ?? "No se pudo guardar el empleado.";
        if (state.field) {
          setErrors({ [state.field]: message });
          reveal(state.field);
        } else setServerError(message);
        toast.error(message);
      }
    } catch {
      const message = "No se pudo guardar el empleado. Vuelve a intentarlo.";
      setServerError(message);
      toast.error(message);
    } finally {
      submitting.current = false;
      sheet?.onGuardChange({ pending: false });
      setPending(false);
    }
    if (saved) {
      sheet?.onGuardChange({ dirty: false });
      toast.success(mode === "edit" ? "Empleado actualizado correctamente." : "Empleado creado correctamente.");
      onSuccess?.();
    }
  }

  function input(field: EmployeeFormField, label: string, isRate = false) {
    const fieldId = `${id}-${field}`;
    const contact = field === "telefono" || field === "email" || field === "direccion" ? field : null;
    return (
      <div>
        <Label htmlFor={fieldId}>{label}</Label>
        <Input id={fieldId} name={field} value={values[field]} onChange={(event) => update(field, event.target.value)} disabled={pending}
          type={contact ? contactInputs[contact].type : isRate ? "number" : "text"}
          autoComplete={contact ? contactInputs[contact].autoComplete : undefined}
          maxLength={contact ? employeeContactLimits[contact] : undefined}
          min={isRate ? 0 : undefined} step={isRate ? (sheet ? "any" : "0.01") : undefined}
          required={field === "nombre" || (!sheet && field === "apellidos")}
          aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${fieldId}-error` : undefined} />
        {errors[field] && <p id={`${fieldId}-error`} className="mt-1 text-sm text-danger" role="alert">{errors[field]}</p>}
      </div>
    );
  }

  function select(field: "tipo_contrato" | "pricing_model", label: string, options: [string, string][]) {
    const fieldId = `${id}-${field}`;
    return (
      <div>
        <Label htmlFor={fieldId}>{label}</Label>
        <Select id={fieldId} name={field} value={values[field]} onChange={(event) => update(field, event.target.value)} disabled={pending}
          aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${fieldId}-error` : undefined}>
          {options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </Select>
        {errors[field] && <p id={`${fieldId}-error`} role="alert" className="mt-1 text-sm text-danger">{errors[field]}</p>}
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} noValidate={Boolean(sheet)} className={sheet ? "flex min-h-0 flex-1 flex-col" : "space-y-4"} aria-busy={pending}>
      {sheet && (
        <div className="shrink-0 border-b border-border px-4 pb-4 sm:px-6">
          <div className="flex items-center gap-3 rounded-xl bg-surface-muted p-3">
            <EmployeeAvatar firstName={values.nombre} lastName={values.apellidos} large />
            <div className="min-w-0">
              <p className="truncate font-semibold" title={name || undefined}>{name || "Nombre del empleado"}</p>
              <p className="truncate text-sm text-muted">{values.especialidad.trim() || "Sin especialidad"}</p>
              {status && <Badge className="mt-1" variant={status.variant}>{status.label}</Badge>}
            </div>
          </div>
        </div>
      )}
      <div className={sheet ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6" : "space-y-4"}>
        {sheet && <Tabs value={section} items={sections} onChange={setSection} />}
        {serverError && <Alert variant="error" className="mb-4">{serverError}</Alert>}
        <div hidden={Boolean(sheet) && section !== "personal"} className="space-y-4">
          {input("nombre", "Nombre")}
          {input("apellidos", "Apellidos")}
          {sheet && (
            <fieldset className="space-y-4 border-t border-border pt-3">
              <legend className="pr-2 text-sm font-semibold text-text">Contacto (opcional)</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {input("telefono", "Teléfono")}
                {input("email", "Correo electrónico")}
              </div>
              {input("direccion", "Dirección")}
            </fieldset>
          )}
        </div>
        <div hidden={Boolean(sheet) && section !== "laboral"} className="space-y-4">
          {input("especialidad", "Especialidad")}
          {select("tipo_contrato", "Tipo de contrato", Object.entries(contracts))}
          {sheet && status && availability && (
            <dl className="grid gap-3 rounded-xl border border-border bg-surface-muted p-4 sm:grid-cols-2">
              <div><dt className="text-sm text-muted">Estado laboral</dt><dd className="mt-1"><Badge variant={status.variant}>{status.label}</Badge></dd></div>
              <div><dt className="text-sm text-muted">Disponibilidad operativa</dt><dd className="mt-1"><Badge variant={availability.variant}>{availability.label}</Badge></dd></div>
              <div><dt className="text-sm text-muted">Fecha de alta</dt><dd className="mt-1 text-sm font-medium">{employee?.fecha_alta ? formatDate(employee.fecha_alta, "UTC") : "Sin indicar"}</dd></div>
            </dl>
          )}
        </div>
        <div hidden={Boolean(sheet) && section !== "economico"} className="space-y-4">
          {select("pricing_model", sheet ? "Modelo de remuneración" : "Modelo de tarificación", Object.entries(models).map(([key, model]) => [key, !sheet && key === "daily" ? "Por día" : !sheet && key === "fixed" ? "Precio fijo" : model.label]))}
          {input(pricing.name, sheet ? pricing.rate : legacyRateLabels[values.pricing_model as EmployeePricingModel], true)}
          {sheet && (
            <div className="rounded-xl border border-border bg-surface-muted p-4">
              <p className="text-sm text-muted">Tarifa acordada</p>
              <p className="mt-1 font-semibold">{knownRate ? formatCurrency(Number(rate)) : "Sin tarifa configurada"}{knownRate && pricing.unit && <span className="ml-1 text-sm font-normal text-muted">{pricing.unit}</span>}</p>
              <p className="mt-2 text-sm text-muted">Modificar la tarifa no altera los costes históricos.</p>
            </div>
          )}
        </div>
      </div>
      <div className={sheet ? "flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-surface px-4 py-4 sm:px-6" : undefined}>
        {sheet && <Button variant="outline" disabled={pending} onClick={sheet.onCancel}>Cancelar</Button>}
        <Button type="submit" disabled={pending} className={sheet ? undefined : "w-full"}>
          {pending ? "Guardando…" : sheet ? mode === "edit" ? "Guardar cambios" : "Crear empleado" : "Guardar empleado"}
        </Button>
      </div>
    </form>
  );
}
