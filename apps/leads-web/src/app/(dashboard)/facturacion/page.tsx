import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { InvoiceDashboardFilterForm } from "@/components/invoices/InvoiceDashboardFilterForm";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Alert } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  invoiceDashboardFilters,
  invoiceDashboardHref,
  type InvoiceDashboardFilters,
} from "@/lib/invoice-dashboard-filters";
import { formatInvoiceCents } from "@/lib/invoice-draft";
import {
  getInvoiceDraftAccess,
  invoiceDraftUnavailableMessage,
  listInvoiceDrafts,
} from "@/lib/invoice-draft-records";

const pageSize = 25;
const date = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "medium",
  timeZone: "Europe/Madrid",
});
const originLabels = {
  manual: "Manual",
  obra: "Obra",
  presupuesto: "Presupuesto",
};

function NewInvoiceLink() {
  return (
    <Link
      href="/facturacion/nueva"
      className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <Plus size={16} aria-hidden /> Nueva factura
    </Link>
  );
}

function DraftAction({ id, title, ready, canEdit }: {
  id: string;
  title: string;
  ready: boolean;
  canEdit: boolean;
}) {
  const label = ready ? "Revisar borrador" : canEdit ? "Completar borrador" : "Consultar borrador";
  return (
    <Link href={`/facturacion/${id}${ready ? "/revision" : ""}`}
      aria-label={`${label}: ${title}`}
      className="inline-flex min-h-9 items-center rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      {label}
    </Link>
  );
}

function ReviewBadge({ ready }: { ready: boolean }) {
  return (
    <Badge
      className={
        ready
          ? "border-transparent bg-green-100 font-semibold text-green-800"
          : "border-transparent bg-amber-100 font-semibold text-amber-900"
      }
    >
      {ready ? "Listo para revisar" : "Faltan datos"}
    </Badge>
  );
}

