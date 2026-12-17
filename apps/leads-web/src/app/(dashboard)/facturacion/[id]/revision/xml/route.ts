import { z } from "zod";

import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isVerifactuTestEnvironment,
  isVerifactuTestSchemaUnavailable,
} from "@/lib/verifactu/test-records";

const cacheHeaders = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success || !isVerifactuTestEnvironment()) {
    return new Response(null, { status: 404, headers: cacheHeaders });
  }

  const access = await getInvoiceDraftAccess();
  if (!access?.canEdit || !(await requireActiveSubscription()).allowed) {
    return new Response(null, { status: 404, headers: cacheHeaders });
  }

  const { data, error } = await createAdminClient()
    .from("verifactu_test_invoices")
    .select("record_xml")
    .eq("tenant_id", access.tenantId)
    .eq("draft_id", id)
    .maybeSingle<{ record_xml: string }>();

  if (error) {
    return new Response(null, {
      status: isVerifactuTestSchemaUnavailable(error) ? 503 : 500,
      headers: cacheHeaders,
    });
  }
  if (!data) return new Response(null, { status: 404, headers: cacheHeaders });

  return new Response(data.record_xml, {
    headers: {
      ...cacheHeaders,
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="verifactu-prueba-${id}.xml"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
