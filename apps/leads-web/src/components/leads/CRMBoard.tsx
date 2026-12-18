import type { BoardOpportunity } from "@/lib/crm-board";
import type { EstadoLead } from "@/types";

import CRMColumn from "./CRMColumn";
import { leadStatuses } from "./lead-ui";

const states = Object.keys(leadStatuses) as EstadoLead[];

export default function CRMBoard({ opportunities, mobileState }: {
  opportunities: BoardOpportunity[];
  mobileState: EstadoLead;
}) {
  const columns: Record<EstadoLead, BoardOpportunity[]> = { nuevo: [], en_curso: [], cerrado: [] };
  for (const opportunity of opportunities) columns[opportunity.estado].push(opportunity);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {states.map((estado) => (
        <div key={estado} className={estado === mobileState ? "min-w-0" : "hidden min-w-0 lg:block"}>
          <CRMColumn estado={estado} opportunities={columns[estado]} />
        </div>
      ))}
    </div>
  );
}
