import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { getCurrentTenant, getCurrentTenantId } from "@/lib/tenant/context";

export async function listBusinessQuotes(page: number, pageSize: number) {
  const tenantId = await getCurrentTenantId();
  if (!tenantId) return { error: true, quotes: [], count: 0 };

  const supabase = await createClient();
  const offset = (page - 1) * pageSize;
  const { data, error, count } = await supabase.from("quotes")
    .select("id, title, client_name, total, status, updated_at", { count: "exact" })
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + pageSize - 1);

  return { error: Boolean(error), quotes: data ?? [], count: count ?? 0 };
}

export async function getApprovedQuoteSummary(quoteId: string, tenantId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("quotes")
    .select("id, title, accepted_at, subtotal, discount_amount, total")
    .eq("tenant_id", tenantId)
    .eq("id", quoteId)
    .eq("status", "accepted")
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id as string,
    title: data.title as string,
    acceptedAt: data.accepted_at as string | null,
    baseAmount: Number(data.subtotal) - Number(data.discount_amount),
    total: Number(data.total),
  };
}

export async function getQuoteRecord(quoteId: string, leadId?: string) {
  const uuid = z.string().uuid();
  if (!uuid.safeParse(quoteId).success || (leadId !== undefined && !uuid.safeParse(leadId).success)) return null;

  const tenantId = await getCurrentTenantId();
  if (!tenantId) return null;

  const supabase = await createClient();
  const query = supabase.from("quotes")
    .select(`
      id, lead_id, title, revision, status, updated_at, document_date, business_snapshot,
      client_name, site_address,
      discount_percent, tax_percent, subtotal, discount_amount, tax_amount, total,
      estimated_material_cost, estimated_labor_cost, estimated_other_cost,
      contingency_percent, target_margin_percent,
      quote_sections (
        id, title, position,
        quote_items (id, description, unit, quantity, unit_price, line_total, position)
      )
    `)
    .eq("tenant_id", tenantId)
    .eq("id", quoteId);

  if (leadId !== undefined) query.eq("lead_id", leadId).eq("status", "draft");

  const { data, error } = await query.maybeSingle();
  if (error) {
    if (process.env.NODE_ENV === "development") {
      console.error("[Presupuestos] Supabase no pudo cargar el presupuesto", {
        code: error.code,
        message: error.message,
      });
    }
    throw new Error("No se pudo cargar el presupuesto.");
  }
  if (!data) return null;

  data.quote_sections.sort((a, b) => a.position - b.position);
  for (const section of data.quote_sections) {
    section.quote_items.sort((a, b) => a.position - b.position);
  }

  return data;
}

export async function getQuoteBusiness() {
  const tenant = await getCurrentTenant();
  if (!tenant) return null;

  const name = tenant.nombre_comercial?.trim() || tenant.nombre_legal?.trim() || tenant.nombre;
  const legalName = tenant.nombre_legal?.trim();
  const locality = [tenant.codigo_postal, tenant.ciudad].filter(Boolean).join(" ");
  return {
    name: String(name),
    details: [
      legalName !== name ? legalName : null,
      tenant.nif ? `NIF ${tenant.nif}` : null,
      tenant.direccion,
      locality,
      [tenant.email, tenant.telefono].filter(Boolean).join(" · "),
    ].filter((line): line is string => Boolean(line)),
  };
}

export async function getQuoteDocument(quoteId: string) {
  const quote = await getQuoteRecord(quoteId);
  if (!quote) return null;

  const business = quote.status === "draft"
    ? await getQuoteBusiness()
    : quote.business_snapshot as NonNullable<Awaited<ReturnType<typeof getQuoteBusiness>>> | null;

  return business ? { quote, business } : null;
}

export type QuoteDocument = NonNullable<Awaited<ReturnType<typeof getQuoteDocument>>>;
