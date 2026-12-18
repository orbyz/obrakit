import { Card } from "@/components/ui/card";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CatalogMaterial } from "@/lib/materials/material-catalog";

import { MaterialRow } from "./MaterialRow";

export function MaterialTable({ materials }: { materials: CatalogMaterial[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <Table aria-label="Listado de materiales">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nombre</TableHead>
            <TableHead>Categoría</TableHead>
            <TableHead>Unidad</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Precio habitual</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {materials.map((material) => <MaterialRow key={material.id} material={material} />)}
        </TableBody>
      </Table>
    </Card>
  );
}
