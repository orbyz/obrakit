"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { saveInvoiceDraft } from "@/app/actions/invoice-drafts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert, Input, Label, Textarea } from "@/components/ui/forms";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { toast } from "@/components/ui/toast/toast";
import {
  calculateInvoiceDraft,
  formatInvoiceCents,
  invoiceDraftSchema,
  maxInvoiceLines,
  type InvoiceDraft,
  type InvoiceDraftLine,
  type InvoiceOrigin,
  type InvoiceOriginSelection,
} from "@/lib/invoice-draft";

import { InvoiceDraftHeader } from "./InvoiceDraftHeader";

type DraftField = Exclude<keyof InvoiceDraft, "lines">;

interface Props {
  id: string;
  initialDraft: InvoiceDraft;
  initialRevision: number | null;
  canEdit: boolean;
  source?: InvoiceOriginSelection;
  savedDocument?: { totalCents: string; origin?: InvoiceOrigin };
}

export function InvoiceDraftEditor({
  id,
  initialDraft,
  initialRevision,
  canEdit,
  source,
  savedDocument,
}: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState(initialDraft);
  const [savedDraft, setSavedDraft] = useState(initialDraft);
  const [savedTotal, setSavedTotal] = useState(savedDocument?.totalCents);
  const [revision, setRevision] = useState(initialRevision);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = canEdit && draft !== savedDraft && JSON.stringify(draft) !== JSON.stringify(savedDraft);
  const validLines = invoiceDraftSchema.shape.lines.safeParse(draft.lines);
  const discount = invoiceDraftSchema.shape.discountPercent.safeParse(
    draft.discountPercent,
  );
  const totals =
    validLines.success && discount.success
      ? calculateInvoiceDraft({
          lines: validLines.data,
          discountPercent: discount.data,
        })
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
      unit: "",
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
          source,
        });
        if ("error" in result) {
          setError(result.error);
          toast.error(result.error);
          return;
        }

        setRevision(result.revision);
        setSavedDraft(validDraft.data);
        setDraft(validDraft.data);
        setSavedTotal(calculateInvoiceDraft(validDraft.data).totalCents.toString());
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
          className="scroll-mt-24"
          type={type}
          maxLength={maxLength}
          value={draft[name]}
          inputMode={name === "discountPercent" ? "decimal" : undefined}
          onChange={(event) =>
            changeField(
              name,
              name === "discountPercent"
                ? event.target.value.replace(",", ".")
                : event.target.value,
            )
          }
        />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {savedDocument && savedTotal !== undefined && (
        <InvoiceDraftHeader id={id} title={savedDraft.title} client={savedDraft.clientName}
          totalCents={savedTotal} origin={savedDocument.origin} dirty={dirty} canEdit={canEdit} />
      )}
      {error && <Alert variant="error">{error}</Alert>}
      <fieldset disabled={!canEdit || pending} className="min-w-0">
        <legend className="sr-only">Datos de la factura en borrador</legend>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-4">
            <PageSection title="Cliente" actions={!savedDocument && (
              <Badge variant={dirty ? "warning" : "neutral"}>{dirty ? "Cambios sin guardar" : "Borrador"}</Badge>
            )}>
              <div className="grid gap-4 sm:grid-cols-2">
                {field("title", "Título del borrador", 200)}
                {field("clientName", "Nombre o razón social", 240)}
                {field("clientTaxId", "NIF del cliente", 30)}
                {field("clientAddress", "Domicilio fiscal", 240)}
              </div>
            </PageSection>
            <PageSection id="conceptos" title="Conceptos" className="scroll-mt-24">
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
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor={`quantity-${line.id}`}>Cantidad</Label>
                        <Input
                          id={`quantity-${line.id}`}
                          inputMode="decimal"
                          maxLength={13}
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
                          maxLength={13}
                          value={line.unitPrice}
                          onChange={(event) =>
                            updateLine(line.id, {
                              unitPrice: event.target.value.replace(",", "."),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`unit-${line.id}`}>Unidad</Label>
                        <Input
                          id={`unit-${line.id}`}
                          maxLength={20}
                          value={line.unit}
                          onChange={(event) =>
                            updateLine(line.id, { unit: event.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={`vat-${line.id}`}>IVA (%)</Label>
                        <Input
                          id={`vat-${line.id}`}
                          inputMode="decimal"
                          maxLength={6}
                          value={line.vatRate}
                          onChange={(event) =>
                            updateLine(line.id, {
                              vatRate: event.target.value.replace(",", "."),
                            })
                          }
                        />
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
          <PageSection title="Fechas e importes" className="lg:sticky lg:top-6">
            <div className="space-y-4">
              {field("operationDate", "Fecha de la operación", 10, "date")}
              {field("dueDate", "Vencimiento previsto", 10, "date")}
              {field("discountPercent", "Descuento (%)", 6)}
              <dl className="space-y-2 border-t pt-4 text-sm">
                {totals && totals.discountCents > BigInt(0) && (
                  <div className="flex items-baseline justify-between gap-2">
                    <dt>Descuento aplicado</dt>
                    <dd className="tabular-nums">
                      −{formatInvoiceCents(totals.discountCents)}
                    </dd>
                  </div>
                )}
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
                  <dt>{dirty ? "Total en edición" : "Total"}</dt>
                  <dd className="tabular-nums">
                    {totals ? formatInvoiceCents(totals.totalCents) : "—"}
                  </dd>
                </div>
              </dl>
            </div>
            {canEdit && (
              <Button type="submit" disabled={pending} className="mt-5 hidden w-full lg:inline-flex">
                {pending ? "Guardando…" : "Guardar borrador"}
              </Button>
            )}
          </PageSection>
        </div>
      </fieldset>
      {canEdit && (
        <div className="sticky bottom-0 z-10 flex justify-end border-t border-border bg-background px-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar borrador"}
          </Button>
        </div>
      )}
    </form>
  );
}
