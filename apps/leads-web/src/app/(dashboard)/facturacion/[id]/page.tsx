import { ClipboardCheck, Download, Eye } from "lucide-react";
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

  const pdfUrl = `/facturacion/${id}/pdf`;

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
            actions={
              <div className="space-y-2 sm:text-right">
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/facturacion/${id}/revision`}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover"
                  >
                    <ClipboardCheck size={16} aria-hidden /> Revisar antes de
                    emitir
                  </Link>
                  <a
                    href={pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
                  >
                    <Eye size={16} aria-hidden /> Vista previa
                    <span className="sr-only"> (abre en otra pestaña)</span>
                  </a>
                  <a
                    href={`${pdfUrl}?descargar=1`}
                    download
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
                  >
                    <Download size={16} aria-hidden /> Descargar PDF
                  </a>
                </div>
                <p className="text-xs text-muted">
                  El PDF y la revisión usan la última versión guardada.
                </p>
              </div>
            }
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
