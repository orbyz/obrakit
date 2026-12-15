import Link from "next/link";

import { listOpportunityQuotes } from "@/app/actions/quote-drafts";
import { Alert } from "@/components/ui/forms/Alert";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatQuoteAmount } from "@/lib/quote-draft";
import { QuoteStatusBadge } from "./QuoteStatusBadge";

export function QuoteDraftsSection({
  leadId, closed, result,
}: {
  leadId: string;
  closed: boolean;
  result: Awaited<ReturnType<typeof listOpportunityQuotes>>;
}) {
  const { quotes, error } = result;
  const href = `/leads/${leadId}/presupuestos`;
  const draft = quotes.find((quote) => quote.status === "draft");

  return (
    <PageSection
      title="Presupuestos"
      actions={!error && !closed && (draft || quotes.length === 0) && (
        <Link href={`${href}/${draft?.id ?? "nuevo"}`} className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover">
          {draft ? "Continuar borrador" : "Crear presupuesto"}
        </Link>
      )}
    >
      {error && <Alert variant="error">No se pudieron cargar los presupuestos. Recarga la ficha.</Alert>}
      {!error && quotes.length === 0 && <p className="text-sm text-muted">Esta oportunidad aún no tiene presupuestos.</p>}
      {quotes.length > 0 && (
        <ul className="divide-y divide-border">
          {quotes.map((quote) => (
            <li key={quote.id}>
              <Link href={`/presupuestos/${quote.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm text-text hover:underline">
                <span className="font-medium">{quote.title}</span>
                <span className="flex items-center gap-3">
                  <QuoteStatusBadge status={quote.status} />
                  {formatQuoteAmount(Number(quote.total))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  );
}
