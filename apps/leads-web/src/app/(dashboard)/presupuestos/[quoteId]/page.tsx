import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";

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
    <div className="mx-auto max-w-5xl">
      <nav aria-label="Acciones del presupuesto" className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href="/presupuestos" className="text-sm text-muted hover:text-text">← Presupuestos</Link>
        <div className="flex flex-wrap items-center gap-3">
          {leadId && canAdvance && status === "draft" && (
            <Link href={`/leads/${leadId}/presupuestos/${quoteId}`} className="text-sm font-medium text-text hover:underline">
              Editar borrador
            </Link>
          )}
          {invoiceAccess?.canEdit && (
            <Link
              href={`/facturacion/nueva?origen=presupuesto&id=${quoteId}`}
              className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
            >
              Crear factura
            </Link>
          )}
          <a href={`/presupuestos/${quoteId}/pdf`} download className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover">
            <Download aria-hidden size={16} /> Descargar PDF
          </a>
        </div>
      </nav>

      {canAdvance && status !== "accepted" && (
        <QuoteWorkflow key={status} leadId={lead.id} quoteId={quoteId} revision={document.quote.revision} status={status} total={quote.total} />
      )}
      {status === "accepted" && leadId && (
        <p className="mb-5 text-sm text-text">
          Aceptación registrada. <Link className="font-medium underline" href={`/leads/${leadId}`}>Ver oportunidad cerrada</Link>
        </p>
      )}

      <Card className="overflow-hidden p-0">
        <article className="border-t-4 border-primary p-4 sm:p-8">
          <header className="grid gap-5 border-b border-border pb-6 sm:grid-cols-2">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <span>Presupuesto</span><QuoteStatusBadge status={status} />
              </div>
              <h1 className="break-words text-2xl font-bold text-text sm:text-3xl">{quote.title}</h1>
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
              <h2 className="mb-2 break-words text-base font-semibold text-text">{section.title}</h2>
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
        <details className="mt-5">
          <summary className="mb-3 cursor-pointer text-sm font-medium text-text">Ver estimación interna</summary>
          <QuoteEstimateSection
            estimate={estimate}
            netSales={Number(document.quote.subtotal) - Number(document.quote.discount_amount)}
          />
        </details>
      )}
    </div>
  );
}
