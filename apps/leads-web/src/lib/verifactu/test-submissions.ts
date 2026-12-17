import { createAdminClient } from "@/lib/supabase/admin";

import { isVerifactuTestSchemaUnavailable } from "./test-records";

export type TestSubmission = {
  status:
    | "enviando"
    | "aceptado"
    | "aceptado_con_errores"
    | "rechazado"
    | "error_servicio"
    | "sin_confirmar";
  started_at: string;
  response_code: string | null;
  response_detail: string | null;
  csv: string | null;
};

export async function getVerifactuTestSubmission(
  tenantId: string,
  draftId: string,
) {
  const { data, error } = await createAdminClient()
    .from("verifactu_test_submissions")
    .select("status, started_at, response_code, response_detail, csv")
    .eq("tenant_id", tenantId)
    .eq("draft_id", draftId)
    .maybeSingle<TestSubmission>();

  if (error) {
    if (isVerifactuTestSchemaUnavailable(error))
      return { status: "unavailable" } as const;
    throw new Error("No se pudo consultar la respuesta de la AEAT.");
  }
  if (
    data?.status === "enviando" &&
    Date.now() >= Date.parse(data.started_at) + 60_000
  ) {
    return {
      status: "ready",
      submission: { ...data, status: "sin_confirmar" },
    } as const;
  }
  return { status: "ready", submission: data } as const;
}
