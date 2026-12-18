import { ArrowRight, Clock3, MapPin } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatters/currency";
import type { BoardOpportunity } from "@/lib/crm-board";

import { followUpLabels, getOpportunityAction, leadOrigins, leadTypes } from "./lead-ui";

const shortDate = new Intl.DateTimeFormat("es-ES", {
  day: "numeric", month: "short", timeZone: "Europe/Madrid",
});

export default function OpportunityCard({ opportunity }: { opportunity: BoardOpportunity }) {
  const lead = opportunity;
  const href = `/leads/${lead.id}`;
  const closed = lead.estado === "cerrado";
  const amount = closed ? lead.importe_cerrado : lead.importe_ofertado;
  const action = getOpportunityAction(lead) ?? { label: "Ver oportunidad", href };

  return (
    <Card className="min-w-0 space-y-3 rounded-xl p-3 sm:p-4">
      <div className="min-w-0 space-y-1">
        <h3 className="break-words font-semibold leading-tight text-text">
          <Link href={href} className="rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            {lead.nombre}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {[lead.tipo_obra ? leadTypes[lead.tipo_obra] : null, lead.origen ? leadOrigins[lead.origen] : null].filter(Boolean).join(" · ") || "Tipo de obra pendiente"}
        </p>
        {lead.zona && (
          <p className="flex items-start gap-1.5 break-words text-sm text-muted">
            <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{lead.zona}</span>
          </p>
        )}
      </div>

      <dl className="rounded-lg bg-surface-muted p-3">
        <dt className="text-xs font-medium text-muted">{closed ? "Importe cerrado" : "Importe ofertado"}</dt>
        <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-text">
          {amount != null ? formatCurrency(amount) : "Sin indicar"}
        </dd>
      </dl>
      {closed && <Badge variant={lead.projectId ? "success" : "warning"} size="sm">{lead.projectId ? "Obra generada" : "Pendiente de generar obra"}</Badge>}

      <div className="flex min-w-0 items-start gap-1.5 text-xs text-muted">
        <Clock3 size={14} className="mt-px shrink-0" aria-hidden="true" />
        {lead.followUp ? (
          <span>
            {followUpLabels[lead.followUp.tipo] ?? "Nota"} ·{" "}
            <time dateTime={lead.followUp.created_at}>{shortDate.format(new Date(lead.followUp.created_at))}</time>
          </span>
        ) : <span>Sin seguimiento registrado</span>}
      </div>

      <div className="border-t border-border pt-2">
        <Link href={action.href} className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-medium text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          {action.label} <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </Card>
  );
}
