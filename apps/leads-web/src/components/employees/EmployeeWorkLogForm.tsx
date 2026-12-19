"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  createEmployeeWorkLogAction,
  type EmployeeWorkLogActionState,
  updateEmployeeWorkLogAction,
} from "@/app/actions/employee-worklogs";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/forms/Input";
import { Select } from "@/components/ui/forms/Select";
import { Textarea } from "@/components/ui/forms/Textarea";
import { toast } from "@/components/ui/toast/toast";
import { formatCurrency } from "@/lib/formatters/currency";
import type { EmployeeAssignment, EmployeePricingModel, EmployeeWorkLog } from "@/types";



interface EmployeeWorkLogFormProps {
  assignments?: EmployeeAssignment[];
  mode: "create" | "edit";
  onSuccess: () => void;
  workLog?: EmployeeWorkLog;
  currentRate?: { model: EmployeePricingModel; value: number } | null;
}

const initialState: EmployeeWorkLogActionState = {
  error: null,
  success: false,
};

function formatTime(time: string) {
  return time.slice(0, 5);
}

export function EmployeeWorkLogForm({
  assignments = [],
  mode,
  onSuccess,
  workLog,
  currentRate,
}: EmployeeWorkLogFormProps) {
  const action =
    mode === "edit" && workLog
      ? updateEmployeeWorkLogAction.bind(null, workLog.id)
      : createEmployeeWorkLogAction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const models = { hourly: "Por hora", daily: "Por jornada", monthly: "Mensual", fixed: "Fija" };
  const supportedRate = currentRate?.model === "daily" || currentRate?.model === "hourly" ? currentRate : null;
  const [correctRate, setCorrectRate] = useState(false);
  const [model, setModel] = useState<"daily" | "hourly">(supportedRate?.model === "daily" ? "daily" : "hourly");
  const [amount, setAmount] = useState(supportedRate ? String(supportedRate.value).replace(".", ",") : "");
  const savedRate = workLog?.pricing_value_snapshot;
  const savedModel = workLog?.pricing_model_snapshot;
  const activeAssignments = assignments.filter(
    (assignment) => assignment.status === "active",
  );

  const lastNotifiedState = useRef<string | null>(null);
  useEffect(() => {
    const notificationKey = `${state.success}:${state.error ?? ""}`;

    if (lastNotifiedState.current === notificationKey) {
      return;
    }

    if (state.success) {
      lastNotifiedState.current = notificationKey;

      toast.success(
        mode === "edit"
          ? "Jornada actualizada correctamente."
          : "Jornada registrada correctamente.",
      );

      onSuccess();
      return;
    }

    if (state.error) {
      lastNotifiedState.current = notificationKey;
      toast.error(state.error);
    }
  }, [mode, onSuccess, state.error, state.success]);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && <Alert variant="error">{state.error}</Alert>}
      {mode === "create" && (
        <>
          <div>
            <label
              className="mb-1 block text-sm font-medium"
              htmlFor="assignment_id"
            >
              Asignación
            </label>
            <Select id="assignment_id" name="assignment_id" required defaultValue="">
              <option value="" disabled>
                Selecciona una asignación
              </option>
              {activeAssignments.map((assignment) => (
                <option key={assignment.id} value={assignment.id}>
                  {assignment.project?.name ?? "Obra sin nombre"} · {assignment.role}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium" htmlFor="work_date">
              Fecha
            </label>
            <Input id="work_date" name="work_date" type="date" required />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-1 block text-sm font-medium" htmlFor="start_time">
            Inicio
          </label>
          <Input
            id="start_time"
            name="start_time"
            type="time"
            defaultValue={workLog ? formatTime(workLog.start_time) : ""}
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
            defaultValue={workLog ? formatTime(workLog.end_time) : ""}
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
          defaultValue={workLog?.break_minutes ?? 0}
          required
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="notes">
          Observaciones
        </label>
        <Textarea id="notes" name="notes" defaultValue={workLog?.notes ?? ""} />
      </div>

      {mode === "edit" && workLog && (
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
      )}

      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending
            ? "Guardando..."
            : mode === "edit"
              ? "Guardar cambios"
              : "Registrar jornada"}
        </Button>
      </DialogFooter>
    </form>
  );
}
