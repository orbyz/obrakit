import { CalendarClock, CircleCheck, HardHat, LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { ProjectDirectoryCard } from "@/components/projects/ProjectDirectoryCard";
import { ProjectEditorSheet } from "@/components/projects/ProjectEditorSheet";
import { ProjectsTable } from "@/components/projects/ProjectsTable";
import { Alert } from "@/components/ui/alert/Alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { Input, Label } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { Skeleton } from "@/components/ui/skeleton/Skeleton";
import StatCard from "@/components/ui/stat-card/StatCard";
import { PROJECT_STATUS } from "@/lib/constants/project-status";
import { getProjectDirectory } from "@/lib/project-directory";
import { cn } from "@/lib/utils";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const filters = [
  { label: "Todas", value: "all" },
  { label: "Planificadas", value: "planned" },
  { label: "En ejecución", value: "in_progress" },
  { label: "Finalizadas", value: "completed" },
];

const views = [
  { label: "Tarjetas", value: "tarjetas", icon: LayoutGrid },
  { label: "Listado", value: "listado", icon: List },
];

export default function ProjectsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-7xl">
      <div id="project-page-heading" tabIndex={-1}>
        <PageHeader title="Obras" actions={<ProjectEditorSheet />} />
      </div>
      <Suspense fallback={<DirectorySkeleton />}>
        <ProjectDirectory searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function DirectorySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <p role="status" className="sr-only">Cargando obras</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {filters.map(({ value }) => <Skeleton className="h-24" key={value} />)}
      </div>
      <Skeleton className="h-24" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="hidden h-64 lg:block" />
      </div>
    </div>
  );
}

async function ProjectDirectory({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const search = typeof params.search === "string" ? params.search.trim() : "";
  const status = typeof params.status === "string" && Object.hasOwn(PROJECT_STATUS, params.status) ? params.status : "all";
  const view = params.vista === "listado" ? "listado" : "tarjetas";

  function href(nextStatus: string, nextView: string, nextSearch = search) {
    const params = new URLSearchParams();
    if (nextStatus !== "all") params.set("status", nextStatus);
    if (nextSearch) params.set("search", nextSearch);
    if (nextView === "listado") params.set("vista", nextView);
    return params.size ? `/obras?${params}` : "/obras";
  }

  const directory = await getProjectDirectory(status, search).catch(() => null);
  const { counts, entries } = directory ?? {};

  return (
    <div className="space-y-5">
      {counts && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Total" value={counts.total} variant="neutral" icon={<LayoutGrid size={18} aria-hidden="true" />} />
          <StatCard label="En ejecución" value={counts.in_progress} icon={<HardHat size={18} aria-hidden="true" />} />
          <StatCard label="Planificadas" value={counts.planned} variant="warning" icon={<CalendarClock size={18} aria-hidden="true" />} />
          <StatCard label="Finalizadas" value={counts.completed} variant="success" icon={<CircleCheck size={18} aria-hidden="true" />} />
        </div>
      )}
      <Card className="space-y-4 rounded-xl p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <form action="/obras" method="get" className="flex w-full min-w-0 max-w-lg basis-80 items-end gap-2">
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            {view === "listado" && <input type="hidden" name="vista" value={view} />}
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="project-search">Buscar obra</Label>
              <Input key={search} id="project-search" type="search" name="search" defaultValue={search}
                placeholder="Buscar obra…" />
            </div>
            <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" /> Buscar</Button>
          </form>
          <nav aria-label="Vista de obras" className="flex gap-1 rounded-lg border border-border bg-background p-1">
            {views.map(({ label, value, icon: Icon }) => (
              <Link key={value} href={href(status, value)} aria-current={view === value ? "page" : undefined}
                className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                  view === value ? "bg-surface font-semibold text-text shadow-sm" : "text-muted hover:text-text")}>
                <Icon size={16} aria-hidden="true" /> {label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <nav aria-label="Filtrar por estado de obra" className="flex flex-wrap gap-1">
            {filters.map(({ label, value }) => (
              <Link key={value} href={href(value, view)} aria-current={status === value ? "page" : undefined}
                className={cn("inline-flex min-h-9 items-center rounded-md px-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
                  status === value ? "bg-primary/10 font-semibold text-text" : "text-muted hover:bg-surface-muted hover:text-text")}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-wrap gap-3 text-sm text-muted">
            {entries && <p role="status">{entries.length} {entries.length === 1 ? "obra" : "obras"}</p>}
            {(search || status !== "all") && (
              <Link href={href("all", view, "")} className="font-medium text-text underline underline-offset-4">Limpiar filtros</Link>
            )}
          </div>
        </div>
      </Card>
      {!counts || !entries ? (
        <Alert variant="error">No se pudo cargar el directorio de obras. Vuelve a cargar la página.</Alert>
      ) : counts.total === 0 ? (
        <EmptyState title="Aún no tienes obras" description="Crea tu primera obra para empezar a gestionarla." />
      ) : entries.length === 0 ? (
        <EmptyState title="No hay obras que coincidan" description="Prueba otra búsqueda o limpia los filtros." />
      ) : view === "listado" ? (
        <ProjectsTable projects={entries} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {entries.map((project) => <ProjectDirectoryCard key={project.id} project={project} />)}
        </div>
      )}
    </div>
  );
}
