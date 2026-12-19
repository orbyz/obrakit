"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";

import {
  deleteGeneralExpenseAction,
  saveGeneralExpenseAction,
} from "@/app/actions/general-expenses";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/dialog/Sheet";
import { Input, Label, Select, Textarea } from "@/components/ui/forms";
import {
  expenseCategories,
  paymentMethods,
  type GeneralExpense,
} from "@/lib/general-expenses/model";

function Field({
  name,
  label,
  children,
}: {
  name: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <Label htmlFor={name}>{label}</Label>
      {children}
    </div>
  );
}

export function GeneralExpenseDialog({
  expense,
  today,
  onClose,
  onSuccess,
  restoreFocus,
}: {
  expense: GeneralExpense | null;
  today: string;
  onClose: () => void;
  onSuccess: (message: string, expenseDate?: string) => void;
  restoreFocus: () => void;
}) {
  const [paid, setPaid] = useState(Boolean(expense?.payment_date));
  const [paymentDate, setPaymentDate] = useState(
    expense?.payment_date ?? today,
  );
  const [paymentMethod, setPaymentMethod] = useState(
    expense?.payment_method ?? "",
  );
  const [confirmation, setConfirmation] = useState<"delete" | "discard" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const dirty = useRef(false);
  const draftId = useRef<string | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const title = expense ? "Editar gasto" : "Nuevo gasto";

  useEffect(() => {
    if (confirmation) {
      backButton.current?.focus();
    } else {
      previousFocus.current?.focus();
      previousFocus.current = null;
    }
  }, [confirmation]);

  function confirm(next: "delete" | "discard") {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError(null);
    setConfirmation(next);
  }

  function requestClose() {
    if (busy.current) return;
    if (confirmation) {
      setError(null);
      setConfirmation(null);
    } else if (dirty.current) {
      confirm("discard");
    } else {
      onClose();
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const id = expense?.id ?? (draftId.current ??= crypto.randomUUID());
    busy.current = true;
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveGeneralExpenseAction(id, !expense, form);
        if (result) {
          setError(result);
          return;
        }
        onSuccess(expense ? "Gasto actualizado." : "Gasto registrado.", String(form.get("expense_date")));
      } catch {
        setError("No se pudo guardar el gasto. Vuelve a intentarlo.");
      } finally {
        busy.current = false;
      }
    });
  }

  function remove() {
    if (!expense || busy.current) return;
    busy.current = true;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteGeneralExpenseAction(expense.id);
        if (result) {
          setError(result);
          return;
        }
        onSuccess("Gasto eliminado.");
      } catch {
        setError("No se pudo eliminar el gasto. Vuelve a intentarlo.");
      } finally {
        busy.current = false;
      }
    });
  }

  return (
    <Sheet open>
      <SheetContent
        onEscapeKeyDown={(event) => { event.preventDefault(); requestClose(); }}
        onInteractOutside={(event) => { event.preventDefault(); requestClose(); }}
        onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}
      >
        <header className="shrink-0 p-4 sm:p-6">
          <SheetTitle>{confirmation === "delete" ? "Eliminar gasto" : title}</SheetTitle>
          <SheetDescription className="mt-1 break-words">
            {confirmation === "delete" ? expense?.concept : "Gastos de funcionamiento de tu empresa."}
          </SheetDescription>
        </header>

        <form onSubmit={save} onChange={() => { dirty.current = true; }} hidden={Boolean(confirmation)}
          className={confirmation ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
          <fieldset disabled={pending} className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6 sm:px-6">
            {error && !confirmation && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Field name="concept" label="Concepto">
              <Input
                id="concept"
                name="concept"
                required
                maxLength={150}
                defaultValue={expense?.concept}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="amount" label="Importe total (€)">
                <Input
                  id="amount"
                  name="amount"
                  inputMode="decimal"
                  placeholder="0,00"
                  required
                  maxLength={13}
                  defaultValue={expense?.amount.toString().replace(".", ",")}
                />
              </Field>
              <Field name="category" label="Categoría">
                <Select
                  id="category"
                  name="category"
                  required
                  defaultValue={expense?.category ?? ""}
                >
                  <option value="" disabled>
                    Selecciona una categoría
                  </option>
                  {Object.entries(expenseCategories).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field name="expense_date" label="Fecha del gasto">
                <Input
                  id="expense_date"
                  name="expense_date"
                  type="date"
                  required
                  defaultValue={expense?.expense_date ?? today}
                />
              </Field>
              <Field name="expense_type" label="Tipo de gasto">
                <Select
                  id="expense_type"
                  name="expense_type"
                  defaultValue={expense?.expense_type ?? "variable"}
                >
                  <option value="variable">Variable</option>
                  <option value="fixed">Fijo</option>
                </Select>
              </Field>
              <Field name="payment_status" label="Estado de pago">
                <Select
                  id="payment_status"
                  value={paid ? "paid" : "pending"}
                  onChange={(event) => setPaid(event.target.value === "paid")}
                >
                  <option value="paid">Pagado</option>
                  <option value="pending">Pendiente</option>
                </Select>
              </Field>
              {paid ? (
                <Field name="payment_date" label="Fecha de pago">
                  <Input
                    id="payment_date"
                    name="payment_date"
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(event) => setPaymentDate(event.target.value)}
                  />
                </Field>
              ) : (
                <input name="payment_date" type="hidden" value="" />
              )}
              {paid ? (
                <Field name="payment_method" label="Método de pago">
                  <Select
                    id="payment_method"
                    name="payment_method"
                    value={paymentMethod}
                    onChange={(event) =>
                      setPaymentMethod(
                        event.target.value as typeof paymentMethod,
                      )
                    }
                  >
                    <option value="">Sin especificar</option>
                    {Object.entries(paymentMethods).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <input name="payment_method" type="hidden" value="" />
              )}
              <Field name="due_date" label="Vencimiento">
                <Input
                  id="due_date"
                  name="due_date"
                  type="date"
                  defaultValue={expense?.due_date ?? ""}
                />
              </Field>
              <Field name="supplier" label="Proveedor">
                <Input
                  id="supplier"
                  name="supplier"
                  maxLength={150}
                  defaultValue={expense?.supplier ?? ""}
                />
              </Field>
            </div>
            <details className="rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-medium text-secondary">
                Factura y observaciones
              </summary>
              <div className="mt-4 space-y-4">
                <Field name="invoice_number" label="Número de factura">
                  <Input
                    id="invoice_number"
                    name="invoice_number"
                    maxLength={80}
                    defaultValue={expense?.invoice_number ?? ""}
                  />
                </Field>
                <Field name="notes" label="Observaciones">
                  <Textarea
                    id="notes"
                    name="notes"
                    maxLength={1000}
                    rows={3}
                    defaultValue={expense?.notes ?? ""}
                  />
                </Field>
              </div>
            </details>
          </fieldset>

          <footer className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-4 sm:px-6">
            {expense && (
              <Button variant="outline" className="mr-auto text-danger" disabled={pending}
                onClick={() => confirm("delete")}>
                Eliminar
              </Button>
            )}
            <Button variant="outline" disabled={pending} onClick={requestClose}>Cancelar</Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar gasto"}
            </Button>
          </footer>
        </form>

        {confirmation && (
          <div className="space-y-4 px-4 sm:px-6">
            <p className="text-sm text-text">
              {confirmation === "delete" ? "El gasto se eliminará de forma permanente." : "¿Descartar los cambios sin guardar?"}
            </p>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <Button ref={backButton} variant="outline" disabled={pending} onClick={requestClose}>
                Seguir editando
              </Button>
              {confirmation === "delete" ? (
                <Button variant="danger" disabled={pending} onClick={remove}>
                  {pending ? "Eliminando…" : "Eliminar gasto"}
                </Button>
              ) : (
                <Button variant="danger" onClick={onClose}>Descartar cambios</Button>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
