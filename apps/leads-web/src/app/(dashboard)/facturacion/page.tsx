import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table/Table";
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

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const access = await getInvoiceDraftAccess();
  if (!access) notFound();

  const { pagina } = await searchParams;
  const requested = Number(pagina);
  const page =
    Number.isSafeInteger(requested) && requested > 0 && requested <= 100000
      ? requested
      : 1;
  const result = await listInvoiceDrafts(access.tenantId, page, pageSize);
  if (result.status === "unavailable") {
    return (
      <div className="mx-auto max-w-6xl">
        <PageHeader title="Facturación" />
        <Alert variant="error">{invoiceDraftUnavailableMessage}</Alert>
      </div>
    );
  }

  const { drafts, count } = result;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (page > pages) redirect(`/facturacion?pagina=${pages}`);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Facturación"
        description="Consulta los borradores de facturas de tu empresa."
        actions={
          access.canEdit && (
            <Link
              href="/facturacion/nueva"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-secondary hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Nueva factura
            </Link>
          )
        }
      />
      {drafts.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            Todavía no hay borradores de facturas.
          </p>
        </Card>
      ) : (
        <>
          <Card className="hidden p-0 md:block">
            <Table aria-label="Borradores de facturas">
              <TableHeader>
                <TableRow>
                  <TableHead>Borrador</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Actualizado</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drafts.map((draft) => (
                  <TableRow key={draft.id}>
                    <TableCell>
                      <Link
                        href={`/facturacion/${draft.id}`}
                        className="break-words font-semibold hover:underline"
                      >
                        {draft.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {draft.client_name || "Cliente pendiente"}
                    </TableCell>
                    <TableCell>
                      <Badge>Borrador</Badge>
                    </TableCell>
                    <TableCell>
                      <time dateTime={draft.updated_at}>
                        {date.format(new Date(draft.updated_at))}
                      </time>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
                      {formatInvoiceCents(draft.total_cents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <ul
            className="space-y-3 md:hidden"
            aria-label="Borradores de facturas"
          >
            {drafts.map((draft) => (
              <li key={draft.id}>
                <Card className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/facturacion/${draft.id}`}
                      className="min-w-0 break-words font-semibold hover:underline"
                    >
                      {draft.title}
                    </Link>
                    <p className="shrink-0 font-medium tabular-nums">
                      {formatInvoiceCents(draft.total_cents)}
                    </p>
                  </div>
                  <p className="break-words text-sm text-muted">
                    {draft.client_name || "Cliente pendiente"}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <Badge>Borrador</Badge>
                    <time
                      dateTime={draft.updated_at}
                      className="text-sm text-muted"
                    >
                      {date.format(new Date(draft.updated_at))}
                    </time>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
      {pages > 1 && (
        <nav
          aria-label="Páginas de borradores"
          className="mt-4 flex items-center justify-between gap-4 text-sm"
        >
          <span>
            Página {page} de {pages}
          </span>
          <div className="flex gap-4">
            {page > 1 && (
              <Link
                className="underline"
                href={`/facturacion?pagina=${page - 1}`}
              >
                Anterior
              </Link>
            )}
            {page < pages && (
              <Link
                className="underline"
                href={`/facturacion?pagina=${page + 1}`}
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
