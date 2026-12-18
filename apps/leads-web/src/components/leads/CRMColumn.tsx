import { Badge } from "@/components/ui/badge";
import type { BoardOpportunity } from "@/lib/crm-board";
import type { EstadoLead } from "@/types";

import OpportunityCard from "./OpportunityCard";
import { leadStatuses } from "./lead-ui";

export default function CRMColumn({ estado, opportunities }: { estado: EstadoLead; opportunities: BoardOpportunity[] }) {
  const { column, variant } = leadStatuses[estado];

  return (
    <section aria-labelledby={`crm-column-${estado}`} className="rounded-2xl border border-border bg-background/50 p-3 sm:p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={`crm-column-${estado}`} className="font-semibold text-text">{column}</h2>
        <Badge variant={variant} size="sm">{opportunities.length}</Badge>
      </div>
      {opportunities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface px-4 py-8 text-center text-sm text-muted">
          Sin oportunidades en este estado.
        </div>
      ) : (
        <div className="space-y-3">
          {opportunities.map((opportunity) => <OpportunityCard key={opportunity.id} opportunity={opportunity} />)}
        </div>
      )}
    </section>
  );
}
