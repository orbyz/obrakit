import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatCurrency } from "@/lib/formatters/currency";
import type { CatalogMaterial } from "@/lib/materials/material-catalog";

import { MaterialCatalogActions } from "./MaterialCatalogActions";
import { MATERIAL_CATEGORY_LABELS } from "./material-categories";
import { MATERIAL_UNIT_LABELS } from "./material-units";

export function MaterialRow({ material }: { material: CatalogMaterial }) {
  return (
    <TableRow>
      <TableCell className="min-w-36 font-medium">{material.nombre}</TableCell>
      <TableCell>{MATERIAL_CATEGORY_LABELS[material.categoria]}</TableCell>
      <TableCell>{MATERIAL_UNIT_LABELS[material.unidad_base]}</TableCell>
      <TableCell><Badge variant={material.activo ? "success" : "neutral"}>{material.activo ? "Activo" : "Inactivo"}</Badge></TableCell>
      <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
        {formatCurrency(material.precio_habitual)}
      </TableCell>
      <TableCell>
        <MaterialCatalogActions material={{ id: material.id, nombre: material.nombre, activo: material.activo }} />
      </TableCell>
    </TableRow>
  );
}
