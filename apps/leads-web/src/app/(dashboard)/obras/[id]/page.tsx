import Link from "next/link";
import { notFound } from "next/navigation";

import { getAvailableEmployees } from "@/app/actions/employees";

import { getMaterials } from "@/app/actions/materials";
import { getProjectDashboard } from "@/app/actions/project-dashboard";


import { ApprovedQuoteCard } from "@/components/projects/ApprovedQuoteCard";
import { EmployeeAssignmentsCard } from "@/components/projects/EmployeeAssignmentsCard";
import { MaterialConsumptionsCard } from "@/components/projects/MaterialConsumptionsCard";
import { ProjectProfitabilityCard } from "@/components/projects/ProjectProfitabilityCard";
import { ProjectStatusActions } from "@/components/projects/ProjectStatusActions";
import { ProjectExpensesCard } from "@/components/projects/ProjectExpensesCard";
import { EditProjectDialog } from "@/components/projects/EditProjectDialog";


import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { getInvoiceDraftAccess } from "@/lib/invoice-draft-records";
import { isProjectClosed } from "@/lib/constants/project-status";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function ProjectDetailPage({
  params,
}: PageProps) {
  const { id } = await params;

  const dashboard = await getProjectDashboard(id);

  if (!dashboard) {
    notFound();
  }

  const { project, materialConsumptions, expenses } = dashboard;

  const canAssignEmployees = !isProjectClosed(project.status);
  const [employees, materials, invoiceAccess] = await Promise.all([
    canAssignEmployees ? getAvailableEmployees(project.tenant_id) : [],
    getMaterials(),
    getInvoiceDraftAccess(),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <Link href="/obras">
        <Button variant="outline">
          ← Volver a Obras
        </Button>
      </Link>

      <PageHeader
        title={project.name}
        description={project.client_name ?? "Sin cliente"}
        actions={
          <>
            {invoiceAccess?.canEdit && (
              <Link
                href={`/facturacion/nueva?origen=obra&id=${project.id}`}
                className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted"
              >
                Crear factura
              </Link>
            )}
            <EditProjectDialog project={project} />
          </>
        }
      />

      {/* Resumen básico de la obra */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="space-y-2">
          <p className="text-sm text-muted">
            Cliente
          </p>

          <p className="font-semibold">
            {project.client_name ?? "-"}
          </p>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm text-muted">
            {project.approved_quote_id ? "Presupuesto de obra" : "Presupuesto"}
          </p>

          <p className="font-semibold">
            {project.approved_budget != null
              ? `${project.approved_budget.toLocaleString("es-ES")} €`
              : "-"}
          </p>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm text-muted">
            Inicio previsto
          </p>

          <p className="font-semibold">
            {project.planned_start_date ?? "-"}
          </p>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm text-muted">
            Fin previsto
          </p>

          <p className="font-semibold">
            {project.planned_end_date ?? "-"}
          </p>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm text-muted">
            Estado
          </p>

          <ProjectStatusActions
            projectId={project.id}
            status={project.status}
          />
        </Card>
      </div>

      {project.approved_quote_id && (
        <ApprovedQuoteCard quoteId={project.approved_quote_id} tenantId={project.tenant_id} />
      )}

      {/* Rentabilidad */}
      <ProjectProfitabilityCard
        profitability={dashboard.profitability}
      />

      {/* Información de la obra */}
      <Card className="space-y-6">
        <h2 className="text-lg font-semibold">
          Información de la obra
        </h2>

        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <p className="text-sm text-muted">
              Dirección
            </p>

            <p>
              {project.address ?? "-"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted">
              Ciudad
            </p>

            <p>
              {project.city ?? "-"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted">
              Código Postal
            </p>

            <p>
              {project.postal_code ?? "-"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted">
              Referencia
            </p>

            <p>
              {project.reference ?? "-"}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm text-muted">
            Observaciones
          </p>

          <p>
            {project.notes ?? "Sin observaciones."}
          </p>
        </div>
      </Card>

      {/* Empleados */}
      <EmployeeAssignmentsCard
        projectId={project.id}
        tenantId={project.tenant_id}
        employees={employees}
        canAssignEmployees={canAssignEmployees}
      />

      {/* Consumos de materiales */}
      <MaterialConsumptionsCard
        projectId={project.id}
        materials={materials}
        consumptions={materialConsumptions}
      />

      {/* Gastos */}
      <ProjectExpensesCard
        projectId={project.id}
        initialGastos={expenses}
      />
    </div>
  );
}
