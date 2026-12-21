"use client";

import { Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

import { recordEmployeePayment } from "@/app/actions/employee-payments";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/dialog/Sheet";
import { Input, Label, Select, Textarea } from "@/components/ui/forms";
import { toast } from "@/components/ui/toast/toast";
import { getPaymentPlan, parsePaymentCents, type EmployeePaymentBalance } from "@/lib/employee-payments";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import { paymentMethods } from "@/lib/general-expenses/model";

export function EmployeePaymentSheet({ employeeId, rows, today }: {
  employeeId: string;
  rows: EmployeePaymentBalance[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={(next) => { if (next) setOpen(true); }}>
      <SheetTrigger asChild><Button><Plus size={16} aria-hidden="true" />Registrar pago</Button></SheetTrigger>
      <SheetContent>
        <PaymentFields employeeId={employeeId} rows={rows} today={today} close={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

function PaymentFields({ employeeId, rows, today, close }: {
  employeeId: string;
  rows: EmployeePaymentBalance[];
  today: string;
  close: () => void;
}) {
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const paymentId = useRef<string | null>(null);
  const selected = rows.filter((row) => row.work_date <= paidOn && chosen.has(row.id));
  const pendingCents = selected.reduce((total, row) => total + (row.cost_cents ?? 0) - row.paid_cents, 0);
  const amountCents = parsePaymentCents(amount);
  const { plan, remaining } = getPaymentPlan(selected, amountCents);

  function toggle(id: string) {
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !plan.length || remaining > 0) return;
    const data = new FormData(event.currentTarget);
    const id = paymentId.current ??= crypto.randomUUID();
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const error = await recordEmployeePayment({
        id, employeeId, amount, paidOn,
        method: String(data.get("method") ?? ""),
        reference: String(data.get("reference") ?? ""),
        notes: String(data.get("notes") ?? ""),
        selected: selected.map((row) => row.id), plan,
      });
      if (error) {
        setError(error);
        return;
      }
      toast.success("Pago registrado.");
      close();
    } catch {
      setError("No se pudo confirmar el pago. Vuelve a intentarlo con los mismos datos.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <header className="shrink-0 p-4 sm:p-6">
        <SheetTitle>Registrar pago</SheetTitle>
        <SheetDescription className="mt-1">Indica qué jornadas cubre el pago que ya realizaste.</SheetDescription>
      </header>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit}>
        <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6">
          {error && <Alert variant="error">{error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">
              <span>Fecha del pago</span>
              <Input type="date" max={today} value={paidOn} onChange={(event) => {
                setPaidOn(event.target.value);
                setChosen(new Set());
              }} required />
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Método de pago</span>
              <Select name="method" required defaultValue="">
                <option value="" disabled>Selecciona un método</option>
                {Object.entries(paymentMethods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </Select>
            </label>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Jornadas pendientes</p>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {rows.map((row) => (
                <li key={row.id}>
                  <label className="flex items-start gap-3 p-3 text-sm">
                    <input type="checkbox" className="mt-1" checked={chosen.has(row.id)}
                      disabled={row.work_date > paidOn} onChange={() => toggle(row.id)} />
                    <span className="min-w-0 flex-1 break-words">
                      {formatDate(row.work_date, "UTC")} · {row.project_name ?? "Obra"}
                      {row.rate_value !== null && <span className="block text-xs text-muted">
                        {formatCurrency(row.rate_value)} / {row.rate_model === "hourly" ? "hora" : "jornada"}
                      </span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatCurrency(((row.cost_cents ?? 0) - row.paid_cents) / 100)}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-1">
            <Label htmlFor="employee-payment-amount">Importe pagado (€)</Label>
            <Input id="employee-payment-amount" inputMode="decimal" maxLength={13} required
              value={amount} onChange={(event) => setAmount(event.target.value)} />
            <p className="text-sm text-muted">Saldo seleccionado {formatCurrency(pendingCents / 100)}</p>
          </div>
          {amount !== "" && amountCents === 0 && <p className="text-sm text-danger">Introduce un importe mayor que cero con hasta dos decimales.</p>}
          {remaining > 0 && <p className="text-sm text-danger">El importe supera el saldo seleccionado.</p>}
          {plan.length > 0 && (
            <div className="rounded-lg border border-border bg-background p-3">
              <p className="mb-2 text-sm font-semibold">Reparto del pago</p>
              <dl className="space-y-1 text-sm">
                {plan.map(({ id, cents }) => {
                  const row = selected.find((item) => item.id === id);
                  if (!row) return null;
                  return <div key={id} className="flex justify-between gap-2">
                    <dt className="min-w-0 break-words">{formatDate(row.work_date, "UTC")} · {row.project_name ?? "Obra"}</dt>
                    <dd className="shrink-0 font-medium">{formatCurrency(cents / 100)}</dd>
                  </div>;
                })}
              </dl>
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="employee-payment-reference">Referencia (opcional)</Label>
            <Input id="employee-payment-reference" name="reference" maxLength={150} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="employee-payment-notes">Observaciones (opcional)</Label>
            <Textarea id="employee-payment-notes" name="notes" maxLength={1000} rows={2} />
          </div>
        </fieldset>
        <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
          <Button variant="outline" disabled={pending} onClick={close}>Cancelar</Button>
          <Button type="submit" disabled={pending || !plan.length || remaining > 0}>{pending ? "Guardando…" : "Guardar pago"}</Button>
        </footer>
      </form>
    </>
  );
}
