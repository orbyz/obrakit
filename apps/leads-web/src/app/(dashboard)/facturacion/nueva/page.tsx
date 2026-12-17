import { randomUUID } from "node:crypto";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { InvoiceDraftEditor } from "@/components/invoices/InvoiceDraftEditor";
import { InvoiceOriginSummary } from "@/components/invoices/InvoiceOriginSummary";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import {
  emptyInvoiceDraft,
  invoiceOriginKind,
  invoiceOriginSelection,
} from "@/lib/invoice-draft";
import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import {
  getInvoiceOrigin,
  listInvoiceOrigins,
  prefillInvoiceDraft,
} from "@/lib/invoice-origins";

const basePath = "/facturacion/nueva";
const pageSize = 25;
const origins = [
  {
    href: `${basePath}?origen=manual`,
    title: "Manual",
    description: "Añade los datos del cliente y los conceptos desde cero.",
  },
  {
    href: `${basePath}?origen=presupuesto`,
    title: "Desde presupuesto aceptado",
    description:
      "Copia el cliente, los conceptos y los importes del presupuesto.",
  },
  {
    href: `${basePath}?origen=obra`,
    title: "Desde una obra",
    description:
      "Vincula la factura a la obra y recupera su presupuesto si tiene uno aprobado.",
  },
];

function OriginOptions() {
  return (
    <ul className="space-y-4">
      {origins.map(({ href, title, description }) => (
        <li key={href}>
          <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1 text-sm text-muted">{description}</p>
            </div>
            <Link
              href={href}
              aria-label={`Elegir origen: ${title}`}
              className="inline-flex h-11 w-fit items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
            >
              Elegir
            </Link>
          </Card>
        </li>
      ))}
    </ul>
  );
}

async function OriginPicker({
  tenantId,
  kind,
  requestedPage,
}: {
  tenantId: string;
  kind: "presupuesto" | "obra";
  requestedPage?: string;
}) {
  const pageNumber = Number(requestedPage);
  const page =
    Number.isSafeInteger(pageNumber) && pageNumber > 0 && pageNumber <= 100000
      ? pageNumber
      : 1;
  const { entries, count } = await listInvoiceOrigins(
    tenantId,
    kind,
    page,
    pageSize,
  );
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const href = `${basePath}?origen=${kind}`;
  if (page > pages) redirect(`${href}&pagina=${pages}`);

  return (
    <PageSection
      title={
        kind === "presupuesto"
          ? "Elige un presupuesto aceptado"
          : "Elige una obra"
      }
    >
      {entries.length === 0 ? (
        <p className="text-sm text-muted">
          {kind === "presupuesto"
            ? "Todavía no hay presupuestos aceptados."
            : "Todavía no hay obras."}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {entries.map((entry) => (
            <li key={entry.id}>
              <Link
                href={`${href}&id=${entry.id}`}
                className="block rounded-md px-2 py-3 hover:bg-surface-muted"
              >
                <span className="block break-words font-medium">
                  {entry.label}
                </span>
                {entry.client && (
                  <span className="text-sm text-muted">{entry.client}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav
          aria-label="Páginas de resultados"
          className="mt-4 flex flex-wrap items-center gap-4 text-sm"
        >
          <span>
            Página {page} de {pages}
          </span>
          {page > 1 && (
            <Link className="underline" href={`${href}&pagina=${page - 1}`}>
              Anterior
            </Link>
          )}
          {page < pages && (
            <Link className="underline" href={`${href}&pagina=${page + 1}`}>
              Siguiente
            </Link>
          )}
        </nav>
      )}
    </PageSection>
  );
}

export default async function NewInvoiceDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ origen?: string; id?: string; pagina?: string }>;
}) {
  const access = await getInvoiceDraftAccess();
  if (!access) notFound();
  if (!access.canEdit) redirect("/facturacion");

  const { origen, id, pagina } = await searchParams;
  const kind = invoiceOriginKind.safeParse(origen);
  const selection = invoiceOriginSelection.safeParse({ kind: origen, id });
  if (origen !== undefined && origen !== "manual" && !kind.success) notFound();
  if (id !== undefined && !selection.success) notFound();

  const resolved = selection.success
    ? await getInvoiceOrigin(access.tenantId, selection.data)
    : null;
  if (selection.success && !resolved) notFound();

  const prefill = resolved
    ? prefillInvoiceDraft(resolved.quote, resolved.project)
    : null;
  let content = <OriginOptions />;
  if (prefill && !prefill.success) {
    content = (
      <Alert variant="error">
        {prefill.error.issues[0]?.message ??
          "No se pudieron copiar los datos del origen."}
      </Alert>
    );
  } else if (origen === "manual" || prefill?.success) {
    const draftId = randomUUID();
    content = (
      <InvoiceDraftEditor
        key={draftId}
        id={draftId}
        initialDraft={prefill?.data ?? emptyInvoiceDraft}
        initialRevision={null}
        canEdit
        source={selection.success ? selection.data : undefined}
      />
    );
  } else if (kind.success) {
    content = (
      <OriginPicker
        tenantId={access.tenantId}
        kind={kind.data}
        requestedPage={pagina}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href={origen ? basePath : "/facturacion"}
        className="mb-4 inline-block text-sm text-muted hover:text-text"
      >
        {origen ? "← Elegir origen" : "← Facturación"}
      </Link>
      <PageHeader title="Nueva factura" />
      {resolved && <InvoiceOriginSummary origin={resolved.origin} />}
      {content}
    </div>
  );
}
