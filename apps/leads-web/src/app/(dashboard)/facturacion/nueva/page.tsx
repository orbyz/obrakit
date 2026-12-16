import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { InvoiceDraftEditor } from "@/components/invoices/InvoiceDraftEditor";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { emptyInvoiceDraft } from "@/lib/invoice-draft";
import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";

export default async function NewInvoiceDraftPage() {
  const access = await getInvoiceDraftAccess();
  if (!access) notFound();
  if (!access.canEdit) redirect("/facturacion");

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/facturacion"
        className="mb-4 inline-block text-sm text-muted hover:text-text"
      >
        ← Facturación
      </Link>
      <PageHeader
        title="Nueva factura"
        description="Prepara un borrador de factura manual."
      />
      <InvoiceDraftEditor
        id={randomUUID()}
        initialDraft={emptyInvoiceDraft}
        initialRevision={null}
        canEdit
      />
    </div>
  );
}
