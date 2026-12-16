import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { VerifactuTestButton } from "@/components/invoices/VerifactuTestButton";
import { InvoiceOriginSummary } from "@/components/invoices/InvoiceOriginSummary";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatInvoiceCents } from "@/lib/invoice-draft";
import {
  getInvoiceDraft,
  getInvoiceDraftAccess,
  invoiceDraftUnavailableMessage,
} from "@/lib/invoice-draft-records";
import { reviewInvoiceDraft } from "@/lib/invoice-draft-review";
import { getCurrentTenant } from "@/lib/tenant/context";
import {
  getVerifactuTestRecord,
  isVerifactuTestEnvironment,
} from "@/lib/verifactu/test-records";

function formatDate(value: string) {
  return value ? value.split("-").reverse().join("/") : "Pendiente";
}

const vatFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });

export default async function InvoiceDraftReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const access = await getInvoiceDraftAccess();
  if (!access) notFound();
  const result = await getInvoiceDraft(access.tenantId, id);
  const draftUrl = `/facturacion/${id}`;

  if (result.status !== "ready") {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="Revisar antes de emitir" />
        <Alert variant="error">{invoiceDraftUnavailableMessage}</Alert>
      </div>
    );
  }

  const [business, test] = await Promise.all([
    getCurrentTenant(),
    access.canEdit && isVerifactuTestEnvironment()
      ? getVerifactuTestRecord(access.tenantId, id)
      : null,
  ]);
  if (!business || business.id !== access.tenantId)
    throw new Error("No se pudieron cargar los datos de Empresa.");
  const { draft, revision, storedTotalCents } = result;
  const { pending, warnings, totals } = reviewInvoiceDraft(
    draft,
    business,
    storedTotalCents,
  );
  const status = pending.length
    ? "Datos pendientes"
    : warnings.length
      ? "Hay avisos que revisar"
      : "Datos comprobados";

  const reviewFacts = [
    {
      label: "Empresa emisora",
      values: [
        business.nombre_legal || "Nombre legal pendiente",
        business.nif ? `NIF ${business.nif}` : "NIF pendiente",
        business.direccion || "Domicilio fiscal pendiente",
        [business.codigo_postal, business.ciudad].filter(Boolean).join(" "),
      ],
    },
    {
      label: "Cliente",
      values: [
        draft.clientName || "Nombre pendiente",
        draft.clientTaxId ? `NIF ${draft.clientTaxId}` : "NIF pendiente",
        draft.clientAddress || "Domicilio fiscal pendiente",
      ],
    },
    {
      label: "Fecha de la operación",
      values: [formatDate(draft.operationDate)],
    },
    {
      label: "Vencimiento previsto",
      values: [draft.dueDate ? formatDate(draft.dueDate) : "Sin indicar"],
    },
  ];

  function renderIssues(issues: typeof pending) {
    return (
      <ul className="space-y-3">
        {issues.map(({ field, message, target }) => (
          <li
            key={message}
            className="border-b border-border pb-3 last:border-0 last:pb-0"
          >
            <p className="text-sm font-semibold">{field}</p>
            <p className="mt-1 text-sm text-muted">{message}</p>
            {access?.canEdit && (
              <Link
                href={
                  target === "empresa" ? "/empresa" : `${draftUrl}#${target}`
                }
                className="mt-1 inline-block text-sm font-medium underline underline-offset-2"
              >
                {target === "empresa" ? "Ir a Empresa" : "Ir al campo"}
              </Link>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Link
        href={draftUrl}
        className="mb-4 inline-block text-sm text-muted hover:text-text"
      >
        ← Volver al borrador
      </Link>
      <PageHeader
        title="Revisar antes de emitir"
        description={draft.title}
        actions={
          <Badge
            variant={
              pending.length
                ? "danger"
                : warnings.length
                  ? "warning"
                  : "success"
            }
            size="md"
          >
            {status}
          </Badge>
        }
      />
      <p className="mb-4 text-sm text-muted">
        Versión guardada {revision} · Revisión de factura completa nacional ·
        Pendiente de emisión
      </p>
      {draft.origin && <InvoiceOriginSummary origin={draft.origin} />}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          {pending.length > 0 && (
            <PageSection title="Datos por completar">
              {renderIssues(pending)}
            </PageSection>
          )}
          {warnings.length > 0 && (
            <PageSection title="Avisos">{renderIssues(warnings)}</PageSection>
          )}
          {pending.length === 0 && warnings.length === 0 && (
            <PageSection title="Revisión completada">
              <p className="text-sm text-muted">
                Los campos fiscales revisados están completos y el total
                coincide con la versión guardada.
              </p>
            </PageSection>
          )}
          <PageSection title="Datos del borrador">
            <dl className="grid gap-4 break-words text-sm sm:grid-cols-2">
              {reviewFacts.map(({ label, values }) => (
                <div key={label}>
                  <dt className="mb-1 font-semibold">{label}</dt>
                  <dd className="space-y-0.5 text-muted">
                    {values.filter(Boolean).map((value, index) => (
                      <p key={index}>{value}</p>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </PageSection>
        </div>
        <div className="space-y-4">
          <PageSection title="Importes del borrador">
            <dl className="mb-5 space-y-2 text-sm">
              {(
                [
                  ["Subtotal", totals.subtotalCents],
                  ["Descuento", totals.discountCents],
                  ["Base imponible", totals.baseCents],
                  ["IVA", totals.vatCents],
                  ["Total", totals.totalCents],
                ] as const
              ).map(([label, amount]) => (
                <div
                  key={label}
                  className={
                    label === "Total"
                      ? "flex justify-between gap-3 border-t pt-2 font-semibold"
                      : "flex justify-between gap-3"
                  }
                >
                  <dt>{label}</dt>
                  <dd className="tabular-nums">{formatInvoiceCents(amount)}</dd>
                </div>
              ))}
            </dl>
            {totals.vatBreakdown.length > 0 && (
              <Table aria-label="Desglose de IVA">
                <TableHeader>
                  <TableRow>
                    <TableHead>IVA</TableHead>
                    <TableHead className="text-right">Base</TableHead>
                    <TableHead className="text-right">Cuota</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {totals.vatBreakdown.map((row) => (
                    <TableRow key={row.rate}>
                      <TableCell>{vatFormat.format(row.rate)} %</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatInvoiceCents(row.baseCents)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatInvoiceCents(row.vatCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </PageSection>
          {test && (
            <PageSection
              title="VERI*FACTU en DEV"
              description="El registro se guarda en DEV. Esta acción no envía datos a la AEAT."
            >
              {test.status === "unavailable" ? (
                <Alert variant="error">
                  Falta aplicar la migración de registros de prueba en DEV.
                </Alert>
              ) : test.record ? (
                <div className="space-y-4">
                  <dl className="grid gap-3 text-sm">
                    <div>
                      <dt className="text-muted">Número de prueba</dt>
                      <dd className="font-semibold">
                        {test.record.invoice_number}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">
                        Versión del borrador registrada
                      </dt>
                      <dd>{test.record.draft_revision}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Huella SHA-256</dt>
                      <dd className="break-all font-mono text-xs">
                        {test.record.record_hash}
                      </dd>
                    </div>
                  </dl>
                  {test.record.draft_revision !== revision && (
                    <p className="text-sm text-muted">
                      El XML corresponde a la versión{" "}
                      {test.record.draft_revision} del borrador. Estás revisando
                      la versión {revision}.
                    </p>
                  )}
                  <a
                    href={`${draftUrl}/revision/xml`}
                    download
                    className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted"
                  >
                    Descargar XML de prueba
                  </a>
                </div>
              ) : (
                <VerifactuTestButton
                  draftId={id}
                  revision={revision}
                  blocked={pending.length > 0}
                />
              )}
            </PageSection>
          )}
        </div>
      </div>
    </div>
  );
}
