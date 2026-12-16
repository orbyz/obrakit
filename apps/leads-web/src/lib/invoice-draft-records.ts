import { notFound } from "next/navigation";
import { z } from "zod";

import type { InvoiceDashboardFilters } from "@/lib/invoice-dashboard-filters";

import { storedInvoiceDraftSchema } from "@/lib/invoice-draft";
import { createClient } from "@/lib/supabase/server";

type BillingRole = "owner" | "admin" | "viewer";

export const invoiceDraftUnavailableMessage =
  "La base de datos de este entorno todavía no está preparada para los borradores de facturas. Pide a la persona que administra ObraKit que revise la migración de Facturación.";

export function logInvoiceDraftError(operation: string, code: string) {
  if (process.env.NODE_ENV === "development") {
    console.error(`[Facturación] ${operation}`, { code });
  }
}

function handleDraftReadError(operation: string, error: { code: string }) {
  logInvoiceDraftError(operation, error.code);
  if (["PGRST202", "PGRST205", "42883", "42P01"].includes(error.code)) {
    return { status: "unavailable" } as const;
  }
  throw new Error("No se pudieron cargar los borradores de facturas.");
}

export async function getInvoiceDraftAccess() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("tenant_members")
    .select("tenant_id, role")
    .eq("user_id", user.id)
    .maybeSingle<{ tenant_id: string; role: BillingRole }>();
  if (error || !data || !["owner", "admin", "viewer"].includes(data.role))
    return null;

  return {
    actorId: user.id,
    tenantId: data.tenant_id,
    canEdit: data.role === "owner" || data.role === "admin",
  };
}

const dashboardDraftSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  client_name: z.string().nullable(),
  source_name: z.string().nullable(),
  origin_kind: z.enum(["manual", "presupuesto", "obra"]),
  total_cents: z.string(),
  updated_at: z.string(),
  ready: z.boolean(),
});

const dashboardSchema = z.object({
  drafts: z.array(dashboardDraftSchema),
  count: z.number(),
  all: z.number(),
  pending: z.number(),
  ready: z.number(),
});

const basicDraftSchema = dashboardDraftSchema
  .omit({ ready: true, source_name: true })
  .extend({
    origin_kind: dashboardDraftSchema.shape.origin_kind.nullable(),
    quote_name: z.string().nullable(),
    project_name: z.string().nullable(),
  });

export async function listInvoiceDrafts(
  tenantId: string,
  filters: InvoiceDashboardFilters,
  page: number,
  pageSize: number,
) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_invoice_draft_dashboard", {
    p_tenant_id: tenantId,
    p_search: filters.q,
    p_origin: filters.origen,
    p_review: filters.revision,
    p_oldest_first: filters.orden === "antiguos",
    p_offset: (page - 1) * pageSize,
    p_limit: pageSize,
  });

  if (!error)
    return { status: "ready", ...dashboardSchema.parse(data) } as const;

  // Newer application versions can still read drafts while the dashboard RPC
  // is unavailable. Use the same authenticated client and tenant boundary.
  handleDraftReadError("Listado de borradores", error);
  const offset = (page - 1) * pageSize;
  const basic = await supabase
    .from("invoice_drafts")
    .select(
      "id, title:draft->>title, client_name:draft->>clientName, origin_kind:draft->origin->>kind, quote_name:draft->origin->quote->>label, project_name:draft->origin->project->>label, total_cents::text, updated_at",
      { count: "exact" },
    )
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + pageSize - 1);

  if (basic.error)
    return handleDraftReadError("Listado básico de borradores", basic.error);
  const drafts = basicDraftSchema
    .array()
    .parse(basic.data ?? [])
    .map(({ quote_name, project_name, origin_kind, ...draft }) => ({
      ...draft,
      origin_kind: origin_kind ?? ("manual" as const),
      source_name: origin_kind === "obra" ? project_name : quote_name,
      ready: null,
    }));

  return { status: "limited", drafts, count: basic.count ?? 0 } as const;
}

export async function getInvoiceDraft(tenantId: string, id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoice_drafts")
    .select("revision, draft, total_cents::text")
    .eq("tenant_id", tenantId)
    .eq("id", id)
    .maybeSingle<{ revision: number; draft: unknown; total_cents: string }>();

  if (error) return handleDraftReadError("Detalle de borrador", error);
  if (!data) notFound();

  return {
    status: "ready",
    revision: data.revision,
    storedTotalCents: data.total_cents,
    draft: storedInvoiceDraftSchema.parse(data.draft),
  } as const;
}
