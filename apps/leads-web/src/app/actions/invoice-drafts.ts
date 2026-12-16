"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  getInvoiceDraftAccess,
  invoiceDraftUnavailableMessage,
  logInvoiceDraftError,
} from "@/lib/invoice-draft-records";
import { calculateInvoiceDraft, invoiceDraftSchema } from "@/lib/invoice-draft";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { createAdminClient } from "@/lib/supabase/admin";

const saveSchema = z.object({
  id: z.uuid(),
  revision: z.number().int().positive().max(2147483646).nullable(),
  draft: invoiceDraftSchema,
});

export async function saveInvoiceDraft(
  input: z.input<typeof saveSchema>,
): Promise<{ error: string } | { revision: number }> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success)
    return {
      error:
        parsed.error.issues[0]?.message ?? "Revisa los datos del borrador.",
    };

  const access = await getInvoiceDraftAccess();
  if (!access?.canEdit)
    return { error: "No tienes permiso para guardar borradores de facturas." };

  const subscription = await requireActiveSubscription();
  if (!subscription.allowed)
    return {
      error: subscription.error ?? "Se requiere una suscripción activa.",
    };

  const { id, revision, draft } = parsed.data;
  const { totalCents } = calculateInvoiceDraft(draft);
  // PostgreSQL bigint travels as a decimal string to preserve precision.
  const { data, error } = await createAdminClient().rpc("save_invoice_draft", {
    p_tenant_id: access.tenantId,
    p_actor_id: access.actorId,
    p_id: id,
    p_expected_revision: revision,
    p_draft: draft,
    p_total_cents: totalCents.toString(),
  });

  if (error || typeof data !== "number") {
    if (error?.code === "P0001") return { error: error.message };
    if (error?.code === "42501")
      return { error: "Ya no tienes acceso para guardar este borrador." };
    if (error) {
      logInvoiceDraftError("Guardar borrador", error.code);
      if (
        error.code === "PGRST202" ||
        error.code === "42883" ||
        error.code === "42P01"
      ) {
        return { error: invoiceDraftUnavailableMessage };
      }
    }
    return { error: "No se pudo guardar el borrador. Inténtalo de nuevo." };
  }

  revalidatePath("/facturacion");
  revalidatePath(`/facturacion/${id}`);
  return { revision: data };
}
