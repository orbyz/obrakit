import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { InvoiceOriginSummary } from "@/components/invoices/InvoiceOriginSummary";
import { InvoiceDraftEditor } from "@/components/invoices/InvoiceDraftEditor";
import { Alert } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import {
  getInvoiceDraft,
  getInvoiceDraftAccess,
  invoiceDraftUnavailableMessage,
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
  const result = await getInvoiceDraft(access.tenantId, id);

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href="/facturacion"
        className="mb-4 inline-block text-sm text-muted hover:text-text"
      >
        ← Facturación
      </Link>
      {result.status === "ready" ? (
        <>
          <PageHeader
            title="Borrador de factura"
            description={result.draft.title}
          />
          {result.draft.origin && (
            <InvoiceOriginSummary origin={result.draft.origin} />
          )}
          <InvoiceDraftEditor
            key={id}
            id={id}
            initialDraft={result.draft}
            initialRevision={result.revision}
            canEdit={access.canEdit}
          />
        </>
      ) : (
        <>
          <PageHeader title="Borrador de factura" />
          <Alert variant="error">{invoiceDraftUnavailableMessage}</Alert>
        </>
      )}
    </div>
  );
}
