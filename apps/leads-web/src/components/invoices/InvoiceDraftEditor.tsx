"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { saveInvoiceDraft } from "@/app/actions/invoice-drafts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label, Select, Textarea } from "@/components/ui/forms";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { toast } from "@/components/ui/toast/toast";
import {
  calculateInvoiceDraft,
  formatInvoiceCents,
  invoiceDraftSchema,
  maxInvoiceLines,
  type InvoiceDraft,
  type InvoiceDraftLine,
} from "@/lib/invoice-draft";

type DraftField = Exclude<keyof InvoiceDraft, "lines">;

interface Props {
  id: string;
  initialDraft: InvoiceDraft;
  initialRevision: number | null;
  canEdit: boolean;
}

export function InvoiceDraftEditor({
  id,
  initialDraft,
  initialRevision,
  canEdit,
}: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(initialDraft);
  const [revision, setRevision] = useState(initialRevision);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const validLines = invoiceDraftSchema.shape.lines.safeParse(draft.lines);
  const totals = validLines.success
    ? calculateInvoiceDraft({ lines: validLines.data })
    : null;

  function changeField(name: DraftField, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }

  function updateLine(id: string, patch: Partial<InvoiceDraftLine>) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((line) =>
        line.id === id ? { ...line, ...patch } : line,
      ),
    }));
  }

  function addLine() {
    const line: InvoiceDraftLine = {
      id: crypto.randomUUID(),
      description: "",
      quantity: "1",
      unitPrice: "0",
      vatRate: "21",
    };
    setDraft((current) => ({ ...current, lines: [...current.lines, line] }));
  }

  function removeLine(id: string) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.filter((line) => line.id !== id),
    }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || pending) return;

    const validDraft = invoiceDraftSchema.safeParse(draft);
    if (!validDraft.success) {
      setError(
        validDraft.error.issues[0]?.message ?? "Revisa los datos del borrador.",
      );
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const result = await saveInvoiceDraft({
          id,
          revision,
          draft: validDraft.data,
        });
        if ("error" in result) {
          setError(result.error);
          toast.error(result.error);
          return;
        }

        setRevision(result.revision);
        toast.success("Borrador de factura guardado");
        if (revision === null) router.replace(`/facturacion/${id}`);
      } catch {
        const message = "No se pudo confirmar el guardado. Inténtalo de nuevo.";
        setError(message);
        toast.error(message);
      }
    });
  }

  function field(
    name: DraftField,
    label: string,
    maxLength: number,
    type = "text",
  ) {
    return (
      <div className="space-y-2">
        <Label htmlFor={name}>{label}</Label>
        <Input
          id={name}
          type={type}
          maxLength={maxLength}
          value={draft[name]}
          onChange={(event) => changeField(name, event.target.value)}
        />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {error && <Alert variant="error">{error}</Alert>}
      <fieldset disabled={!canEdit || pending} className="min-w-0">
        <legend className="sr-only">Datos de la factura en borrador</legend>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
          <div className="space-y-4">
            <PageSection title="Cliente" actions={<Badge>Borrador</Badge>}>
              <div className="grid gap-4 sm:grid-cols-2">
                {field("title", "Título del borrador", 160)}
                {field("clientName", "Nombre o razón social", 150)}
                {field("clientTaxId", "NIF del cliente", 30)}
                {field("clientAddress", "Domicilio fiscal", 240)}
              </div>
            </PageSection>
            <PageSection title="Conceptos">
              <div className="space-y-4">
                {draft.lines.length === 0 && (
                  <p className="text-sm text-muted">
                    Todavía no hay conceptos.
                  </p>
                )}
                {draft.lines.map((line, index) => (
                  <fieldset
                    key={line.id}
                    className="space-y-3 rounded-lg border p-3"
                  >
                    <legend className="px-1 text-sm font-medium">
                      Concepto {index + 1}
                    </legend>
                    <div className="space-y-2">
                      <Label htmlFor={`description-${line.id}`}>
                        Descripción
                      </Label>
                      <Textarea
                        id={`description-${line.id}`}
                        rows={2}
                        maxLength={2000}
                        value={line.description}
                        onChange={(event) =>
                          updateLine(line.id, {
                            description: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-2">
                        <Label htmlFor={`quantity-${line.id}`}>Cantidad</Label>
                        <Input
                          id={`quantity-${line.id}`}
                          inputMode="decimal"
                          maxLength={10}
                          value={line.quantity}
                          onChange={(event) =>
                            updateLine(line.id, {
                              quantity: event.target.value.replace(",", "."),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`price-${line.id}`}>
                          Precio unitario sin IVA
                        </Label>
                        <Input
                          id={`price-${line.id}`}
                          inputMode="decimal"
                          maxLength={10}
                          value={line.unitPrice}
                          onChange={(event) =>
                            updateLine(line.id, {
                              unitPrice: event.target.value.replace(",", "."),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`vat-${line.id}`}>IVA</Label>
                        <Select
                          id={`vat-${line.id}`}
                          value={line.vatRate}
                          onChange={(event) =>
                            updateLine(line.id, {
                              vatRate: event.target
                                .value as InvoiceDraftLine["vatRate"],
                            })
                          }
                        >
                          <option value="21">21 %</option>
                          <option value="10">10 %</option>
                          <option value="4">4 %</option>
                        </Select>
                      </div>
                    </div>
                    {canEdit && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => removeLine(line.id)}
                        aria-label={`Quitar concepto ${index + 1}`}
                      >
                        Quitar concepto
                      </Button>
                    )}
                  </fieldset>
                ))}
                {canEdit && (
                  <Button
                    variant="outline"
                    onClick={addLine}
                    disabled={draft.lines.length >= maxInvoiceLines}
                  >
                    Añadir concepto
                  </Button>
                )}
              </div>
            </PageSection>
          </div>
          <PageSection title="Fechas e importes">
            <div className="space-y-4">
              {field("operationDate", "Fecha de la operación", 10, "date")}
              {field("dueDate", "Vencimiento previsto", 10, "date")}
              <dl className="space-y-2 border-t pt-4 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <dt>Base imponible</dt>
                  <dd className="tabular-nums">
                    {totals ? formatInvoiceCents(totals.baseCents) : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt>IVA</dt>
                  <dd className="tabular-nums">
                    {totals ? formatInvoiceCents(totals.vatCents) : "—"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2 border-t pt-2 font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">
                    {totals ? formatInvoiceCents(totals.totalCents) : "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </PageSection>
        </div>
      </fieldset>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar borrador"}
          </Button>
        </div>
      )}
    </form>
  );
}
