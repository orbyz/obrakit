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

const dashboardSchema = z.object({
  drafts: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      client_name: z.string().nullable(),
      source_name: z.string().nullable(),
      origin_kind: z.enum(["manual", "presupuesto", "obra"]),
      total_cents: z.string(),
      updated_at: z.string(),
      ready: z.boolean(),
    }),
  ),
  count: z.number(),
  all: z.number(),
  pending: z.number(),
  ready: z.number(),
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

  if (error) return handleDraftReadError("Listado de borradores", error);
  return { status: "ready", ...dashboardSchema.parse(data) } as const;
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
