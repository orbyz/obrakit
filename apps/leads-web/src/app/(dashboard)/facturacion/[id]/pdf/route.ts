import { z } from "zod";

import { generateInvoiceDraftPdf } from "@/lib/invoice-draft-pdf";
import {
  getInvoiceDraft,
  getInvoiceDraftAccess,
} from "@/lib/invoice-draft-records";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { getCurrentTenant } from "@/lib/tenant/context";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return new Response(null, { status: 404 });

  const access = await getInvoiceDraftAccess();
  if (!access || !(await requireActiveSubscription()).allowed)
    return new Response(null, { status: 404 });

  const result = await getInvoiceDraft(access.tenantId, id);
  if (result.status !== "ready") {
    return new Response("No se pudo cargar el borrador.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const business = await getCurrentTenant();
  if (!business || business.id !== access.tenantId)
    return new Response(null, { status: 404 });

  const pdf = await generateInvoiceDraftPdf(result.draft, business);
  const disposition =
    new URL(request.url).searchParams.get("descargar") === "1"
      ? "attachment"
      : "inline";

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="borrador-factura-${id}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
