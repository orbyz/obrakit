import { Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import CRMBoard from "@/components/leads/CRMBoard";
import { LeadEditorSheet } from "@/components/leads/LeadEditorSheet";
import { leadOrigins, leadStatuses, leadTypes } from "@/components/leads/lead-ui";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Input, Label, Select } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import { getCrmBoard } from "@/lib/crm-board";
import { cn } from "@/lib/utils";
import type { EstadoLead, OrigenLead, TipoObra } from "@/types";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const states = Object.keys(leadStatuses) as EstadoLead[];

export default function LeadsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="CRM" actions={<LeadEditorSheet />} />
      <Suspense fallback={<BoardSkeleton />}>
        <Opportunities searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <p role="status" className="sr-only">Cargando oportunidades</p>
      <Skeleton className="h-24" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="hidden h-64 lg:block" />
        <Skeleton className="hidden h-64 lg:block" />
      </div>
    </div>
  );
}

async function Opportunities({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const type = typeof params.tipo === "string" && Object.hasOwn(leadTypes, params.tipo) ? params.tipo as TipoObra : "";
  const origin = typeof params.origen === "string" && Object.hasOwn(leadOrigins, params.origen) ? params.origen as OrigenLead : "";
  const selected = typeof params.estado === "string" && Object.hasOwn(leadStatuses, params.estado) ? params.estado as EstadoLead : "";
  const result = await getCrmBoard({ search, type, origin }).catch(() => null);
  const opportunities = result?.opportunities;
  const mobileState = selected || states.find((state) => opportunities?.some((lead) => lead.estado === state)) || "nuevo";
  const hasFilters = Boolean(search || type || origin);

  function stateHref(state: EstadoLead) {
    const query = new URLSearchParams({ estado: state });
    if (search) query.set("q", search);
    if (type) query.set("tipo", type);
    if (origin) query.set("origen", origin);
    return `/leads?${query}`;
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-4 rounded-xl p-4">
        <form action="/leads" method="get" key={JSON.stringify([search, type, origin])}
          className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="lead-search">Buscar oportunidad</Label>
            <Input id="lead-search" name="q" type="search" defaultValue={search} maxLength={200} placeholder="Cliente o zona" />
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="lead-type">Tipo de obra</Label>
            <Select id="lead-type" name="tipo" defaultValue={type}>
              <option value="">Todos los tipos</option>
              {Object.entries(leadTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <div className="min-w-0 space-y-1">
            <Label htmlFor="lead-origin">Origen</Label>
            <Select id="lead-origin" name="origen" defaultValue={origin}>
              <option value="">Todos los orígenes</option>
              {Object.entries(leadOrigins).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </div>
          <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" /> Aplicar filtros</Button>
        </form>
        {(opportunities || hasFilters) && (
          <div className="flex flex-wrap gap-3 border-t border-border pt-3 text-sm text-muted">
            {opportunities && <p role="status">{opportunities.length} {opportunities.length === 1 ? "oportunidad" : "oportunidades"}</p>}
            {hasFilters && <Link href="/leads" className="font-medium text-text underline underline-offset-4">Limpiar filtros</Link>}
          </div>
        )}
      </Card>

      {!result || !opportunities ? (
        <Alert variant="error">No se pudo cargar el CRM. Vuelve a cargar la página.</Alert>
      ) : result.total === 0 ? (
        <EmptyState title="Aún no tienes oportunidades" description="Crea una oportunidad para iniciar su seguimiento comercial." />
      ) : opportunities.length === 0 ? (
        <EmptyState title="No hay oportunidades que coincidan" description="Prueba otra búsqueda o limpia los filtros." />
      ) : (
        <div className="space-y-3">
          <nav aria-label="Estados de las oportunidades" className="flex flex-wrap gap-1 lg:hidden">
            {states.map((state) => (
              <Link key={state} href={stateHref(state)} aria-current={mobileState === state ? "page" : undefined}
                className={cn("inline-flex min-h-9 items-center rounded-lg border px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                  mobileState === state ? "border-primary/40 bg-primary/10 text-text" : "border-border bg-surface text-muted hover:text-text")}>
                {leadStatuses[state].column}
              </Link>
            ))}
          </nav>
          <CRMBoard opportunities={opportunities} mobileState={mobileState} />
        </div>
      )}
    </div>
  );
}
