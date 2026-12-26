import Link from "next/link";
import {
  ArrowRight, BarChart3, CalendarClock, CircleCheck, CircleDollarSign,
  ClipboardClock, FileText, HardHat, Wallet, type LucideIcon,
} from "lucide-react";

import { getDashboardData, hasProjectBudget } from "@/app/actions/dashboard";
import { Badge } from "@/components/ui/badge/Badge";
import { EmptyState } from "@/components/ui/empty-state/EmptyState";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import StatCard from "@/components/ui/stat-card/StatCard";
import { PROJECT_STATUS } from "@/lib/constants/project-status";
import { formatCurrency } from "@/lib/formatters/currency";
import { formatDate } from "@/lib/formatters/date";

const actionClass = "inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary hover:underline";
const formatPercent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });

type Notice = {
  title: string;
  icon: LucideIcon;
  detail: string;
  href?: string;
  action?: string;
};

function AttentionNotice({ title, icon: Icon, detail, href, action }: Notice) {
  return (
    <li className="flex items-start gap-3 py-3 sm:items-center">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start justify-between gap-x-4 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-text">{title}</h3>
          <p className="mt-0.5 break-words text-sm text-muted">{detail}</p>
        </div>
        {href && action && (
          <Link className={`${actionClass} shrink-0`} href={href}>
            {action} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
    </li>
  );
}

export default async function DashboardPage() {
  const { tenant, works, workLogs, payments, drafts } = await getDashboardData();
  const unavailable = [
    !works && "fechas de obra",
    !workLogs && "valoración de jornadas",
    !payments && "pagos al equipo",
    !drafts && "borradores de factura",
  ].filter(Boolean);

  const notices: Notice[] = [];
  if (works?.firstOverdue) {
    notices.push({
      title: works.overdueCount === 1 ? "1 obra con fecha prevista superada" : `${works.overdueCount} obras con fecha prevista superada`,
      icon: CalendarClock,
      detail: `${works.firstOverdue.name} · ${formatDate(works.firstOverdue.planned_end_date, "UTC")}`,
      href: `/obras/${works.firstOverdue.id}`,
      action: "Revisar obra",
    });
  }
  if (workLogs?.href && workLogs.firstDate) {
    notices.push({
      title: workLogs.count === 1 ? "1 jornada pendiente de valorar" : `${workLogs.count} jornadas pendientes de valorar`,
      icon: ClipboardClock,
      detail: `Primera jornada pendiente del ${formatDate(workLogs.firstDate, "UTC")}`,
      href: workLogs.href,
      action: "Revisar jornada",
    });
  }
  if (payments?.href && payments.firstDate) {
    notices.push({
      title: "Pagos pendientes al equipo",
      icon: Wallet,
      detail: `${formatCurrency(payments.cents / 100)} pendientes · ${payments.employees === 1 ? "1 persona" : `${payments.employees} personas`}`,
      href: payments.href,
      action: "Revisar saldo más antiguo",
    });
  }
  if (drafts?.count) {
    notices.push({
      title: drafts.count === 1 ? "1 borrador de factura por completar" : `${drafts.count} borradores de factura por completar`,
      icon: FileText,
      detail: "Tienen datos pendientes de revisión.",
      href: drafts.href,
      action: "Ver borradores",
    });
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Inicio"
        description={tenant ? `Resumen de ${tenant.nombre}` : undefined}
      />

      <div className="space-y-6">
        <PageSection title="Requiere atención">
          {notices.length > 0 && (
            <ul className="divide-y divide-border">
              {notices.map((notice) => <AttentionNotice key={notice.title} {...notice} />)}
            </ul>
          )}
          {unavailable.length > 0 ? (
            <p className="rounded-lg bg-warning/10 px-4 py-3 text-sm text-text">
              Información no disponible para {unavailable.join(", ")}. Inténtalo de nuevo más tarde.
            </p>
          ) : notices.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <CircleCheck size={18} className="shrink-0 text-success" aria-hidden="true" />
              No tienes avisos pendientes.
            </div>
          )}
        </PageSection>

        <section aria-labelledby="resumen-obras">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="resumen-obras" className="text-lg font-semibold tracking-tight text-text sm:text-xl">
              Resumen de obras activas
            </h2>
            <Link href="/rentabilidad" className={actionClass}>Ver rentabilidad <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {works ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Obras activas" value={works.activeCount} icon={<HardHat size={18} />} />
                <StatCard label="Presupuesto aprobado" variant="neutral" icon={<FileText size={18} />}
                  value={works.comparableCount ? formatCurrency(works.budget) : "—"} />
                <StatCard label="Costes directos" variant="neutral" icon={<CircleDollarSign size={18} />}
                  value={works.comparableCount ? formatCurrency(works.costs) : "—"}
                  subtext={works.provisional ? "Provisionales" : undefined} />
                <StatCard label="Margen directo" icon={<BarChart3 size={18} />}
                  variant={works.provisional || works.margin < 0 ? "warning" : "neutral"}
                  value={works.comparableCount ? formatCurrency(works.margin) : "—"}
                  subtext={works.marginPercent === null
                    ? works.provisional ? "Provisional" : undefined
                    : `${formatPercent.format(works.marginPercent)} del presupuesto${works.provisional ? " · Provisional" : ""}`} />
              </div>
              {works.activeCount > 0 && (
                <p className="mt-3 text-sm text-muted">
                  {works.comparableCount > 0
                    ? `Importes de ${works.comparableCount} de ${works.activeCount} obras activas con presupuesto aprobado.`
                    : "Las obras activas aún no tienen presupuesto aprobado."}
                  {works.provisional && " Hay jornadas pendientes de valorar en las obras incluidas."}
                </p>
              )}
            </>
          ) : <p className="text-sm text-muted">El resumen de obras no está disponible.</p>}
        </section>

        <PageSection
          title="Obras activas"
          actions={<Link href="/obras" className={actionClass}>Ver todas las obras <ArrowRight size={14} aria-hidden="true" /></Link>}
        >
          {!works ? (
            <p className="text-sm text-muted">El listado de obras activas no está disponible.</p>
          ) : works.projects.length === 0 ? (
            <EmptyState
              icon={<HardHat size={22} />}
              title="No hay obras activas"
              description="Aquí aparecen las obras planificadas, en curso y pausadas."
            />
          ) : (
            <ul className="divide-y divide-border">
              {works.projects.map((project) => {
                const { variant, label } = PROJECT_STATUS[project.status];
                return (
                  <li key={project.id}>
                    <Link href={`/obras/${project.id}`} className="group flex flex-col gap-3 rounded-sm py-4 hover:bg-background/50 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold text-text group-hover:text-primary">{project.name}</p>
                        {project.client_name && <p className="break-words text-sm text-muted">{project.client_name}</p>}
                        {!hasProjectBudget(project.approved_budget) && <p className="mt-1 text-xs text-muted">Sin presupuesto aprobado</p>}
                      </div>
                      <div className="flex flex-wrap items-start gap-x-4 gap-y-2 sm:items-center lg:gap-x-6">
                        <Badge variant={variant}>{label}</Badge>
                        <div className="text-sm sm:min-w-24">
                          <p className="text-xs text-muted">Fin previsto</p>
                          <p className="text-text">{project.planned_end_date ? formatDate(project.planned_end_date, "UTC") : "Sin fecha"}</p>
                        </div>
                        <div className="text-sm sm:min-w-28">
                          <p className="text-xs text-muted">Coste registrado</p>
                          <p className="font-medium text-text">{formatCurrency(project.totalCost)}</p>
                          {project.hasUncalculatedLaborCost && <p className="text-xs text-muted">Provisional</p>}
                        </div>
                        <ArrowRight className="hidden shrink-0 text-primary lg:block" size={16} aria-hidden="true" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </PageSection>
      </div>
    </div>
  );
}
