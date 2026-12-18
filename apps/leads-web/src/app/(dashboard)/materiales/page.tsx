import { Boxes, Coins, LayoutGrid, List, PackageCheck, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { MaterialCatalogCard } from "@/components/materials/MaterialCatalogCard";
import { MaterialEditorSheet } from "@/components/materials/MaterialEditorSheet";
import { MaterialTable } from "@/components/materials/MaterialTable";
import { MATERIAL_CATEGORY_LABELS, MATERIAL_CATEGORY_OPTIONS } from "@/components/materials/material-categories";
import { MATERIAL_UNIT_LABELS } from "@/components/materials/material-units";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Input, Label, Select } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import StatCard from "@/components/ui/stat-card/StatCard";
import { formatCurrency } from "@/lib/formatters/currency";
import { getCurrentMonthMaterialMetrics, getMaterialCatalog } from "@/lib/materials/material-catalog";
import { getCurrentTenantId } from "@/lib/tenant/context";
import { cn } from "@/lib/utils";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const views = [
  { label: "Tarjetas", value: "tarjetas", icon: LayoutGrid },
  { label: "Listado", value: "listado", icon: List },
];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-ES");
}

export default function MaterialsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl">
      <div id="material-catalog-heading" tabIndex={-1}>
        <PageHeader title="Materiales" actions={<MaterialEditorSheet />} />
      </div>
      <Suspense fallback={<CatalogSkeleton />}>
        <MaterialCatalog searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <p role="status" className="sr-only">Cargando catálogo de materiales</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="hidden h-24 sm:block" />
        <Skeleton className="hidden h-24 sm:block" />
      </div>
      <Skeleton className="h-24" />
      <Skeleton className="h-40" />
    </div>
  );
}

async function MaterialCatalog({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim() : "";
  const category = typeof params.categoria === "string" && Object.hasOwn(MATERIAL_CATEGORY_LABELS, params.categoria) ? params.categoria : "";
  const unit = typeof params.unidad === "string" && Object.hasOwn(MATERIAL_UNIT_LABELS, params.unidad) ? params.unidad : "";
  const status = params.estado === "activo" || params.estado === "inactivo" ? params.estado : "";
  const view = params.vista === "listado" ? "listado" : "tarjetas";
  const tenantId = await getCurrentTenantId();

  if (!tenantId) return <Alert variant="error">No se pudo cargar el catálogo de materiales.</Alert>;

  const [materials, metrics] = await Promise.all([
    getMaterialCatalog(tenantId).catch(() => null),
    getCurrentMonthMaterialMetrics(tenantId).catch(() => null),
  ]);

  const terms = normalize(search).split(/\s+/).filter(Boolean);
  const filtered = materials?.filter((material) => {
    if (category && material.categoria !== category) return false;
    if (unit && material.unidad_base !== unit) return false;
    if (status && material.activo !== (status === "activo")) return false;

    const fields = [material.nombre, material.marca, material.referencia];
    return terms.every((term) => fields.some((field) => field && normalize(field).includes(term)));
  });
  const activeFilters = Boolean(search || category || unit || status);

  function viewHref(nextView: string) {
    const query = new URLSearchParams();
    if (search) query.set("q", search);
    if (category) query.set("categoria", category);
    if (unit) query.set("unidad", unit);
    if (status) query.set("estado", status);
    if (nextView === "listado") query.set("vista", nextView);
    return query.size ? `/materiales?${query}` : "/materiales";
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Materiales" value={materials?.length ?? "—"} variant="neutral" icon={<Boxes size={18} aria-hidden="true" />} />
        <StatCard label="Utilizados este mes" value={metrics?.uniqueMaterials ?? "—"} icon={<PackageCheck size={18} aria-hidden="true" />} />
        <StatCard label="Coste este mes" value={metrics ? formatCurrency(metrics.totalCost) : "—"} variant="success" icon={<Coins size={18} aria-hidden="true" />} />
      </div>
      {!metrics && <Alert variant="error">No se pudieron cargar los consumos del mes.</Alert>}
      <Card className="space-y-4 rounded-xl p-4">
        <form action="/materiales" method="get" key={JSON.stringify([search, category, unit, status, view])}
          className="grid items-end gap-3 sm:grid-cols-2 2xl:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_auto]">
          {view === "listado" && <input type="hidden" name="vista" value="listado" />}
          <div className="min-w-0 space-y-1">
            <Label htmlFor="material-search">Buscar material</Label>
            <Input id="material-search" type="search" name="q" defaultValue={search} placeholder="Nombre, marca o referencia" />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="material-category">Categoría</Label>
            <Select id="material-category" name="categoria" defaultValue={category}>
              <option value="">Todas las categorías</option>
              {MATERIAL_CATEGORY_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="material-unit">Unidad</Label>
            <Select id="material-unit" name="unidad" defaultValue={unit}>
              <option value="">Todas las unidades</option>
              {Object.entries(MATERIAL_UNIT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="material-status">Estado</Label>
            <Select id="material-status" name="estado" defaultValue={status}>
              <option value="">Todos los estados</option>
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo</option>
            </Select>
          </div>
          <Button type="submit" variant="outline" className="w-full sm:w-fit"><Search size={16} aria-hidden="true" /> Aplicar filtros</Button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
            {filtered && <p role="status">{filtered.length} {filtered.length === 1 ? "material" : "materiales"}</p>}
            {activeFilters && (
              <Link href={view === "listado" ? "/materiales?vista=listado" : "/materiales"}
                className="font-medium text-text underline underline-offset-4">Limpiar filtros</Link>
            )}
          </div>
          <nav aria-label="Vista de materiales" className="flex gap-1 rounded-lg border border-border bg-background p-1">
            {views.map(({ label, value, icon: Icon }) => (
              <Link key={value} href={viewHref(value)} aria-current={view === value ? "page" : undefined}
                className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                  view === value ? "bg-surface font-semibold text-text shadow-sm" : "text-muted hover:text-text")}>
                <Icon size={16} aria-hidden="true" /> {label}
              </Link>
            ))}
          </nav>
        </div>
      </Card>
      {!materials || !filtered ? (
        <Alert variant="error">No se pudo cargar el catálogo de materiales. Vuelve a cargar la página.</Alert>
      ) : materials.length === 0 ? (
        <EmptyState title="Aún no tienes materiales" description="Añade un material al catálogo para empezar a registrar consumos en tus obras." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No hay materiales que coincidan" description="Prueba otra búsqueda o limpia los filtros." />
      ) : view === "listado" ? (
        <MaterialTable materials={filtered} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((material) => <MaterialCatalogCard key={material.id} material={material} />)}
        </div>
      )}
    </div>
  );
}
