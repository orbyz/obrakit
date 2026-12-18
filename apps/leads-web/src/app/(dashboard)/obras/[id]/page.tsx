import { ArrowLeft, HardHat, MapPin } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getAvailableEmployees } from "@/app/actions/employees";
import { getMaterials } from "@/app/actions/materials";
import { getProjectDashboard } from "@/app/actions/project-dashboard";
import { ApprovedQuoteCard } from "@/components/projects/ApprovedQuoteCard";
import { EmployeeAssignmentsCard } from "@/components/projects/EmployeeAssignmentsCard";
import { MaterialConsumptionsCard } from "@/components/projects/MaterialConsumptionsCard";
import { ProjectEditorSheet } from "@/components/projects/ProjectEditorSheet";
import { ProjectExpensesCard } from "@/components/projects/ProjectExpensesCard";
import { ProjectProfitabilityCard } from "@/components/projects/ProjectProfitabilityCard";
import { ProjectStatusActions } from "@/components/projects/ProjectStatusActions";
import { Card } from "@/components/ui/card";
import { isProjectClosed } from "@/lib/constants/project-status";
import { formatDate } from "@/lib/formatters/date";
import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";

const sections = [
  { id: "resumen", label: "Resumen" },
  { id: "datos-de-la-obra", label: "Datos de la obra" },
  { id: "equipo", label: "Equipo" },
  { id: "materiales", label: "Materiales" },
  { id: "gastos", label: "Gastos" },
];

type PageProps = { params: Promise<{ id: string }> };

export default async function ProjectDetailPage({ params }: PageProps) {
  const { id } = await params;
  const dashboard = await getProjectDashboard(id);
  if (!dashboard) notFound();

  const { project, materialConsumptions, expenses } = dashboard;
  const canAssignEmployees = !isProjectClosed(project.status);
  const [employees, materials, invoiceAccess] = await Promise.all([
    canAssignEmployees ? getAvailableEmployees(project.tenant_id) : [],
    getMaterials(),
    getInvoiceDraftAccess(),
  ]);
  const location = project.city || project.address;
  const dates = [
    { label: "Inicio previsto", value: project.planned_start_date },
    { label: "Fin previsto", value: project.planned_end_date },
  ];
  const details = [
    { label: "Dirección", value: project.address },
    { label: "Ciudad", value: project.city },
    { label: "Código postal", value: project.postal_code },
    { label: "Referencia", value: project.reference },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <Link href="/obras" className="inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-text hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
        <ArrowLeft size={17} aria-hidden="true" /> Volver a Obras
      </Link>
      <Card className="space-y-4 rounded-xl p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:size-14">
              <HardHat size={25} aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-2">
              <h1 id="project-page-heading" tabIndex={-1} className="break-words text-2xl font-bold tracking-tight text-text sm:text-3xl">{project.name}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <p className="break-words">{project.client_name || "Sin cliente"}</p>
                {location && (
                  <p className="inline-flex items-start gap-1.5 break-words">
                    <MapPin className="mt-0.5 shrink-0" size={16} aria-hidden="true" /> {location}
                  </p>
                )}
              </div>
              <ProjectStatusActions projectId={project.id} status={project.status} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
            {invoiceAccess?.canEdit && (
              <Link href={`/facturacion/nueva?origen=obra&id=${project.id}`}
                className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                Crear factura
              </Link>
            )}
            <ProjectEditorSheet projectId={project.id} />
          </div>
        </div>
      </Card>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_13rem] lg:items-start">
        <nav aria-label="Secciones de la obra" className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-6">
          <Card className="flex flex-wrap gap-1 rounded-xl p-2 lg:flex-col lg:p-3">
            {sections.map(({ id, label }) => (
              <a key={id} href={`#${id}`}
                className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                {label}
              </a>
            ))}
          </Card>
        </nav>

        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <section id="resumen" aria-labelledby="obra-resumen" tabIndex={-1} className="scroll-mt-24 space-y-4">
            <Card className="space-y-4">
              <h2 id="obra-resumen" className="text-lg font-semibold">Resumen</h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                {dates.map(({ label, value }) => (
                  <div key={label}>
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="mt-1 font-semibold">
                      {value ? <time dateTime={value}>{formatDate(value, "Europe/Madrid")}</time> : "Sin indicar"}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
            <ProjectProfitabilityCard profitability={dashboard.profitability} approvedBudget={project.approved_budget} />
            {project.approved_quote_id && <ApprovedQuoteCard quoteId={project.approved_quote_id} tenantId={project.tenant_id} />}
          </section>

          <section id="datos-de-la-obra" aria-labelledby="obra-datos" tabIndex={-1} className="scroll-mt-24">
            <Card className="space-y-6">
              <h2 id="obra-datos" className="text-lg font-semibold">Datos de la obra</h2>
              <dl className="grid gap-4 sm:grid-cols-2">
                {details.map(({ label, value }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-sm text-muted">{label}</dt>
                    <dd className="mt-1 break-words">{value || "—"}</dd>
                  </div>
                ))}
                <div className="min-w-0 sm:col-span-2">
                  <dt className="text-sm text-muted">Observaciones</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words">{project.notes || "Sin observaciones."}</dd>
                </div>
              </dl>
            </Card>
          </section>

          <section id="equipo" aria-label="Equipo" tabIndex={-1} className="scroll-mt-24">
            <EmployeeAssignmentsCard projectId={project.id} tenantId={project.tenant_id}
              employees={employees} canAssignEmployees={canAssignEmployees} />
          </section>
          <section id="materiales" aria-label="Materiales" tabIndex={-1} className="scroll-mt-24">
            <MaterialConsumptionsCard projectId={project.id} materials={materials} consumptions={materialConsumptions} />
          </section>
          <section id="gastos" aria-label="Gastos" tabIndex={-1} className="scroll-mt-24">
            <ProjectExpensesCard projectId={project.id} initialGastos={expenses} />
          </section>
        </div>
      </div>
    </div>
  );
}
