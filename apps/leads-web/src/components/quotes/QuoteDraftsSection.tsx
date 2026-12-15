import Link from "next/link";

import { listQuoteDrafts } from "@/app/actions/quote-drafts";
import { Badge } from "@/components/ui/badge/Badge";
import { Alert } from "@/components/ui/forms/Alert";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatQuoteAmount } from "@/lib/quote-draft";

export async function QuoteDraftsSection({ leadId }: { leadId: string }) {
  const { drafts, error } = await listQuoteDrafts(leadId);
  const href = `/leads/${leadId}/presupuestos`;

  return (
    <PageSection
      title="Presupuestos"
      actions={!error && (
        <Link href={`${href}/nuevo`} className="inline-flex h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover">
          Crear presupuesto
        </Link>
      )}
    >
      {error && <Alert variant="error">No se pudieron cargar los presupuestos. Recarga la ficha.</Alert>}
      {!error && drafts.length === 0 && <p className="text-sm text-muted">Esta oportunidad aún no tiene presupuestos.</p>}
      {drafts.length > 0 && (
        <ul className="divide-y divide-border">
          {drafts.map((draft) => (
            <li key={draft.id}>
              <Link href={`${href}/${draft.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm text-text hover:underline">
                <span className="font-medium">{draft.title}</span>
                <span className="flex items-center gap-3">
                  <Badge variant="neutral">Borrador</Badge>
                  {formatQuoteAmount(Number(draft.total))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PageSection>
  );
}
