import { ArrowRight, Banknote, ChevronDown, Layers3, TrendingUp } from "lucide-react";
import Link from "next/link";

import { getRentabilidad } from "@/app/actions/rentabilidad";
import ObraRentabilidadTable, { marginFormatter } from "@/components/rentabilidad/ObraRentabilidadTable";
import TipoObraTable from "@/components/rentabilidad/TipoObraTable";
import { Alert } from "@/components/ui/alert/Alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/forms";
import { PageHeader } from "@/components/ui/page-header/PageHeader";
import { PageSection } from "@/components/ui/page-section/PageSection";
import StatCard from "@/components/ui/stat-card/StatCard";
import { formatCurrency } from "@/lib/formatters/currency";
import { businessDate, summarizeGeneralExpenses } from "@/lib/general-expenses/model";
import { getGeneralExpenseAccess, listGeneralExpenses } from "@/lib/general-expenses/repository";
import { getCurrentTenantId } from "@/lib/tenant/context";

const monthPattern = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
const formatMonth = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
const linkStyle = "inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

function selectedMonth(value: string | string[] | undefined) {
  return typeof value === "string" && monthPattern.test(value) ? value : null;
}

function MetricList({ values }: { values: { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {values.map(({ label, value }) => (
        <div key={label} className="rounded-lg border border-border bg-background px-4 py-3">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="mt-1 break-words font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function RentabilidadPage({ searchParams }: {
  searchParams: Promise<{ periodo?: string | string[]; mes?: string | string[] }>;
}) {
  const [params, tenantId, expenseAccess] = await Promise.all([
    searchParams, getCurrentTenantId(), getGeneralExpenseAccess(),
  ]);
  const currentMonth = businessDate().slice(0, 7);
  const completedMonth = selectedMonth(params.periodo);
  const expenseMonth = selectedMonth(params.mes) ?? currentMonth;
  if (!tenantId) {
    return <><PageHeader title="Rentabilidad" /><Alert variant="error">No se pudo identificar la empresa.</Alert></>;
  }
  const [report, businessExpenses] = await Promise.all([
    getRentabilidad(tenantId, completedMonth),
    expenseAccess?.tenantId === tenantId ? listGeneralExpenses(tenantId, expenseMonth) : null,
  ]);
  const { summary, byType, byWork } = report;
  const money = (amount: number) => summary.conPresupuesto ? formatCurrency(amount) : "—";
  const expenseTotals = businessExpenses && !businessExpenses.error ? summarizeGeneralExpenses(businessExpenses.expenses) : null;
  const hasMissingBudget = summary.obras !== summary.conPresupuesto;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Rentabilidad" />
      <div className="space-y-5">
        <section aria-labelledby="rentabilidad-obras" className="space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <h2 id="rentabilidad-obras" className="text-xl font-semibold">Rentabilidad de obras</h2>
              <p className="mt-1 text-sm text-muted">
                {completedMonth ? formatMonth.format(new Date(`${completedMonth}-01`)) : "Todo el historial"}
                {" · "}{summary.obras} {summary.obras === 1 ? "obra finalizada" : "obras finalizadas"}
                {hasMissingBudget && ` · ${summary.conPresupuesto} con presupuesto`}
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <form action="/rentabilidad" className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="mes" value={expenseMonth} />
                <div className="space-y-1">
                  <Label htmlFor="rentabilidad-periodo">Mes de finalización</Label>
                  <Input id="rentabilidad-periodo" name="periodo" type="month" min="1000-01" max="9999-12" required
                    key={completedMonth ?? "all"} defaultValue={completedMonth ?? ""} />
                </div>
                <Button type="submit" variant="outline">Filtrar obras</Button>
              </form>
              {completedMonth && <Link href={`/rentabilidad?mes=${expenseMonth}`} className={linkStyle}>Todo el historial</Link>}
            </div>
          </div>
          {hasMissingBudget && (
            <p className="text-sm text-muted">Los indicadores incluyen las obras con presupuesto. Las demás conservan sus costes registrados en el detalle.</p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Presupuesto aprobado" value={money(summary.presupuesto)} icon={<Banknote size={18} aria-hidden="true" />} />
            <StatCard label="Costes directos registrados" value={money(summary.coste)} variant="neutral" icon={<Layers3 size={18} aria-hidden="true" />} />
            <StatCard
              label="Margen directo" value={money(summary.margen)} icon={<TrendingUp size={18} aria-hidden="true" />}
              variant={summary.costeProvisional || summary.margen < 0 ? "warning" : summary.conPresupuesto ? "success" : "neutral"}
              subtext={[
                summary.porcentaje === null ? null : `${marginFormatter.format(summary.porcentaje / 100)} del presupuesto`,
                summary.costeProvisional ? "Provisional" : null,
              ].filter(Boolean).join(" · ") || undefined}
            />
          </div>
          <PageSection title="Desglose de costes" actions={summary.costeProvisional && <Badge variant="warning">Mano de obra incompleta</Badge>}>
            <MetricList values={[
              { label: "Materiales", value: money(summary.materiales) },
              { label: "Mano de obra", value: summary.manoDeObra === null ? "—" : money(summary.manoDeObra) },
              { label: "Otros gastos de obra", value: money(summary.gastosDeObra) },
            ]} />
          </PageSection>
          <PageSection title="Detalle por obra" description={summary.obrasConCosteProvisional
            ? `${summary.obrasConCosteProvisional} ${summary.obrasConCosteProvisional === 1 ? "obra con jornadas pendientes de valorar" : "obras con jornadas pendientes de valorar"}.`
            : undefined}>
            <ObraRentabilidadTable data={byWork} />
          </PageSection>
          {byType.length > 0 && (
            <Card className="rounded-xl p-0">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl p-4 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:p-6">
                  Detalle por tipo <ChevronDown size={18} className="text-muted group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="px-4 pb-4 sm:px-6 sm:pb-6"><TipoObraTable data={byType} /></div>
              </details>
            </Card>
          )}
        </section>

        <PageSection
          id="rentabilidad-gastos-generales"
          title="Gastos generales"
          description="Los importes se agrupan por fecha del gasto. Pagados y sin pagar muestran su estado actual."
          actions={<Link href={`/gastos-generales?mes=${expenseMonth}`} className={linkStyle}>
            Ver gastos generales <ArrowRight size={16} aria-hidden="true" />
          </Link>}
        >
          <form action="/rentabilidad#rentabilidad-gastos-generales" className="mb-4 flex flex-wrap items-end gap-2">
            {completedMonth && <input type="hidden" name="periodo" value={completedMonth} />}
            <div className="space-y-1">
              <Label htmlFor="rentabilidad-mes">Mes de los gastos</Label>
              <Input id="rentabilidad-mes" name="mes" type="month" min="1000-01" max="9999-12" required key={expenseMonth} defaultValue={expenseMonth} />
            </div>
            <Button type="submit" variant="outline">Filtrar gastos</Button>
          </form>
          {expenseTotals ? (
            <MetricList values={[
              { label: "Registrados", value: formatCurrency(expenseTotals.total / 100) },
              { label: "Pagados", value: formatCurrency(expenseTotals.paid / 100) },
              { label: "Sin pagar", value: formatCurrency(expenseTotals.unpaid / 100) },
            ]} />
          ) : (
            <Alert variant="error">{businessExpenses?.error ?? "No se pudieron consultar los gastos generales de la empresa."}</Alert>
          )}
        </PageSection>
      </div>
    </div>
  );
}
