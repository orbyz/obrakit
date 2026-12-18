import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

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
    <div className="mx-auto max-w-7xl">
      <Link href="/facturacion" className="mb-4 inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <ArrowLeft size={17} aria-hidden="true" /> Volver a Facturación
      </Link>
      {result.status === "ready" ? (
        <InvoiceDraftEditor
          key={id}
          id={id}
          initialDraft={result.draft}
          initialRevision={result.revision}
          canEdit={access.canEdit}
          savedDocument={{ totalCents: result.storedTotalCents, origin: result.draft.origin }}
        />
      ) : (
        <>
          <PageHeader title="Borrador de factura" />
          <Alert variant="error">{invoiceDraftUnavailableMessage}</Alert>
        </>
      )}
    </div>
  );
}
