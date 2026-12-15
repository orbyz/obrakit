"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { saveQuoteDraft } from "@/app/actions/quote-drafts";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/forms/Alert";
import { Input } from "@/components/ui/forms/Input";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { emptyQuoteEstimate, formatQuoteAmount, previewDraftTotals, type DraftItem, type DraftQuote } from "@/lib/quote-draft";

import { QuoteEstimateSection } from "./QuoteEstimateSection";

const emptyDraft: DraftQuote = {
  title: "",
  discount_percent: "0",
  tax_percent: "0",
  sections: [],
  estimate: emptyQuoteEstimate,
};

const fieldLabel = "block space-y-1 text-sm font-medium text-text";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className={fieldLabel}><span>{label}</span>{children}</label>;
}

export function QuoteDraftEditor({
  leadId,
  quoteId,
  saved,
}: {
  leadId: string;
  quoteId: string | null;
  saved: { draft: DraftQuote; revision: number } | null;
}) {
  const router = useRouter();
  const draftId = useRef(quoteId);
  const [draft, setDraft] = useState(saved?.draft ?? emptyDraft);
  const [revision, setRevision] = useState(saved?.revision ?? null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const totals = previewDraftTotals(draft);

  function changeDraft(next: DraftQuote) {
    setDraft(next);
    setMessage(null);
  }

  function changeItem(sectionId: string, itemId: string, patch: Partial<DraftItem>) {
    changeDraft({
      ...draft,
      sections: draft.sections.map((section) => section.id === sectionId
        ? { ...section, items: section.items.map((item) => item.id === itemId ? { ...item, ...patch } : item) }
        : section),
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    draftId.current ??= crypto.randomUUID();
    const id = draftId.current;
    setMessage(null);

    startTransition(async () => {
      try {
        const result = await saveQuoteDraft(leadId, id, revision, draft);
        if ("error" in result) {
          setMessage({ error: true, text: result.error });
          return;
        }

        setRevision(result.revision);
        setMessage({ error: false, text: "Borrador guardado." });
        if (!quoteId) router.replace(`/leads/${leadId}/presupuestos/${id}`);
      } catch {
        setMessage({ error: true, text: "Se interrumpió el guardado. Comprueba el borrador antes de volver a guardar." });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <fieldset disabled={pending} className="space-y-5">
        <PageSection title="Datos del presupuesto">
          <Field label="Título">
            <Input required maxLength={200} value={draft.title} onChange={(event) => changeDraft({ ...draft, title: event.target.value })} />
          </Field>
        </PageSection>

        {draft.sections.map((section) => (
          <PageSection
            key={section.id}
            title={section.title.trim() || "Tipo de trabajo"}
            actions={
              <Button variant="outline" size="sm" onClick={() => changeDraft({ ...draft, sections: draft.sections.filter(({ id }) => id !== section.id) })}>
                Quitar tipo de trabajo
              </Button>
            }
          >
            <Field label="Nombre del tipo de trabajo">
              <Input required maxLength={150} placeholder="Ej. Pintura" value={section.title} onChange={(event) => changeDraft({
                ...draft,
                sections: draft.sections.map((entry) => entry.id === section.id ? { ...entry, title: event.target.value } : entry),
              })} />
            </Field>
            <ul className="my-4 space-y-3">
              {section.items.map((item) => (
                <li key={item.id} className="grid items-end gap-3 rounded-lg border border-border p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,3fr)_repeat(3,minmax(0,1fr))_auto]">
                  <Field label="Descripción del concepto">
                    <Input required maxLength={2000} placeholder="Ej. Pintar paredes del salón" value={item.description} onChange={(event) => changeItem(section.id, item.id, { description: event.target.value })} />
                  </Field>
                  <Field label="Unidad">
                    <Input required maxLength={20} value={item.unit} onChange={(event) => changeItem(section.id, item.id, { unit: event.target.value })} />
                  </Field>
                  <Field label="Cantidad">
                    <Input required inputMode="decimal" maxLength={13} value={item.quantity} onChange={(event) => changeItem(section.id, item.id, { quantity: event.target.value })} />
                  </Field>
                  <Field label="Precio unitario (€)">
                    <Input required inputMode="decimal" maxLength={13} value={item.unit_price} onChange={(event) => changeItem(section.id, item.id, { unit_price: event.target.value })} />
                  </Field>
                  <Button variant="outline" onClick={() => changeDraft({
                    ...draft,
                    sections: draft.sections.map((entry) => entry.id === section.id
                      ? { ...entry, items: entry.items.filter(({ id }) => id !== item.id) }
                      : entry),
                  })}>
                    Quitar concepto
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="outline" size="sm" onClick={() => changeDraft({
                ...draft,
                sections: draft.sections.map((entry) => entry.id === section.id
                  ? { ...entry, items: [...entry.items, { id: crypto.randomUUID(), description: "", unit: "ud", quantity: "1", unit_price: "0" }] }
                  : entry),
              })}>
                Añadir concepto
              </Button>
              <p className="text-sm text-muted">
                Subtotal del tipo de trabajo <strong className="ml-1 text-text tabular-nums">{formatQuoteAmount(totals.sectionTotals.get(section.id) ?? 0)}</strong>
              </p>
            </div>
          </PageSection>
        ))}

        <Button variant="outline" onClick={() => changeDraft({
          ...draft, sections: [...draft.sections, { id: crypto.randomUUID(), title: "", items: [] }],
        })}>
          Añadir tipo de trabajo
        </Button>

        <PageSection title="Resumen">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Descuento (%)">
              <Input required type="number" min="0" max="100" step="0.01" value={draft.discount_percent} onChange={(event) => changeDraft({ ...draft, discount_percent: event.target.value })} />
            </Field>
            <Field label="Impuesto (%)">
              <Input required type="number" min="0" max="100" step="0.01" value={draft.tax_percent} onChange={(event) => changeDraft({ ...draft, tax_percent: event.target.value })} />
            </Field>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm text-text sm:grid-cols-4">
            <div><dt>Subtotal</dt><dd>{formatQuoteAmount(totals.subtotal)}</dd></div>
            <div><dt>Descuento</dt><dd>{formatQuoteAmount(totals.discount)}</dd></div>
            <div><dt>Impuesto</dt><dd>{formatQuoteAmount(totals.tax)}</dd></div>
            <div className="font-semibold"><dt>Total</dt><dd>{formatQuoteAmount(totals.total)}</dd></div>
          </dl>
        </PageSection>
        <QuoteEstimateSection
          estimate={draft.estimate ?? emptyQuoteEstimate}
          netSales={totals.netSales}
          onChange={(estimate) => changeDraft({ ...draft, estimate })}
        />
      </fieldset>

      {message && (
        <div role={message.error ? "alert" : "status"}>
          <Alert variant={message.error ? "error" : "success"}>{message.text}</Alert>
        </div>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>{pending ? "Guardando…" : "Guardar borrador"}</Button>
      </div>
    </form>
  );
}
