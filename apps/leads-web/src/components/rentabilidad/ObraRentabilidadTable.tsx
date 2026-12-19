import Link from "next/link";

import type { RentabilidadPorObra } from "@/app/actions/rentabilidad";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";

export const marginFormatter = new Intl.NumberFormat("es-ES", {
  style: "percent", maximumFractionDigits: 1,
});

const numberCell = "whitespace-nowrap text-right tabular-nums";

function WorkName({ work }: { work: RentabilidadPorObra }) {
  return (
    <div className="min-w-0">
      <Link href={`/obras/${work.id}`} className="break-words font-semibold hover:underline">
        {work.nombre}
      </Link>
      {work.costeProvisional && (
        <div className="mt-1"><Badge variant="warning">Coste laboral incompleto</Badge></div>
      )}
      {work.presupuesto === null && <p className="mt-1 text-xs text-muted">Presupuesto sin indicar</p>}
    </div>
  );
}

function MarginValue({ work }: { work: RentabilidadPorObra }) {
  if (work.margen === null) return <span aria-label="Margen no disponible">—</span>;
  return <span className={work.margen < 0 ? "font-semibold text-danger" : "font-semibold"}>{formatCurrency(work.margen)}</span>;
}

export default function ObraRentabilidadTable({ data }: { data: RentabilidadPorObra[] }) {
  if (data.length === 0) return <EmptyState title="No hay obras finalizadas en este período" />;

  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border border-border lg:block">
        <Table aria-label="Rentabilidad por obra">
          <TableHeader>
            <TableRow>
              <TableHead>Obra</TableHead>
              <TableHead className="text-right">Presupuesto</TableHead>
              <TableHead className="text-right">Coste registrado</TableHead>
              <TableHead className="text-right">Margen</TableHead>
              <TableHead className="text-right">Margen %</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((work) => (
              <TableRow key={work.id}>
                <TableCell className="max-w-72"><WorkName work={work} /></TableCell>
                <TableCell className={numberCell}>{work.presupuesto === null ? "—" : formatCurrency(work.presupuesto)}</TableCell>
                <TableCell className={numberCell}>{formatCurrency(work.coste)}</TableCell>
                <TableCell className={numberCell}><MarginValue work={work} /></TableCell>
                <TableCell className={numberCell}>{work.porcentaje === null ? "—" : marginFormatter.format(work.porcentaje / 100)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y divide-border lg:hidden">
        {data.map((work) => (
          <li key={work.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-start justify-between gap-3">
              <WorkName work={work} />
              {work.margen !== null && (
                <div className="shrink-0 text-right text-sm tabular-nums">
                  <p><MarginValue work={work} /></p>
                  <p className="text-xs text-muted">Margen{work.porcentaje === null ? "" : ` · ${marginFormatter.format(work.porcentaje / 100)}`}</p>
                </div>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted">Presupuesto</dt><dd>{work.presupuesto === null ? "—" : formatCurrency(work.presupuesto)}</dd></div>
              <div><dt className="text-xs text-muted">Coste registrado</dt><dd>{formatCurrency(work.coste)}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
