"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createVerifactuTestConnection,
  readVerifactuTestRegistration,
  type AgencyResponse,
} from "@/lib/verifactu/agency-test-transport";
import { getVerifactuTestAgencyConfig } from "@/lib/verifactu/test-agency-config";
import {
  isVerifactuTestEnvironment,
  isVerifactuTestSchemaUnavailable,
} from "@/lib/verifactu/test-records";

export async function sendVerifactuTestRecord(
  draftId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!z.uuid().safeParse(draftId).success || !isVerifactuTestEnvironment()) {
    return { ok: false, message: "El envío de prueba está disponible en DEV." };
  }

  const access = await getInvoiceDraftAccess();
  if (!access?.canEdit || !(await requireActiveSubscription()).allowed) {
    return {
      ok: false,
      message: "No tienes permiso para enviar este registro de prueba.",
    };
  }
  const config = getVerifactuTestAgencyConfig(access.tenantId);
  if (!config)
    return {
      ok: false,
      message:
        "Configura el certificado para el envío de prueba de esta empresa.",
    };
  const db = createAdminClient();
  const { data: record, error: readError } = await db
    .from("verifactu_test_invoices")
    .select("issuer_nif, record_xml")
    .eq("tenant_id", access.tenantId)
    .eq("draft_id", draftId)
    .maybeSingle<{ issuer_nif: string; record_xml: string }>();
  if (readError || !record || record.issuer_nif !== config.issuerNif) {
    return {
      ok: false,
      message: "No hay un registro de prueba para el emisor autorizado.",
    };
  }

  try {
    const identity = readVerifactuTestRegistration(record.record_xml);
    if (
      identity.issuer !== config.issuerNif ||
      identity.producerNif !== config.producerNif
    ) {
      return {
        ok: false,
        message:
          "Este XML se generó con otros datos. Genera un registro desde un borrador de prueba nuevo.",
      };
    }
  } catch {
    return {
      ok: false,
      message: "El XML guardado no es válido para este envío de prueba.",
    };
  }

  let connection;
  try {
    connection = createVerifactuTestConnection({
      pfx: Buffer.from(config.pfxBase64, "base64"),
      passphrase: config.passphrase,
      type: config.certificateType,
    });
  } catch {
    return {
      ok: false,
      message: "Revisa el archivo del certificado y su contraseña.",
    };
  }

  const { data: claim, error } = await db.rpc(
    "claim_verifactu_test_submission",
    {
      p_tenant_id: access.tenantId,
      p_actor_id: access.actorId,
      p_draft_id: draftId,
      p_issuer_nif: config.issuerNif,
    },
  );
  const path = `/facturacion/${draftId}/revision`;
  if (error)
    return {
      ok: false,
      message: isVerifactuTestSchemaUnavailable(error)
        ? "Falta aplicar la migración de envíos de prueba en DEV."
        : "No se pudo iniciar el envío de prueba.",
    };
  if (claim?.status === "existing") {
    revalidatePath(path);
    return { ok: true };
  }
  if (claim?.status === "waiting") {
    return {
      ok: false,
      message: `Quedan ${Math.max(1, Number(claim.seconds))} s para el siguiente envío de prueba.`,
    };
  }
  if (claim?.status !== "claimed")
    return { ok: false, message: "No se pudo iniciar el envío de prueba." };

  let reply: AgencyResponse | undefined;
  try {
    reply = await connection.send(record.record_xml);
  } catch {
    // A transport failure can occur after the AEAT has received the XML.
    // Keep the claim and leave the result unconfirmed.
  }
  const { data: saved, error: saveError } = await db
    .from("verifactu_test_submissions")
    .update({
      status: reply?.status ?? "sin_confirmar",
      response_code: reply?.code ?? null,
      response_detail: reply?.detail ?? null,
      csv: reply?.csv ?? null,
      wait_seconds: reply?.waitSeconds ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("tenant_id", access.tenantId)
    .eq("draft_id", draftId)
    .eq("status", "enviando")
    .select("status")
    .maybeSingle();
  revalidatePath(path);

  return saveError || !saved
    ? {
        ok: false,
        message:
          "El intento quedó registrado, pero no se pudo guardar la respuesta de la AEAT.",
      }
    : { ok: true };
}
