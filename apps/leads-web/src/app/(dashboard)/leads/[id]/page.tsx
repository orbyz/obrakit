import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getLeadById } from "@/app/actions/leads";
import { getProjectByLeadId } from "@/app/actions/projects";
import { listOpportunityQuotes } from "@/app/actions/quote-drafts";
import { getSeguimientos } from "@/app/actions/seguimientos";
import { LeadDetail } from "@/components/leads/LeadDetail";
import { LeadEditorSheet } from "@/components/leads/LeadEditorSheet";
import { getOpportunityAction, leadOrigins, leadStatuses, leadTypes } from "@/components/leads/lead-ui";
import { QuoteDraftsSection } from "@/components/quotes/QuoteDraftsSection";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [lead, followUps, project, quoteResult] = await Promise.all([
    getLeadById(id),
    getSeguimientos(id),
    getProjectByLeadId(id),
    listOpportunityQuotes(id),
  ]);
  if (!lead) notFound();

  const status = leadStatuses[lead.estado];
  const closed = lead.estado === "cerrado";
  const amount = closed ? lead.importe_cerrado : lead.importe_ofertado;
  const hasQuotes = quoteResult.error || quoteResult.quotes.length > 0;
  const acceptedQuoteId = quoteResult.quotes.find((quote) => quote.status === "accepted")?.id;
  const action = getOpportunityAction({
    id,
    estado: lead.estado,
    projectId: project?.id,
    quoteId: quoteResult.error ? null : quoteResult.quotes[0]?.id,
  }) ?? { label: "Añadir seguimiento", href: "#nuevo-seguimiento" };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Link href="/leads" className="inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <ArrowLeft size={17} aria-hidden="true" /> Volver al CRM
      </Link>
      <Card className="rounded-xl p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0 space-y-2">
            <Badge variant={status.variant}>{status.label}</Badge>
            <h1 className="break-words text-2xl font-bold tracking-tight text-text sm:text-3xl">{lead.nombre}</h1>
            <p className="break-words text-sm text-muted">
              {[lead.tipo_obra ? leadTypes[lead.tipo_obra] : null, lead.zona, lead.origen ? leadOrigins[lead.origen] : null].filter(Boolean).join(" · ") || "Oportunidad"}
            </p>
            <p className="text-sm text-muted">Alta el <time dateTime={lead.created_at}>{formatDate(lead.created_at, "Europe/Madrid")}</time></p>
          </div>
          <div className="shrink-0 space-y-3">
            <dl className="lg:text-right">
              <dt className="text-sm text-muted">{closed ? "Importe cerrado" : "Importe ofertado"}</dt>
              <dd className="text-2xl font-semibold tabular-nums text-text">{amount == null ? "Sin indicar" : formatCurrency(amount)}</dd>
            </dl>
            <div className="flex flex-wrap gap-2 lg:justify-end">
              <LeadEditorSheet lead={lead} hasQuotes={hasQuotes} />
              <Link href={action.href} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                {action.label}
              </Link>
            </div>
          </div>
        </div>
      </Card>
      <LeadDetail
        lead={lead}
        followUps={followUps}
        project={project}
        acceptedQuoteId={acceptedQuoteId}
        quotes={<QuoteDraftsSection leadId={id} closed={closed} result={quoteResult} />}
      />
    </div>
  );
}
