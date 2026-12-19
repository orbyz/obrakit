import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { VerifactuTestSendButton } from "@/components/invoices/VerifactuTestSendButton";
import { VerifactuTestSubmissionStatus } from "@/components/invoices/VerifactuTestSubmissionStatus";
import { VerifactuTestButton } from "@/components/invoices/VerifactuTestButton";
import { InvoiceOriginSummary } from "@/components/invoices/InvoiceOriginSummary";
import { Card } from "@/components/ui/card";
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

import { getVerifactuTestAgencyConfig } from "@/lib/verifactu/test-agency-config";
import { getVerifactuTestSubmission } from "@/lib/verifactu/test-submissions";

function formatDate(value: string) {
  return value ? value.split("-").reverse().join("/") : "Pendiente";
}

const editLabels = {
  empresa: "Editar datos de Empresa",
  clientName: "Editar nombre del cliente",
  clientTaxId: "Editar NIF del cliente",
  clientAddress: "Editar domicilio fiscal",
  operationDate: "Editar fecha de la operación",
  dueDate: "Editar vencimiento",
  conceptos: "Revisar conceptos e importes",
};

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
  const savedTest = test?.status === "ready" && test.record;
  const agency = savedTest
    ? getVerifactuTestAgencyConfig(access.tenantId)
    : null;
  const submission = savedTest
    ? await getVerifactuTestSubmission(access.tenantId, id)
    : null;
  const { pending, warnings, totals } = reviewInvoiceDraft(
    draft,
    business,
    storedTotalCents,
  );
  const status = pending.length
    ? {
        icon: ClipboardList,
        title: "Faltan datos por completar",
        description:
          "Corrige los campos indicados y guarda el borrador para actualizar la revisión.",
        iconStyle: "bg-danger/10 text-danger",
      }
    : warnings.length
      ? {
          icon: TriangleAlert,
          title: "Hay avisos que revisar",
          description: "Comprueba los avisos antes de continuar.",
          iconStyle: "bg-warning/10 text-warning",
        }
      : {
          icon: CheckCircle2,
          title: "Datos del borrador comprobados",
          description:
            "Los campos revisados están completos y el total coincide con la versión guardada.",
          iconStyle: "bg-success/10 text-success",
        };
  const StatusIcon = status.icon;
  const firstIssue = pending[0] ?? warnings[0];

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

  function issueHref({ target, companyField }: (typeof pending)[number]) {
    if (target !== "empresa") return `${draftUrl}#${target}`;
    const query = new URLSearchParams({ borrador: id });
    if (companyField) query.set("campo", companyField);
    return `/empresa?${query}`;
  }

  function renderIssues(issues: typeof pending) {
    return (
      <ul className="divide-y divide-border">
        {issues.map((issue) => (
          <li
            key={issue.message}
            className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">{issue.field}</p>
              <p className="mt-1 text-sm leading-5 text-muted">{issue.message}</p>
            </div>
            {access?.canEdit && (
              <Link
                href={issueHref(issue)}
                className="inline-flex w-fit shrink-0 items-center gap-1 rounded-md py-1 text-sm font-medium underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {editLabels[issue.target]} <ArrowRight size={14} aria-hidden />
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
        className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-medium text-muted hover:text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden /> Volver al borrador
      </Link>
      <PageHeader
        title="Revisar antes de emitir"
        description={draft.title}
        actions={
          <a
            href={`${draftUrl}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Eye size={16} aria-hidden /> Vista previa del PDF
            <span className="sr-only"> (abre en otra pestaña)</span>
          </a>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-muted">
        <Badge>Borrador sin emitir</Badge>
        <span>Versión guardada {revision}</span>
      </div>
      {draft.origin && <InvoiceOriginSummary origin={draft.origin} />}
      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-start sm:gap-4 sm:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:min-w-[17rem]">
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${status.iconStyle}`}
          >
            <StatusIcon size={20} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold">{status.title}</h2>
            <p className="mt-1 text-sm leading-5 text-muted">
              {status.description}
            </p>
            {firstIssue && (
              <div className="mt-3 space-y-2">
                <p className="text-sm text-text"><strong>{firstIssue.field}.</strong> {firstIssue.message}</p>
                {access.canEdit && (
                  <Link href={issueHref(firstIssue)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                    {editLabels[firstIssue.target]} <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0 rounded-lg bg-surface-muted px-4 py-3">
          <dl>
            <dt className="text-sm text-muted">Total guardado</dt>
            <dd className="text-xl font-semibold tabular-nums text-text">{formatInvoiceCents(storedTotalCents, { groupThousands: true })}</dd>
          </dl>
          <a href="#importes-borrador" className="mt-1 inline-block rounded text-sm font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            Ver importes
          </a>
        </div>
        {test && (
          <a
            href="#prueba-verifactu"
            className="inline-flex min-h-9 shrink-0 items-center gap-2 self-start rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-muted sm:self-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            Ir a la prueba VERI*FACTU <ArrowDown size={16} aria-hidden />
          </a>
        )}
      </Card>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="contents lg:block lg:space-y-4">
          {(pending.length > 0 || warnings.length > 0) && (
            <PageSection title="Qué debes revisar" className="order-1">
              {pending.length > 0 && (
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-danger">
                    Datos pendientes ({pending.length})
                  </h3>
                  {renderIssues(pending)}
                </div>
              )}
              {warnings.length > 0 && (
                <div
                  className={
                    pending.length
                      ? "mt-5 border-t border-border pt-4"
                      : undefined
                  }
                >
                  <h3 className="mb-3 text-sm font-semibold text-amber-800">
                    Avisos ({warnings.length})
                  </h3>
                  {renderIssues(warnings)}
                </div>
              )}
            </PageSection>
          )}
          <PageSection title="Datos del borrador" className="order-4">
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
        <div className="contents lg:block lg:space-y-4">
          <PageSection id="importes-borrador" title="Importes del borrador" className="order-2 scroll-mt-24">
            <dl className="space-y-2 text-sm">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2 rounded-lg bg-surface-muted px-4 py-3">
                <dt className="font-semibold">Total con IVA</dt>
                <dd className="break-all text-2xl font-bold tabular-nums text-text">
                  {formatInvoiceCents(totals.totalCents)}
                </dd>
              </div>
              {(
                [
                  ["Subtotal", totals.subtotalCents],
                  ["Descuento", totals.discountCents],
                  ["Base imponible", totals.baseCents],
                  ["IVA", totals.vatCents],
                ] as const
              ).map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt>{label}</dt>
                  <dd className="tabular-nums">
                    {label === "Descuento" && amount > BigInt(0) ? "−" : ""}
                    {formatInvoiceCents(amount)}
                  </dd>
                </div>
              ))}
            </dl>
            {totals.vatBreakdown.length > 0 && (
              <details className="mt-4 border-t border-border pt-3" open>
                <summary className="cursor-pointer rounded-md text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  Desglose de IVA
                </summary>
                <div className="mt-3">
                  <Table
                    size="sm"
                    className="min-w-0"
                    aria-label="Desglose de IVA"
                  >
                    <TableHeader>
                      <TableRow>
                        <TableHead size="sm">IVA</TableHead>
                        <TableHead size="sm" className="text-right">
                          Base
                        </TableHead>
                        <TableHead size="sm" className="text-right">
                          Cuota
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {totals.vatBreakdown.map((row) => (
                        <TableRow key={row.rate}>
                          <TableCell size="sm">
                            {vatFormat.format(row.rate)} %
                          </TableCell>
                          <TableCell
                            size="sm"
                            className="whitespace-nowrap text-right tabular-nums"
                          >
                            {formatInvoiceCents(row.baseCents)}
                          </TableCell>
                          <TableCell
                            size="sm"
                            className="whitespace-nowrap text-right tabular-nums"
                          >
                            {formatInvoiceCents(row.vatCents)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </details>
            )}
          </PageSection>
          {test && (
            <PageSection
              id="prueba-verifactu"
              className="order-3 scroll-mt-24"
              title="Prueba de VERI*FACTU"
              description="Genera el XML en DEV y comprueba su respuesta en el entorno de pruebas de la AEAT."
              actions={<Badge variant="secondary">Solo DEV</Badge>}
            >
              {test.status === "unavailable" ? (
                <Alert variant="error">
                  Falta aplicar la migración de registros de prueba en DEV.
                </Alert>
              ) : test.record ? (
                <div className="space-y-4">
                  <div className="space-y-1 rounded-lg bg-surface-muted px-4 py-3">
                    <p className="text-sm text-muted">
                      Registro de prueba guardado
                    </p>
                    <p className="break-words font-semibold">
                      {test.record.invoice_number}
                    </p>
                  </div>
                  <a
                    href={`${draftUrl}/revision/xml`}
                    download
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <Download size={16} aria-hidden /> Descargar XML de prueba
                  </a>
                  {submission?.status === "ready" && submission.submission ? (
                    <VerifactuTestSubmissionStatus
                      submission={submission.submission}
                    />
                  ) : agency ? (
                    submission?.status === "unavailable" ? (
                      <Alert variant="error">
                        Falta aplicar la migración de envíos de prueba en DEV.
                      </Alert>
                    ) : (
                      <VerifactuTestSendButton draftId={id} />
                    )
                  ) : (
                    <p className="text-sm text-muted">
                      Envío de prueba pendiente de configurar con certificado.
                    </p>
                  )}
                  {test.record.draft_revision !== revision && (
                    <p className="text-sm text-muted">
                      El XML corresponde a la versión{" "}
                      {test.record.draft_revision} del borrador. Estás revisando
                      la versión {revision}.
                    </p>
                  )}
                  <details className="border-t border-border pt-3 text-sm">
                    <summary className="cursor-pointer rounded-md font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                      Detalles del registro
                    </summary>
                    <dl className="mt-3 space-y-2">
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
                  </details>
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
