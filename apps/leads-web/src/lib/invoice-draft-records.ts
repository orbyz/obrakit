import { notFound } from "next/navigation";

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
  if (error.code === "PGRST205" || error.code === "42P01") {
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
      "id, title:draft->>title, client_name:draft->>clientName, total_cents::text, updated_at",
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
        total_cents: string;
        updated_at: string;
      }>
    >();

  if (error) return handleDraftReadError("Listado de borradores", error);

  return { status: "ready", drafts: data ?? [], count: count ?? 0 } as const;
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
