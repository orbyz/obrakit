import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/tenant/context";
import type { Lead, OrigenLead, Seguimiento, TipoObra } from "@/types";

type Opportunity = Pick<Lead, "id" | "nombre" | "zona" | "tipo_obra" | "origen" |
  "estado" | "importe_ofertado" | "importe_cerrado" | "created_at">;
type ProjectLink = { id: string };
type OpportunityRow = Opportunity & { project: ProjectLink | ProjectLink[] | null };
type FollowUp = Pick<Seguimiento, "id" | "lead_id" | "tipo" | "created_at">;
type QuoteLink = { id: string; lead_id: string; updated_at: string };

export type BoardOpportunity = Opportunity & {
  projectId: string | null;
  quoteId: string | null;
  followUp: FollowUp | null;
};

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-ES");
}

function latestByLead<T extends { id: string; lead_id: string }>(rows: T[], date: (row: T) => string) {
  const latest = new Map<string, T>();
  for (const row of rows) {
    const current = latest.get(row.lead_id);
    if (!current || date(row) > date(current) || (date(row) === date(current) && row.id > current.id)) {
      latest.set(row.lead_id, row);
    }
  }
  return latest;
}

export async function getCrmBoard({
  search, type, origin,
}: { search: string; type: TipoObra | ""; origin: OrigenLead | "" }) {
  const tenantId = await getCurrentTenantId();
  if (!tenantId) throw new Error("Could not resolve tenant for CRM");

  const supabase = await createClient();
  const rows = await collectById<OpportunityRow>((afterId) => {
    let query = supabase.from("leads")
      .select("id, nombre, zona, tipo_obra, origen, estado, importe_ofertado, importe_cerrado, created_at, project:projects(id)")
      .eq("tenant_id", tenantId).order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<OpportunityRow[], { merge: false }>();
  });
  const terms = normalize(search).split(/\s+/).filter(Boolean);
  const matching = rows.filter((row) => {
    if (type && row.tipo_obra !== type) return false;
    if (origin && row.origen !== origin) return false;
    const fields = [normalize(row.nombre), normalize(row.zona ?? "")];
    return terms.every((term) => fields.some((field) => field.includes(term)));
  }).sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));

  const opportunities: BoardOpportunity[] = [];
  const batchSize = 100;
  for (let offset = 0; offset < matching.length; offset += batchSize) {
    const batch = matching.slice(offset, offset + batchSize);
    const ids = batch.map(({ id }) => id);
    const openIds = batch.filter(({ estado }) => estado !== "cerrado").map(({ id }) => id);
    const [followUps, quotes] = await Promise.all([
      collectById<FollowUp>((afterId) => {
        let query = supabase.from("seguimientos").select("id, lead_id, tipo, created_at")
          .eq("tenant_id", tenantId).in("lead_id", ids).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<FollowUp[], { merge: false }>();
      }),
      openIds.length ? collectById<QuoteLink>((afterId) => {
        let query = supabase.from("quotes").select("id, lead_id, updated_at")
          .eq("tenant_id", tenantId).in("lead_id", openIds).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<QuoteLink[], { merge: false }>();
      }) : [],
    ]);
    const followUpByLead = latestByLead(followUps, (row) => row.created_at);
    const quoteByLead = latestByLead(quotes, (row) => row.updated_at);
    for (const { project, ...lead } of batch) {
      opportunities.push({
        ...lead,
        projectId: (Array.isArray(project) ? project[0]?.id : project?.id) ?? null,
        followUp: followUpByLead.get(lead.id) ?? null,
        quoteId: quoteByLead.get(lead.id)?.id ?? null,
      });
    }
  }

  return { total: rows.length, opportunities };
}
