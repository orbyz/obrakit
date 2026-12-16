import { notFound } from "next/navigation";

import { invoiceDraftSchema } from "@/lib/invoice-draft";
import { createClient } from "@/lib/supabase/server";

type BillingRole = "owner" | "admin" | "viewer";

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

export async function listInvoiceDrafts(
  tenantId: string,
  page: number,
  pageSize: number,
) {
  const supabase = await createClient();
  const offset = (page - 1) * pageSize;
  const { data, error, count } = await supabase
    .from("invoice_drafts")
    .select(
      "id, title:draft->>title, client_name:draft->>clientName, total_cents, updated_at",
      { count: "exact" },
    )
    .eq("tenant_id", tenantId)
    .order("updated_at", { ascending: false })
    .order("id")
    .range(offset, offset + pageSize - 1)
    .returns<
      Array<{
        id: string;
        title: string;
        client_name: string;
        total_cents: number;
        updated_at: string;
      }>
    >();

  if (error)
    throw new Error("No se pudieron cargar los borradores de facturas.");
  return { drafts: data ?? [], count: count ?? 0 };
}

export async function getInvoiceDraft(tenantId: string, id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoice_drafts")
    .select("revision, draft")
    .eq("tenant_id", tenantId)
    .eq("id", id)
    .maybeSingle<{ revision: number; draft: unknown }>();

  if (error) throw new Error("No se pudo cargar el borrador de factura.");
  if (!data) notFound();

  return {
    revision: data.revision,
    draft: invoiceDraftSchema.parse(data.draft),
  };
}
