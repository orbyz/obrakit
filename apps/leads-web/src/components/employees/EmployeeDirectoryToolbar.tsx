import { LayoutGrid, List, Search } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/forms";

import { availabilityStatus, employmentStatus } from "./EmployeeDirectoryFields";

interface EmployeeDirectoryToolbarProps {
  query: string;
  status: string;
  availability: string;
  view: "tarjetas" | "listado";
  count: number;
}

export function EmployeeDirectoryToolbar({ query, status, availability, view, count }: EmployeeDirectoryToolbarProps) {
  function viewHref(nextView: EmployeeDirectoryToolbarProps["view"]) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (status) params.set("estado", status);
    if (availability) params.set("disponibilidad", availability);
    if (nextView === "listado") params.set("vista", nextView);
    return params.size ? `/empleados?${params}` : "/empleados";
  }

  return (
    <Card className="space-y-4 rounded-xl p-4">
      <form method="get" action="/empleados" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_1fr_1fr_auto]">
        {view === "listado" && <input type="hidden" name="vista" value={view} />}
        <div className="min-w-0 space-y-1">
          <Label htmlFor="employees-search">Buscar empleados</Label>
          <Input id="employees-search" type="search" name="q" defaultValue={query} placeholder="Nombre, apellidos o especialidad" />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="employees-status">Estado laboral</Label>
          <Select id="employees-status" name="estado" defaultValue={status}>
            <option value="">Todos los estados</option>
            {Object.entries(employmentStatus).map(([value, { label }]) => <option value={value} key={value}>{label}</option>)}
          </Select>
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="employees-availability">Disponibilidad</Label>
          <Select id="employees-availability" name="disponibilidad" defaultValue={availability}>
            <option value="">Toda la disponibilidad</option>
            {Object.entries(availabilityStatus).map(([value, { label }]) => <option value={value} key={value}>{label}</option>)}
          </Select>
        </div>
        <Button type="submit" variant="outline"><Search size={16} aria-hidden="true" /> Aplicar filtros</Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p role="status" className="text-muted">{count} {count === 1 ? "resultado" : "resultados"}</p>
          {(query || status || availability) && <Link href={view === "listado" ? "/empleados?vista=listado" : "/empleados"} className="font-medium text-text underline underline-offset-4">Limpiar filtros</Link>}
        </div>
        <nav aria-label="Vista de empleados" className="flex flex-wrap gap-1 rounded-lg border border-border bg-background p-1">
          {([['tarjetas', 'Tarjetas', LayoutGrid], ['listado', 'Listado', List]] as const).map(([value, label, Icon]) => (
            <Link key={value} href={viewHref(value)} aria-current={view === value ? "page" : undefined} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${view === value ? "bg-surface font-semibold text-text shadow-sm" : "text-muted hover:text-text"}`}>
              <Icon size={16} aria-hidden="true" />{label}
            </Link>
          ))}
        </nav>
      </div>
    </Card>
  );
}
