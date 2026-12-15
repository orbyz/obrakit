import { Download } from "lucide-react";
import Link from "next/link";

import { QuoteStatusBadge } from "@/components/quotes/QuoteStatusBadge";
import { Alert } from "@/components/ui/forms/Alert";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatQuoteAmount } from "@/lib/quote-draft";
import { getApprovedQuoteSummary } from "@/lib/quote-records";

const acceptanceDate = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "long",
  timeZone: "Europe/Madrid",
});

export async function ApprovedQuoteCard({ quoteId, tenantId }: { quoteId: string; tenantId: string }) {
  const quote = await getApprovedQuoteSummary(quoteId, tenantId);
  if (!quote) {
    return (
      <PageSection title="Presupuesto aprobado">
        <Alert variant="error">No se pudo cargar el presupuesto vinculado a esta obra.</Alert>
      </PageSection>
    );
  }

  const href = `/presupuestos/${quote.id}`;

  return (
    <PageSection
      title="Presupuesto aprobado"
      actions={
        <div className="flex flex-wrap gap-2">
          <Link
            href={href}
            className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
          >
            Ver presupuesto
          </Link>
          <a
            href={`${href}/pdf`}
            download
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover"
          >
            <Download aria-hidden size={16} />
            Descargar PDF
          </a>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-semibold text-text">{quote.title}</h3>
            <QuoteStatusBadge status="accepted" />
          </div>
          {quote.acceptedAt && (
            <p className="mt-1 text-sm text-muted">Aceptado el {acceptanceDate.format(new Date(quote.acceptedAt))}</p>
          )}
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 sm:gap-8">
          <div>
            <dt className="text-sm text-muted">Base sin impuestos</dt>
            <dd className="mt-1 font-semibold tabular-nums text-text">{formatQuoteAmount(quote.baseAmount)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Total aceptado</dt>
            <dd className="mt-1 font-semibold tabular-nums text-text">{formatQuoteAmount(quote.total)}</dd>
          </div>
        </dl>
      </div>
    </PageSection>
  );
}
