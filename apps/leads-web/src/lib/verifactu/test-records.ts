import { createAdminClient } from "@/lib/supabase/admin";

const developmentSupabaseHost = "edywpiolqjeweukayahz.supabase.co";

export function isVerifactuTestEnvironment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return false;

  try {
    const target = new URL(url);
    return (
      target.protocol === "https:" &&
      target.hostname === developmentSupabaseHost
    );
  } catch {
    return false;
  }
}

export function isVerifactuTestSchemaUnavailable(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    ["PGRST202", "PGRST205", "42883", "42P01"].includes(String(error.code))
  );
}

type TestRecord = {
  draft_revision: number;
  invoice_number: string;
  record_hash: string;
};

export async function getVerifactuTestRecord(
  tenantId: string,
  draftId: string,
) {
  const { data, error } = await createAdminClient()
    .from("verifactu_test_invoices")
    .select("draft_revision, invoice_number, record_hash")
    .eq("tenant_id", tenantId)
    .eq("draft_id", draftId)
    .maybeSingle<TestRecord>();

  if (error) {
    if (isVerifactuTestSchemaUnavailable(error))
      return { status: "unavailable" } as const;
    throw new Error("No se pudo consultar el registro VERI*FACTU de prueba.");
  }

  return { status: "ready", record: data } as const;
}
