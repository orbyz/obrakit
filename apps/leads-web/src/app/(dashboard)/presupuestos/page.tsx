import { ArrowRight, Check, ClipboardList, Download, FilePenLine, Search, Send } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { QuoteStatusBadge } from "@/components/quotes/QuoteStatusBadge";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Input, Label, Select } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import StatCard from "@/components/ui/stat-card/StatCard";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatQuoteAmount } from "@/lib/quote-draft";
import { listBusinessQuotes } from "@/lib/quote-records";
import { quoteStatus, type QuoteStatus } from "@/lib/quote-status";

const pageSize = 25;
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeZone: "Europe/Madrid" });
const indicators = [
  { status: "draft", label: "Borradores", icon: FilePenLine, variant: "neutral" },
  { status: "ready", label: "Listos para enviar", icon: ClipboardList, variant: "primary" },
  { status: "sent", label: "Enviados", icon: Send, variant: "warning" },
  { status: "accepted", label: "Aceptados", icon: Check, variant: "success" },
] as const;

const actionLink = "inline-flex min-h-9 items-center gap-1.5 rounded px-2 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function QuotesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Presupuestos" actions={
        <Link href="/leads" className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          Ir al CRM <ArrowRight size={16} aria-hidden="true" />
        </Link>
      } />
      <Suspense fallback={<QuotesSkeleton />}>
        <QuoteDirectory searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function QuotesSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <p role="status" className="sr-only">Cargando presupuestos</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicators.map(({ status }) => <Skeleton className="h-24" key={status} />)}
      </div>
      <Skeleton className="h-24" />
      <Skeleton className="h-56" />
    </div>
  );
}

async function QuoteDirectory({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const status = typeof params.estado === "string" && Object.hasOwn(quoteStatus, params.estado) ? params.estado as QuoteStatus : "";
  const requested = typeof params.pagina === "string" ? Number(params.pagina) : 1;
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  const { error, quotes, count, statusCounts } = await listBusinessQuotes(page, pageSize, { search, status });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const hasFilters = Boolean(search || status);

  function pageHref(targetPage: number) {
    const query = new URLSearchParams();
    if (search) query.set("q", search);
    if (status) query.set("estado", status);
    if (targetPage !== 1) query.set("pagina", String(targetPage));
    return query.size ? `/presupuestos?${query}` : "/presupuestos";
  }

  if (!error && page > pages) redirect(pageHref(pages));

  return (
    <div className="space-y-5">
      {statusCounts && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {indicators.map(({ status, label, icon: Icon, variant }) => (
            <StatCard key={status} label={label} value={statusCounts[status] ?? "—"}
              variant={variant} icon={<Icon size={18} aria-hidden="true" />} />
          ))}
        </div>
      )}
      {statusCounts && Object.values(statusCounts).some((value) => value === null) && (
        <Alert variant="error">No se pudieron cargar todos los indicadores.</Alert>
      )}
      <Card className="space-y-4 rounded-xl p-4">
        <form action="/presupuestos" method="get" key={JSON.stringify([search, status])}
          className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="quote-search">Buscar presupuesto</Label>
            <Input id="quote-search" name="q" type="search" defaultValue={search} maxLength={200} placeholder="Título o cliente" />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="quote-status">Estado</Label>
            <Select id="quote-status" name="estado" defaultValue={status}>
              <option value="">Todos los estados</option>
              {Object.entries(quoteStatus).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" /> Aplicar filtros</Button>
        </form>
        {(!error || hasFilters) && (
          <div className="flex flex-wrap gap-3 border-t border-border pt-3 text-sm text-muted">
            {!error && <p role="status">{count} {count === 1 ? "presupuesto" : "presupuestos"}</p>}
            {hasFilters && <Link href="/presupuestos" className="font-medium text-text underline underline-offset-4">Limpiar filtros</Link>}
          </div>
        )}
      </Card>

      {error ? (
        <Alert variant="error">No se pudieron cargar los presupuestos. Vuelve a cargar la página.</Alert>
      ) : quotes.length === 0 ? (
        hasFilters ? (
          <EmptyState title="No hay presupuestos que coincidan" description="Prueba otra búsqueda o limpia los filtros." />
        ) : (
          <EmptyState title="Aún no tienes presupuestos" description="Puedes crear uno desde una oportunidad en el CRM." />
        )
      ) : (
        <Card className="overflow-hidden p-0">
          <Table aria-label="Listado de presupuestos">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Presupuesto</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quotes.map((quote) => (
                <TableRow key={quote.id}>
                  <TableCell className="min-w-36 break-words font-semibold">
                    <Link href={`/presupuestos/${quote.id}`} className="rounded hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                      {quote.title}
                    </Link>
                  </TableCell>
                  <TableCell>{quote.client_name}</TableCell>
                  <TableCell><QuoteStatusBadge status={quote.status} /></TableCell>
                  <TableCell className="whitespace-nowrap text-muted">
                    <time dateTime={quote.updated_at}>{date.format(new Date(quote.updated_at))}</time>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">{formatQuoteAmount(Number(quote.total))}</TableCell>
                  <TableCell className="min-w-40">
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Acciones de ${quote.title}`}>
                      <Link href={`/presupuestos/${quote.id}`} className={actionLink}>Ver presupuesto</Link>
                      {quote.status === "draft" && quote.lead_id && quote.lead && quote.lead.estado !== "cerrado" && (
                        <Link href={`/leads/${quote.lead_id}/presupuestos/${quote.id}`} className={actionLink}>Editar borrador</Link>
                      )}
                      <a href={`/presupuestos/${quote.id}/pdf`} download className={actionLink}>
                        <Download size={16} aria-hidden="true" /> Descargar PDF
                      </a>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {!error && pages > 1 && (
        <nav aria-label="Páginas de presupuestos" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>Página {page} de {pages}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className={actionLink} href={pageHref(page - 1)}>Anterior</Link>}
            {page < pages && <Link className={actionLink} href={pageHref(page + 1)}>Siguiente</Link>}
          </div>
        </nav>
      )}
    </div>
  );
}
