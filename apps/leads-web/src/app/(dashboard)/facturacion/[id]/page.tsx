import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { InvoiceDraftEditor } from "@/components/invoices/InvoiceDraftEditor";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import {
  getInvoiceDraft,
  getInvoiceDraftAccess,
} from "@/lib/invoice-draft-records";

export default async function InvoiceDraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const access = await getInvoiceDraftAccess();
  if (!access) notFound();
  const { draft, revision } = await getInvoiceDraft(access.tenantId, id);

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/facturacion"
        className="mb-4 inline-block text-sm text-muted hover:text-text"
      >
        ← Facturación
      </Link>
      <PageHeader title="Borrador de factura" description={draft.title} />
      <InvoiceDraftEditor
        key={id}
        id={id}
        initialDraft={draft}
        initialRevision={revision}
        canEdit={access.canEdit}
      />
    </div>
  );
}