function OriginLabel({
  kind,
  name,
}: {
  kind: keyof typeof originLabels;
  name: string | null;
}) {
  return (
    <>
      {originLabels[kind]}
      {name && ` · ${name}`}
    </>
  );
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await getInvoiceDraftAccess();
  if (!access) notFound();

  const params = await searchParams;
  const filters = invoiceDashboardFilters.parse(params);
  const requested =
    typeof params.pagina === "string" ? Number(params.pagina) : 1;
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 100000
      ? requested
      : 1;
  const result = await listInvoiceDrafts(
    access.tenantId,
    filters,
    page,
    pageSize,
  );

  if (result.status === "unavailable") {
    return (
      <div className="mx-auto max-w-7xl">
        <PageHeader title="Facturación" />
        <Alert variant="error">{invoiceDraftUnavailableMessage}</Alert>
      </div>
    );
  }

  const { drafts, count } = result;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (page > pages) redirect(invoiceDashboardHref(filters, pages));

  const summaries = [
    {
      filter: "todos",
      title: "Todos los borradores",
      count: result.all,
      detail: "guardados",
    },
    {
      filter: "por-completar",
      title: "Por completar",
      count: result.pending,
      detail: "con datos pendientes",
    },
    {
      filter: "listos",
      title: "Listos para revisar",
      count: result.ready,
      detail: "con los datos básicos",
    },
  ] satisfies Array<{
    filter: InvoiceDashboardFilters["revision"];
    title: string;
    count: number;
    detail: string;
  }>;
  const hasFilters =
    Boolean(filters.q) ||
    filters.origen !== "todos" ||
    filters.revision !== "todos";
  const countLabel = `${count} ${count === 1 ? "borrador" : "borradores"}`;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Facturación"
        description="Prepara y revisa tus borradores."
        actions={access.canEdit && <NewInvoiceLink />}
      />

      <nav
        aria-label="Estado de revisión de los borradores"
        className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3"
      >
        {summaries.map(({ filter, title, count: amount, detail }) => {
          const selected = filters.revision === filter;
          return (
            <Link
              key={filter}
              href={invoiceDashboardHref({ ...filters, revision: filter })}
              aria-current={selected ? "true" : undefined}
              className={`min-w-0 rounded-lg border px-4 py-3 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                selected
                  ? "border-amber-300 bg-amber-50"
                  : "border-border bg-surface hover:border-amber-300 hover:bg-surface-muted"
              }`}
            >
              <span className="block text-sm font-semibold">{title}</span>
              <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-xl font-bold tabular-nums">{amount}</span>
                <span className="text-xs text-muted">{detail}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-4">
        <InvoiceDashboardFilterForm
          key={invoiceDashboardHref(filters)}
          filters={filters}
        />
      </div>

      {drafts.length === 0 ? (
        <EmptyState
          icon={<FileText size={22} aria-hidden />}
          title={
            hasFilters
              ? "No hay borradores con estos filtros"
              : "Todavía no hay borradores de facturas"
          }
          description={
            hasFilters
              ? "Prueba con otro término o modifica los filtros."
              : "Crea tu primer borrador desde una obra, un presupuesto aceptado o manualmente."
          }
          action={
            hasFilters ? (
              <Link
                href="/facturacion"
                className="text-sm font-medium underline underline-offset-4"
              >
                Limpiar filtros
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <Card className="hidden overflow-hidden p-0 xl:block">
            <Table
              aria-label="Borradores de facturas"
              size="sm"
              className="min-w-0 table-fixed"
            >
              <TableHeader>
                <TableRow>
                  <TableHead size="sm" className="w-[25%]">
                    Borrador / cliente
                  </TableHead>
                  <TableHead size="sm" className="w-[17%]">
                    Origen
                  </TableHead>
                  <TableHead size="sm" className="w-[16%]">
                    Revisión
                  </TableHead>
                  <TableHead size="sm" className="w-[12%]">
                    Actualizado
                  </TableHead>
                  <TableHead size="sm" className="text-right">
                    Total previsto
                  </TableHead>
                  <TableHead size="sm" className="w-[18%]">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drafts.map((draft) => (
                  <TableRow key={draft.id}>
                    <TableCell size="sm">
                      <Link
                        href={`/facturacion/${draft.id}`}
                        className="block break-words rounded text-sm font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {draft.title}
                      </Link>
                      <p className="mt-1 break-words text-muted">
                        {draft.client_name || "Cliente pendiente"}
                      </p>
                    </TableCell>
                    <TableCell size="sm" className="break-words text-muted">
                      <OriginLabel
                        kind={draft.origin_kind}
                        name={draft.source_name}
                      />
                    </TableCell>
                    <TableCell size="sm">
                      <ReviewBadge ready={draft.ready} />
                    </TableCell>
                    <TableCell size="sm" className="text-muted">
                      <time dateTime={draft.updated_at}>
                        {date.format(new Date(draft.updated_at))}
                      </time>
                    </TableCell>
                    <TableCell
                      size="sm"
                      className="break-words text-right text-sm font-semibold tabular-nums"
                    >
                      {formatInvoiceCents(draft.total_cents, {
                        groupThousands: true,
                      })}
                    </TableCell>
                    <TableCell size="sm">
                      <DraftAction id={draft.id} title={draft.title} ready={draft.ready} canEdit={access.canEdit} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {pages === 1 && (
              <p className="border-t border-border px-3 py-3 text-xs text-muted">
                {countLabel}
              </p>
            )}
          </Card>

          <ul
            className="space-y-3 xl:hidden"
            aria-label="Borradores de facturas"
          >
            {drafts.map((draft) => (
              <li key={draft.id}>
                <Card className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words text-sm font-semibold">
                        <Link href={`/facturacion/${draft.id}`} aria-label={`Abrir borrador: ${draft.title}`}
                          className="rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                          {draft.title}
                        </Link>
                      </h2>
                      <p className="mt-1 break-words text-sm text-muted">{draft.client_name || "Cliente pendiente"}</p>
                    </div>
                    <p className="font-semibold tabular-nums" aria-label="Total previsto">
                      {formatInvoiceCents(draft.total_cents, { groupThousands: true })}
                    </p>
                  </div>
                  <p className="break-words text-xs text-muted">
                    <OriginLabel kind={draft.origin_kind} name={draft.source_name} />
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ReviewBadge ready={draft.ready} />
                    <time dateTime={draft.updated_at} className="text-xs text-muted">
                      {date.format(new Date(draft.updated_at))}
                    </time>
                  </div>
                  <div className="border-t border-border pt-3">
                    <DraftAction id={draft.id} title={draft.title} ready={draft.ready} canEdit={access.canEdit} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          {pages === 1 && (
            <p className="mt-3 text-xs text-muted xl:hidden">{countLabel}</p>
          )}
        </>
      )}

      {pages > 1 && (
        <nav
          aria-label="Páginas de borradores"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span className="text-muted">
            {countLabel} · Página {page} de {pages}
          </span>
          <div className="flex gap-4">
            {page > 1 && (
              <Link
                className="underline underline-offset-4"
                href={invoiceDashboardHref(filters, page - 1)}
              >
                Anterior
              </Link>
            )}
            {page < pages && (
              <Link
                className="underline underline-offset-4"
                href={invoiceDashboardHref(filters, page + 1)}
              >
                Siguiente
              </Link>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
