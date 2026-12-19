import type { RentabilidadPorTipo } from "@/app/actions/rentabilidad";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";

const labels: Record<string, string> = {
  bano: "Baño", cocina: "Cocina", pintura: "Pintura", integral: "Integral", otro: "Otro",
};

export default function TipoObraTable({ data }: { data: RentabilidadPorTipo[] }) {
  if (data.length === 0) return <EmptyState title="No hay obras finalizadas en este período" />;

  return (
    <Table aria-label="Rentabilidad por tipo de obra">
      <TableHeader>
        <TableRow>
          <TableHead>Tipo de obra</TableHead>
          <TableHead className="text-right">Con presupuesto</TableHead>
          <TableHead className="text-right">Presupuesto</TableHead>
          <TableHead className="text-right">Coste registrado</TableHead>
          <TableHead className="text-right">Margen</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row) => (
          <TableRow key={row.tipo ?? "sin-clasificar"}>
            <TableCell className="font-medium">
              {row.tipo ? labels[row.tipo] ?? row.tipo : "Sin clasificar"}
              {row.costeProvisional && <p className="text-xs text-muted">Margen provisional</p>}
            </TableCell>
            <TableCell className="whitespace-nowrap text-right">{row.conPresupuesto} de {row.obras}</TableCell>
            {[row.presupuesto, row.coste, row.margen].map((value, index) => (
              <TableCell key={index} className="whitespace-nowrap text-right tabular-nums">
                {row.conPresupuesto ? formatCurrency(value) : "—"}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
