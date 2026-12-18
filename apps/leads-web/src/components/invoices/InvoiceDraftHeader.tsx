import { ClipboardCheck, Download, Eye } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatInvoiceCents, type InvoiceOrigin } from "@/lib/invoice-draft";

import { InvoiceOriginSummary } from "./InvoiceOriginSummary";

const secondaryLink = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

export function InvoiceDraftHeader({ id, title, client, origin, totalCents, dirty, canEdit }: {
  id: string;
  title: string;
  client: string;
  origin?: InvoiceOrigin;
  totalCents: string;
  dirty: boolean;
  canEdit: boolean;
}) {
  const path = `/facturacion/${id}`;
  return (
    <Card className="space-y-4 rounded-xl p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2" role="status">
            <Badge>Borrador de factura</Badge>
            {!canEdit && <Badge>Solo lectura</Badge>}
            {dirty && <Badge variant="warning">Cambios sin guardar</Badge>}
          </div>
          <h1 className="break-words text-2xl font-bold tracking-tight text-text sm:text-3xl">{title}</h1>
          <p className="break-words text-sm text-muted">{client || "Cliente pendiente"}</p>
        </div>
        <dl className="sm:text-right">
          <dt className="text-sm text-muted">Total guardado</dt>
          <dd className="text-2xl font-semibold tabular-nums text-text">{formatInvoiceCents(totalCents, { groupThousands: true })}</dd>
        </dl>
      </div>
      {origin ? <InvoiceOriginSummary origin={origin} /> : <p className="text-sm text-muted">Origen manual</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Link href={`${path}/revision`} target={dirty ? "_blank" : undefined}
          rel={dirty ? "noopener noreferrer" : undefined} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-secondary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <ClipboardCheck size={16} aria-hidden="true" /> Revisar borrador
          {dirty && <span className="sr-only"> (abre la versión guardada en otra pestaña)</span>}
        </Link>
        <a href={`${path}/pdf`} target="_blank" rel="noopener noreferrer" className={secondaryLink}>
          <Eye size={16} aria-hidden="true" /> Vista previa del PDF<span className="sr-only"> (abre en otra pestaña)</span>
        </a>
        <a href={`${path}/pdf?descargar=1`} download className={secondaryLink}>
          <Download size={16} aria-hidden="true" /> Descargar PDF
        </a>
      </div>
      {dirty && <p className="text-sm text-muted">La revisión y el PDF abren la última versión guardada en otra pestaña. Guarda para incluir estos cambios.</p>}
    </Card>
  );
}
