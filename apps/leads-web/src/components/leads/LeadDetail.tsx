import Link from "next/link";

import { Alert } from "@/components/ui/alert/Alert";
import { PageSection } from "@/components/ui/page-section/PageSection";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";
import type { Lead, Project, Seguimiento } from "@/types";

import { GenerateProjectButton } from "./GenerateProjectButton";
import SeguimientoForm from "./SeguimientoForm";
import SeguimientoList from "./SeguimientoList";

function Details({ items }: { items: { label: string; value: string | number | null }[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
      {items.map(({ label, value }) => (
        <div className="min-w-0" key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-text">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function LeadDetail({ lead, followUps, project, quotes, acceptedQuoteId }: {
  lead: Lead;
  followUps: { entries: Seguimiento[]; error: boolean };
  project: Project | null;
  quotes: React.ReactNode;
  acceptedQuoteId?: string;
}) {
  const closed = lead.estado === "cerrado";
  const customer = [
    { label: "Teléfono", value: lead.telefono },
    { label: "Correo electrónico", value: lead.email },
  ];
  const opportunity = [
    { label: "Dirección", value: lead.direccion },
    { label: "Zona / Municipio", value: lead.zona },
    { label: "Inicio previsto", value: lead.fecha_inicio ? formatDate(lead.fecha_inicio, "Europe/Madrid") : null },
    { label: "Días estimados", value: lead.dias_estimados },
    { label: "Motivo de pérdida", value: lead.motivo_perdida },
    { label: "Notas", value: lead.notas },
  ];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] lg:items-start">
      <div className="min-w-0 space-y-5">
        {closed && (
          <PageSection id="conversion-a-obra" title="Conversión a obra" className="scroll-mt-24"
            description={project
              ? "Esta oportunidad ya tiene una obra vinculada."
              : acceptedQuoteId
                ? "Genera la obra con el presupuesto que aceptó el cliente."
                : "Genera la obra para continuar con su gestión operativa."}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-medium text-text">{project ? "Obra generada" : "Pendiente de generar obra"}</p>
              {project ? (
                <Link href={`/obras/${project.id}`} className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                  Ver obra
                </Link>
              ) : (
                <div className="w-full sm:w-auto"><GenerateProjectButton leadId={lead.id} /></div>
              )}
            </div>
          </PageSection>
        )}
        <PageSection title="Actividad comercial">
          <div className="space-y-5">
            <div id="nuevo-seguimiento" tabIndex={-1} className="scroll-mt-24 space-y-3">
              <h3 className="text-sm font-semibold text-text">Nuevo seguimiento</h3>
              <SeguimientoForm leadId={lead.id} />
            </div>
            {followUps.error
              ? <Alert variant="error">No se pudo cargar el historial de seguimientos. Vuelve a cargar la página.</Alert>
              : <SeguimientoList seguimientos={followUps.entries} />}
          </div>
        </PageSection>
      </div>
      <div className="min-w-0 space-y-5">
        {quotes}
        <PageSection title="Datos del cliente">
          <Details items={customer} />
        </PageSection>
        {!closed && (
          <PageSection title="Datos de la oportunidad">
            <Details items={opportunity} />
          </PageSection>
        )}
        {closed && lead.importe_ofertado != null && (
          <PageSection title="Resumen comercial">
            <Details items={[{ label: "Importe ofertado", value: formatCurrency(lead.importe_ofertado) }]} />
          </PageSection>
        )}
      </div>
    </div>
  );
}
