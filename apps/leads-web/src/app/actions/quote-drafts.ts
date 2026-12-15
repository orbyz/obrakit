"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { quoteDraftSchema, type DraftQuote } from "@/lib/quote-draft";
import { getQuoteRecord } from "@/lib/quote-records";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/tenant/context";

const uuid = z.string().uuid();

export async function listQuoteDrafts(leadId: string) {
  const tenantId = await getCurrentTenantId();
  if (!tenantId || !uuid.safeParse(leadId).success) return { error: true, drafts: [] };

  const supabase = await createClient();
  const { data, error } = await supabase.from("quotes")
    .select("id, title, total")
    .eq("tenant_id", tenantId)
    .eq("lead_id", leadId)
    .eq("status", "draft")
    .order("updated_at", { ascending: false });

  return { error: Boolean(error), drafts: data ?? [] };
}

export async function getQuoteDraft(leadId: string, quoteId: string) {
  const data = await getQuoteRecord(quoteId, leadId);
  if (!data) return null;

  const draft: DraftQuote = {
    title: data.title,
    discount_percent: String(data.discount_percent),
    tax_percent: String(data.tax_percent),
    sections: data.quote_sections.map((section) => ({
      id: section.id,
      title: section.title,
      items: section.quote_items.map((item) => ({
        id: item.id,
        description: item.description,
        unit: item.unit,
        quantity: String(item.quantity),
        unit_price: String(item.unit_price),
      })),
    })),
  };

  return { draft, revision: data.revision as number, clientName: data.client_name as string, address: data.site_address as string | null };
}

export async function saveQuoteDraft(
  leadId: string,
  quoteId: string,
  revision: number | null,
  draft: DraftQuote,
): Promise<{ error: string } | { revision: number }> {
  const params = z.tuple([uuid, uuid, z.number().int().positive().max(2147483647).nullable()]).safeParse([leadId, quoteId, revision]);
  if (!params.success) return { error: "El presupuesto no es válido." };

  const parsed = quoteDraftSchema.safeParse(draft);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del presupuesto." };

  const tenantId = await getCurrentTenantId();
  if (!tenantId) return { error: "No se encontró el negocio asociado." };

  const subscription = await requireActiveSubscription();
  if (!subscription.allowed) return { error: subscription.error ?? "Suscripción no activa." };

  const { data, error } = await createAdminClient().rpc("save_quote_draft", {
    p_tenant_id: tenantId,
    p_lead_id: leadId,
    p_quote_id: quoteId,
    p_expected_revision: revision,
    p_draft: parsed.data,
  }).single<{ revision: number }>();

  if (error || !data) {
    return { error: error?.code === "P0001"
      ? "No se pudo guardar esta versión. Vuelve a abrir el presupuesto desde el CRM y revisa los cambios."
      : "No se pudo guardar el borrador. Revisa los importes y vuelve a intentarlo." };
  }

  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${quoteId}`);
  revalidatePath(`/leads/${leadId}`);
  revalidatePath(`/leads/${leadId}/presupuestos/${quoteId}`);
  return { revision: data.revision };
}
