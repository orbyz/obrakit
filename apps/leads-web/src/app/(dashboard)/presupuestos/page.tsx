import Link from "next/link";
import { redirect } from "next/navigation";

import { QuoteStatusBadge } from "@/components/quotes/QuoteStatusBadge";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/forms/Alert";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table/Table";
import { formatQuoteAmount } from "@/lib/quote-draft";
import { listBusinessQuotes } from "@/lib/quote-records";

const pageSize = 25;
const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeZone: "Europe/Madrid" });

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const { pagina } = await searchParams;
  const requested = Number(pagina);
  const page = Number.isSafeInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  const { error, quotes, count } = await listBusinessQuotes(page, pageSize);
  const pages = Math.max(1, Math.ceil(count / pageSize));

  if (!error && page > pages) redirect(`/presupuestos?pagina=${pages}`);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Presupuestos" description="Consulta los presupuestos de tus oportunidades." />
      {error && <Alert variant="error">No se pudieron cargar los presupuestos.</Alert>}
      {!error && quotes.length === 0 && (
        <Card className="space-y-3">
          <p className="text-sm text-text">Todavía no hay presupuestos. Puedes crear uno desde una oportunidad.</p>
          <Link href="/leads" className="text-sm font-semibold text-text underline underline-offset-4">Ir al CRM</Link>
        </Card>
      )}
      {quotes.length > 0 && (
        <Card className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Presupuesto</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Actualizado</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {quotes.map((quote) => (
                <TableRow key={quote.id}>
                  <TableCell>
                    <Link href={`/presupuestos/${quote.id}`} className="break-words font-semibold hover:underline">
                      {quote.title}
                    </Link>
                  </TableCell>
                  <TableCell>{quote.client_name}</TableCell>
                  <TableCell><QuoteStatusBadge status={quote.status} /></TableCell>
                  <TableCell>{date.format(new Date(quote.updated_at))}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatQuoteAmount(Number(quote.total))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {!error && pages > 1 && (
        <nav aria-label="Páginas de presupuestos" className="mt-4 flex items-center justify-between gap-4 text-sm">
          <span>Página {page} de {pages}</span>
          <div className="flex gap-4">
            {page > 1 && <Link className="underline" href={`/presupuestos?pagina=${page - 1}`}>Anterior</Link>}
            {page < pages && <Link className="underline" href={`/presupuestos?pagina=${page + 1}`}>Siguiente</Link>}
          </div>
        </nav>
      )}
    </div>
  );
}
