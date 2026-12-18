import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/formatters/currency";
import type { CatalogMaterial } from "@/lib/materials/material-catalog";

import { MaterialCatalogActions } from "./MaterialCatalogActions";
import { MATERIAL_CATEGORY_LABELS } from "./material-categories";
import { MATERIAL_UNIT_LABELS } from "./material-units";

export function MaterialCatalogCard({ material }: { material: CatalogMaterial }) {
  return (
    <Card className="flex h-full min-w-0 flex-col gap-4 rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold leading-tight text-text">{material.nombre}</h2>
          <p className="mt-1 text-sm text-muted">
            {MATERIAL_CATEGORY_LABELS[material.categoria]} · {MATERIAL_UNIT_LABELS[material.unidad_base]}
          </p>
        </div>
        {!material.activo && <Badge variant="neutral">Inactivo</Badge>}
      </div>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-border pt-3">
        <dl>
          <dt className="text-sm text-muted">Precio habitual</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-text">{formatCurrency(material.precio_habitual)}</dd>
        </dl>
        <MaterialCatalogActions material={{ id: material.id, nombre: material.nombre, activo: material.activo }} />
      </div>
    </Card>
  );
}
