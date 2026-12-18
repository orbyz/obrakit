import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";

import { getLeadById } from "@/app/actions/leads";
import { QuoteEstimateSection } from "@/components/quotes/QuoteEstimateSection";
import { QuoteStatusBadge } from "@/components/quotes/QuoteStatusBadge";
import { QuoteWorkflow } from "@/components/quotes/QuoteWorkflow";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table/Table";
import { readQuoteEstimate } from "@/lib/quote-draft";
import { presentQuote } from "@/lib/quote-presentation";
import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import { getQuoteDocument } from "@/lib/quote-records";

export default async function QuotePreviewPage({ params }: { params: Promise<{ quoteId: string }> }) {
  const { quoteId } = await params;
  const document = await getQuoteDocument(quoteId);
  if (!document) notFound();

  const quote = presentQuote(document);
  const estimate = readQuoteEstimate(document.quote);
  const hasEstimate = [estimate.estimated_material_cost, estimate.estimated_labor_cost, estimate.estimated_other_cost].some(Boolean);
  const leadId = document.quote.lead_id;
  const lead = leadId ? await getLeadById(leadId) : null;
  const canAdvance = lead && lead.estado !== "cerrado";
  const status = document.quote.status;
  const invoiceAccess = status === "accepted" ? await getInvoiceDraftAccess() : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link href="/presupuestos" className="inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <ArrowLeft size={17} aria-hidden="true" /> Volver a Presupuestos
      </Link>
      <Card className="rounded-xl p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0 space-y-2">
            <QuoteStatusBadge status={status} />
            <h1 className="break-words text-2xl font-bold tracking-tight text-text sm:text-3xl">{quote.title}</h1>
            <p className="break-words text-sm text-muted">{quote.clientName}</p>
          </div>
          <div className="shrink-0 space-y-3">
            <dl className="lg:text-right">
              <dt className="text-sm text-muted">Total del presupuesto</dt>
              <dd className="text-2xl font-semibold tabular-nums text-text">{quote.total}</dd>
            </dl>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              {leadId && canAdvance && status === "draft" && (
                <Link href={`/leads/${leadId}/presupuestos/${quoteId}`} className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  Editar borrador
                </Link>
              )}
              {invoiceAccess?.canEdit && (
                <Link href={`/facturacion/nueva?origen=presupuesto&id=${quoteId}`}
                  className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  Crear factura
                </Link>
              )}
              <a href={`/presupuestos/${quoteId}/pdf`} download
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <Download aria-hidden size={16} /> Descargar PDF
              </a>
            </div>
          </div>
        </div>
      </Card>

      {canAdvance && status !== "accepted" && (
        <QuoteWorkflow key={status} leadId={lead.id} quoteId={quoteId} revision={document.quote.revision} status={status} total={quote.total} />
      )}
      {status === "accepted" && leadId && (
        <Card className="rounded-xl p-4 text-sm text-text">
          Aceptación registrada. <Link className="font-medium underline underline-offset-4" href={`/leads/${leadId}`}>Ver oportunidad cerrada</Link>
        </Card>
      )}

      <Card className="overflow-hidden p-0">
        <article className="border-t-4 border-primary p-4 sm:p-8" aria-labelledby="quote-document">
          <header className="grid gap-5 border-b border-border pb-6 sm:grid-cols-2">
            <div className="min-w-0">
              <h2 id="quote-document" className="text-xl font-semibold text-text">Documento</h2>
              <p className="mt-2 text-sm text-muted">{quote.date}</p>
            </div>
            <div className="min-w-0 break-words text-sm text-muted sm:text-right">
              <p className="mb-1 text-base font-semibold text-text">{quote.business.name}</p>
              {quote.business.details.map((line, index) => <p key={index}>{line}</p>)}
            </div>
          </header>

          <div className="my-6 break-words text-sm text-text">
            <p className="text-muted">Cliente</p>
            <p className="font-semibold">{quote.clientName}</p>
            {quote.address && <p>{quote.address}</p>}
          </div>

          {quote.sections.length === 0 && <p className="text-sm text-muted">El presupuesto todavía no tiene conceptos.</p>}
          {quote.sections.map((section) => (
            <section key={section.id} className="mb-6">
              <h3 className="mb-2 break-words text-base font-semibold text-text">{section.title}</h3>
              <Table size="sm" aria-label={section.title}>
                <TableHeader>
                  <TableRow>
                    <TableHead size="sm">Concepto</TableHead>
                    <TableHead size="sm">Cantidad</TableHead>
                    <TableHead size="sm">Unidad</TableHead>
                    <TableHead size="sm" className="text-right">Precio unitario</TableHead>
                    <TableHead size="sm" className="text-right">Importe</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {section.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell size="sm" className="max-w-sm whitespace-pre-wrap break-words">{item.description}</TableCell>
                      <TableCell size="sm" className="tabular-nums">{item.quantity}</TableCell>
                      <TableCell size="sm">{item.unit}</TableCell>
                      <TableCell size="sm" className="whitespace-nowrap text-right tabular-nums">{item.unitPrice}</TableCell>
                      <TableCell size="sm" className="whitespace-nowrap text-right tabular-nums">{item.amount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="mt-2 text-right text-sm font-medium text-text">Subtotal {section.subtotal}</p>
            </section>
          ))}

          <dl className="ml-auto mt-8 max-w-sm space-y-3 text-sm text-text">
            {quote.totals.map(({ label, amount }) => (
              <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="tabular-nums">{amount}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-t border-border pt-3 text-base font-bold">
              <dt>Total</dt><dd className="tabular-nums">{quote.total}</dd>
            </div>
          </dl>
        </article>
      </Card>

      {hasEstimate && (
        <details className="rounded-xl border border-border bg-surface shadow-sm">
          <summary className="cursor-pointer rounded-xl px-4 py-4 font-medium text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:px-6">Ver estimación interna</summary>
          <div className="px-4 pb-4 sm:px-6 sm:pb-6">
            <QuoteEstimateSection
              estimate={estimate}
              netSales={Number(document.quote.subtotal) - Number(document.quote.discount_amount)}
            />
          </div>
        </details>
      )}
    </div>
  );
}
