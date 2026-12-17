import { Plus } from "lucide-react";
import { Suspense } from "react";

import { getEmployeeDirectory } from "@/app/actions/employees";
import { EmployeeCard } from "@/components/employees/EmployeeCard";
import { availabilityStatus, employmentStatus } from "@/components/employees/EmployeeDirectoryFields";
import EmployeeDirectorySkeleton from "@/components/employees/EmployeeDirectorySkeleton";
import { EmployeeDirectoryStats } from "@/components/employees/EmployeeDirectoryStats";
import { EmployeeDirectoryToolbar } from "@/components/employees/EmployeeDirectoryToolbar";
import { EmployeeTable } from "@/components/employees";
import { EmployeeEditorSheet } from "@/components/employees/EmployeeEditorSheet";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert/Alert";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { PageHeader } from "@/components/ui/page-header/PageHeader";

interface EmployeesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-ES");
}

export default function EmployeesPage({ searchParams }: EmployeesPageProps) {
  return (
    <div className="mx-auto max-w-7xl">
      <div id="employee-directory-heading" tabIndex={-1} role="group" aria-label="Cabecera de empleados">
        <PageHeader title="Empleados" description="Gestiona tu equipo, disponibilidad y asignaciones." actions={<EmployeeEditorSheet mode="create" trigger={<Button><Plus size={18} aria-hidden="true" />Nuevo empleado</Button>} />} />
      </div>
      <Suspense fallback={<EmployeeDirectorySkeleton />}>
        <EmployeeDirectory searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function EmployeeDirectory({ searchParams }: EmployeesPageProps) {
  const { q, estado, disponibilidad, vista } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const status = typeof estado === "string" && Object.hasOwn(employmentStatus, estado) ? estado : "";
  const availability = typeof disponibilidad === "string" && Object.hasOwn(availabilityStatus, disponibilidad) ? disponibilidad : "";
  const view = vista === "listado" ? "listado" : "tarjetas";
  const entries = await getEmployeeDirectory().catch((error: unknown) => {
    console.error("Could not load employee directory", error);
    return null;
  });
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const filtered = entries?.filter((entry) => {
    const { employee } = entry;
    if ((status && employee.estado !== status) || (availability && entry.availability !== availability)) return false;
    const haystack = normalize([employee.nombre, employee.apellidos, employee.especialidad].filter(Boolean).join(" "));
    return terms.every((term) => haystack.includes(term));
  });

  if (!entries || !filtered) {
    return <Alert variant="error">No se pudo cargar el directorio de empleados. Vuelve a cargar la página.</Alert>;
  }

  return (
    <div className="space-y-5">
      <EmployeeDirectoryStats entries={entries} />
      <EmployeeDirectoryToolbar key={JSON.stringify([query, status, availability])} query={query} status={status} availability={availability} view={view} count={filtered.length} />
      {entries.length === 0 ? (
        <EmptyState title="Aún no tienes empleados" description="Añade el primer empleado para organizar tu equipo y sus asignaciones." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No hay empleados que coincidan" description="Prueba otra búsqueda o limpia los filtros para ver el equipo completo." />
      ) : view === "listado" ? (
        <Card className="p-0"><EmployeeTable employees={filtered} /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((entry) => <EmployeeCard key={entry.employee.id} entry={entry} />)}
        </div>
      )}
    </div>
  );
}
