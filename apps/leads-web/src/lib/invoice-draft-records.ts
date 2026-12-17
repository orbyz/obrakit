import { notFound } from "next/navigation";
import { z } from "zod";

import type { InvoiceDashboardFilters } from "@/lib/invoice-dashboard-filters";

import { getMissingInvoiceDraftBasics } from "@/lib/invoice-draft-review";
import { storedInvoiceDraftSchema } from "@/lib/invoice-draft";
import { createClient } from "@/lib/supabase/server";

type BillingRole = "owner" | "admin" | "viewer";

export const invoiceDraftUnavailableMessage =
  "La base de datos de este entorno todavía no está preparada para los borradores de facturas. Pide a la persona que administra ObraKit que revise la migración de Facturación.";

export function logInvoiceDraftError(operation: string, code: string) {
  if (process.env.NODE_ENV === "development") {
    console.warn(`[Facturación] ${operation}`, { code });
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

const storedDashboardRowSchema = z.object({
  id: z.uuid(),
  draft: storedInvoiceDraftSchema,
  total_cents: z.string(),
  updated_at: z.iso.datetime({ offset: true }),
});

function normalizeSearch(value: string) {
  return value
    .toLowerCase()
    .replace(/[áéíóúü]/g, (letter) => "aeiouu"["áéíóúü".indexOf(letter)]);
}

async function listDraftsWithoutDashboardQuery(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantId: string,
  filters: InvoiceDashboardFilters,
  page: number,
  pageSize: number,
) {
  const { data: business, error } = await supabase
    .from("tenants")
    .select("nombre_legal, nif, direccion, codigo_postal, ciudad")
    .eq("id", tenantId)
    .maybeSingle<Parameters<typeof getMissingInvoiceDraftBasics>[1]>();

  if (error)
    return handleDraftReadError("Datos de Empresa para el listado", error);
  if (!business) notFound();

  const drafts: Array<z.infer<typeof dashboardDraftSchema>> = [];
  const needle = normalizeSearch(filters.q);
  const oldest = filters.orden === "antiguos";
  const offset = (page - 1) * pageSize;
  let all = 0;
  let ready = 0;
  let count = 0;
  let cursor:
    | Pick<z.infer<typeof storedDashboardRowSchema>, "id" | "updated_at">
    | undefined;

  // Keep the alternate read under the same tenant RLS as the normal dashboard.
  while (true) {
    let query = supabase
      .from("invoice_drafts")
      .select("id, draft, total_cents::text, updated_at")
      .eq("tenant_id", tenantId)
      .order("updated_at", { ascending: oldest })
      .order("id")
      .limit(25);
    if (cursor) {
      query = query.or(
        `updated_at.${oldest ? "gt" : "lt"}.${cursor.updated_at},and(updated_at.eq.${cursor.updated_at},id.gt.${cursor.id})`,
      );
    }

    const batch = await query;
    if (batch.error)
      return handleDraftReadError(
        "Listado alternativo de borradores",
        batch.error,
      );
    const rows = storedDashboardRowSchema.array().parse(batch.data ?? []);
    if (!rows.length) break;

    for (const { draft, ...row } of rows) {
      const kind = draft.origin?.kind ?? "manual";
      if (filters.origen !== "todos" && filters.origen !== kind) continue;
      const project = draft.origin?.project?.label;
      const quote = draft.origin?.quote?.label;
      if (
        needle &&
        !normalizeSearch(
          [draft.title, draft.clientName, project, quote]
            .filter(Boolean)
            .join(" "),
        ).includes(needle) &&
        !draft.lines.some((line) =>
          normalizeSearch(line.description).includes(needle),
        )
      )
        continue;

      const reviewReady =
        getMissingInvoiceDraftBasics(draft, business).length === 0;
      all += 1;
      if (reviewReady) ready += 1;
      if (
        filters.revision !== "todos" &&
        reviewReady !== (filters.revision === "listos")
      )
        continue;
      if (count >= offset && drafts.length < pageSize) {
        drafts.push({
          ...row,
          title: draft.title,
          client_name: draft.clientName,
          origin_kind: kind,
          source_name: (kind === "obra" ? project : quote) ?? null,
          ready: reviewReady,
        });
      }
      count += 1;
    }

    cursor = rows.at(-1);
  }

  return {
    status: "ready",
    drafts,
    count,
    all,
    ready,
    pending: all - ready,
  } as const;
}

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

  handleDraftReadError("Listado de borradores", error);
  return listDraftsWithoutDashboardQuery(
    supabase,
    tenantId,
    filters,
    page,
    pageSize,
  );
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
