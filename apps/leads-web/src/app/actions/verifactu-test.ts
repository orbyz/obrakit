"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isVerifactuTestEnvironment,
  isVerifactuTestSchemaUnavailable,
} from "@/lib/verifactu/test-records";
import { getVerifactuTestAgencyConfig } from "@/lib/verifactu/test-agency-config";
import {
  recordVerifactuTestInvoice,
  VerifactuTestIssuanceError,
} from "@/lib/verifactu/test-issuance";

const input = z.object({
  draftId: z.uuid(),
  revision: z.number().int().positive(),
});

// Fictitious installation data for local DEV rehearsals without a certificate.
const system = {
  producer: { name: "Productor ficticio de ObraKit", nif: "00000000T" },
  name: "ObraKit",
  id: "OK",
  version: "0.0.0-prueba",
  hasMultipleTaxpayers: true,
};

export async function generateVerifactuTestRecord(
  draftId: string,
  revision: number,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const args = input.safeParse({ draftId, revision });
  if (!args.success || !isVerifactuTestEnvironment()) {
    return {
      ok: false,
      message: "La generación de registros de prueba está disponible en DEV.",
    };
  }

  const access = await getInvoiceDraftAccess();
  if (!access?.canEdit) {
    return {
      ok: false,
      message: "No tienes permiso para generar el registro de prueba.",
    };
  }

  const agency = getVerifactuTestAgencyConfig(access.tenantId);
  try {
    await recordVerifactuTestInvoice(createAdminClient(), {
      tenantId: access.tenantId,
      actorId: access.actorId,
      draftId: args.data.draftId,
      expectedRevision: args.data.revision,
      system: agency
        ? {
            ...system,
            producer: { name: agency.producerName, nif: agency.producerNif },
          }
        : system,
    });
  } catch (error) {
    if (isVerifactuTestSchemaUnavailable(error)) {
      return {
        ok: false,
        message: "Falta aplicar la migración de registros de prueba en DEV.",
      };
    }
    if (error instanceof VerifactuTestIssuanceError) {
      return { ok: false, message: error.message };
    }
    if (typeof error === "object" && error !== null && "code" in error) {
      if (error.code === "42501") {
        return {
          ok: false,
          message:
            "La prueba requiere acceso de edición y una suscripción activa.",
        };
      }
      if (error.code === "P0002") {
        return { ok: false, message: "No se encontró el borrador." };
      }
    }
    return {
      ok: false,
      message:
        "No se pudo generar el registro de prueba. Revisa los datos del borrador y vuelve a intentarlo.",
    };
  }

  revalidatePath(`/facturacion/${args.data.draftId}/revision`);
  return { ok: true };
}
