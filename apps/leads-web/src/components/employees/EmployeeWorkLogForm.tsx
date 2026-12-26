"use client";

import { useRef, useState, type FormEvent } from "react";

import { updateEmployeeWorkLogAction } from "@/app/actions/employee-worklogs";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/forms/Input";
import { Select } from "@/components/ui/forms/Select";
import { Textarea } from "@/components/ui/forms/Textarea";
import { toast } from "@/components/ui/toast/toast";
import { formatCurrency } from "@/lib/formatters/currency";
import type { EmployeePricingModel, EmployeeWorkLog } from "@/types";



interface EmployeeWorkLogFormProps {
  workLog: EmployeeWorkLog;
  currentRate: { model: EmployeePricingModel; value: number } | null;
  onSuccess: () => void;
  onCancel: () => void;
  onPending: (pending: boolean) => void;
}

function formatTime(time: string) {
  return time.slice(0, 5);
}

export function EmployeeWorkLogForm({ workLog, currentRate, onSuccess, onCancel, onPending }: EmployeeWorkLogFormProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const models = { hourly: "Por hora", daily: "Por jornada", monthly: "Mensual", fixed: "Fija" };
  const supportedRate = currentRate?.model === "daily" || currentRate?.model === "hourly" ? currentRate : null;
  const [correctRate, setCorrectRate] = useState(false);
  const [model, setModel] = useState<"daily" | "hourly">(supportedRate?.model === "daily" ? "daily" : "hourly");
  const [amount, setAmount] = useState(supportedRate ? String(supportedRate.value).replace(".", ",") : "");
  const savedRate = workLog.pricing_value_snapshot;
  const savedModel = workLog.pricing_model_snapshot;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const data = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    onPending(true);
    setError("");
    try {
      const result = await updateEmployeeWorkLogAction(workLog.id, { error: null, success: false }, data);
      if (result.success) {
        toast.success("Jornada actualizada correctamente.");
        onSuccess();
      } else {
        setError(result.error ?? "No se pudo actualizar la jornada.");
      }
    } catch {
      setError("No se pudo actualizar la jornada. Vuelve a intentarlo.");
    } finally {
      busy.current = false;
      setPending(false);
      onPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" aria-busy={pending}>
      <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6">
        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="start_time">
              Inicio
            </label>
            <Input
              id="start_time"
              name="start_time"
              type="time"
              defaultValue={formatTime(workLog.start_time)}
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="end_time">
              Fin
            </label>
            <Input
              id="end_time"
              name="end_time"
              type="time"
              defaultValue={formatTime(workLog.end_time)}
              required
            />
          </div>
        </div>

        <div>
          <label
            className="mb-1 block text-sm font-medium"
            htmlFor="break_minutes"
          >
            Descanso (minutos)
          </label>
          <Input
            id="break_minutes"
            name="break_minutes"
            type="number"
            min="0"
            defaultValue={workLog.break_minutes}
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="notes">
            Observaciones
          </label>
          <Textarea id="notes" name="notes" defaultValue={workLog.notes ?? ""} />
        </div>

        <fieldset className="space-y-3 rounded-xl border border-border bg-background p-4">
          <legend className="px-1 text-sm font-semibold">Tarifa de esta jornada</legend>
          <p className="text-sm text-muted">
            {savedModel && savedRate != null
              ? `${models[savedModel]} · ${formatCurrency(savedRate)}`
              : "Sin tarifa guardada"}
          </p>
          {(savedModel === "fixed" || savedModel === "monthly") && (
            <p className="text-sm text-muted">Este importe requiere un reparto para calcular el coste de esta jornada.</p>
          )}
          <label className="flex items-center gap-2 text-sm font-medium">
            <input name="correct_rate" value="yes" type="checkbox" checked={correctRate}
              onChange={(event) => setCorrectRate(event.target.checked)} />
            Corregir la tarifa de esta jornada
          </label>
          {correctRate && (
            <>
              <input type="hidden" name="worklog_version" value={workLog.updated_at} />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-medium">
                  <span>Modelo de tarifa</span>
                  <Select name="agreed_rate_model" value={model}
                    onChange={(event) => setModel(event.target.value === "daily" ? "daily" : "hourly")}>
                    <option value="hourly">Por hora</option>
                    <option value="daily">Por jornada</option>
                  </Select>
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span>Importe acordado (€)</span>
                  <Input name="agreed_rate_amount" inputMode="decimal" maxLength={13} required
                    value={amount} onChange={(event) => setAmount(event.target.value)} />
                </label>
              </div>
              <p className="text-xs text-muted">El importe se aplicará solo a esta jornada al guardar.</p>
            </>
          )}
        </fieldset>

      </fieldset>
      <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
        <Button variant="outline" disabled={pending} onClick={onCancel}>Cancelar</Button>
        <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar cambios"}</Button>
      </footer>
    </form>
  );
}
