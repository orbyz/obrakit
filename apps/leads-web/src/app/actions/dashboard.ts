import { getBusinessCalendarDate, getCalendarWeekStart } from "@/lib/formatters/calendar-week";
import { invoiceDashboardFilters, invoiceDashboardHref } from "@/lib/invoice-dashboard-filters";
import { getInvoiceDraftAccess, listInvoiceDrafts } from "@/lib/invoice-draft-records";
import { calculateWorkLogLabourCost } from "@/lib/labour-cost";
import { getActiveProjectMetrics, type ProjectDirectoryEntry } from "@/lib/project-directory";
import type { LabourCostInput } from "@/lib/profitability-mappers";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenant } from "@/lib/tenant/context";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type DatedWorkLog = { id: string; employee_id: string; work_date: string };
type WorkLogBalance = DatedWorkLog & { cost_cents: number; paid_cents: number };

export function hasProjectBudget(budget: number | null): budget is number {
  return typeof budget === "number" && Number.isFinite(budget) && budget >= 0;
}

function isOverdue(
  project: ProjectDirectoryEntry,
  today: string,
): project is ProjectDirectoryEntry & { planned_end_date: string } {
  return project.status === "in_progress" && project.planned_end_date !== null &&
    project.planned_end_date < today;
}

function firstWorkLog<T extends DatedWorkLog>(rows: T[]) {
  return rows.reduce<T | undefined>((first, row) =>
    !first || row.work_date < first.work_date ? row : first, undefined);
}

async function getActiveWorks(client: Supabase, tenantId: string, today: string) {
  const projects = await getActiveProjectMetrics(client, tenantId);
  const overdue = projects.filter((project): project is ProjectDirectoryEntry & { planned_end_date: string } => isOverdue(project, today))
    .sort((a, b) => a.planned_end_date.localeCompare(b.planned_end_date) || a.id.localeCompare(b.id));

  const comparable = projects.filter((project) => hasProjectBudget(project.approved_budget));
  const budget = comparable.reduce((sum, project) => sum + (project.approved_budget ?? 0), 0);
  const costs = comparable.reduce((sum, project) => sum + project.totalCost, 0);
  const margin = budget - costs;
  const sorted = projects.sort((a, b) =>
    Number(isOverdue(b, today)) - Number(isOverdue(a, today)) ||
    Number(b.hasUncalculatedLaborCost) - Number(a.hasUncalculatedLaborCost) ||
    (a.planned_end_date ?? "9999-12-31").localeCompare(b.planned_end_date ?? "9999-12-31") ||
    b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
  );

  return {
    activeCount: projects.length,
    comparableCount: comparable.length,
    overdueCount: overdue.length,
    firstOverdue: overdue.at(0),
    projects: sorted.slice(0, 5),
    budget,
    costs,
    margin,
    marginPercent: budget > 0 ? margin / budget : null,
    provisional: comparable.some((project) => project.hasUncalculatedLaborCost),
  };
}

async function getUnvaluedWorkLogs(client: Supabase, tenantId: string) {
  const rows = await collectById<LabourCostInput>((afterId) => {
    let query = client.from("employee_worklogs")
      .select("id, employee_id, work_date, worked_minutes, pricing_model_snapshot, pricing_value_snapshot")
      .eq("tenant_id", tenantId).gt("worked_minutes", 0).order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<LabourCostInput[], { merge: false }>();
  });
  const unvalued = rows.filter((row) => calculateWorkLogLabourCost(row) === null);
  const first = firstWorkLog(unvalued);
  return {
    count: unvalued.length,
    firstDate: first?.work_date,
    href: first && `/empleados/${first.employee_id}?semana=${getCalendarWeekStart(first.work_date)}#jornadas`,
  };
}

async function getPendingPayments(client: Supabase, tenantId: string, today: string) {
  const rows = await collectById<WorkLogBalance>((afterId) => {
    let query = client.from("employee_worklog_payment_balances")
      .select("id, employee_id, work_date, cost_cents, paid_cents")
      .eq("tenant_id", tenantId).lte("work_date", today).gt("cost_cents", 0)
      .order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<WorkLogBalance[], { merge: false }>();
  });
  const pending = rows.filter((row) => row.cost_cents > row.paid_cents);
  const first = firstWorkLog(pending);
  return {
    employees: new Set(pending.map((row) => row.employee_id)).size,
    cents: pending.reduce((sum, row) => sum + row.cost_cents - row.paid_cents, 0),
    firstDate: first?.work_date,
    href: first && `/empleados/${first.employee_id}?pagosDesde=${first.work_date}&pagosHasta=${today}#pagos`,
  };
}

async function getPendingDrafts(tenantId: string) {
  const access = await getInvoiceDraftAccess();
  if (access?.tenantId !== tenantId) return null;
  const filters = invoiceDashboardFilters.parse({ revision: "por-completar" });
  const result = await listInvoiceDrafts(access.tenantId, filters, 1, 1);
  return result.status === "ready"
    ? { count: result.pending, href: invoiceDashboardHref(filters) }
    : null;
}

function resultOrNull<T>(name: string, result: PromiseSettledResult<T>) {
  if (result.status === "fulfilled") return result.value;
  console.error(`Could not load dashboard ${name}`, result.reason);
  return null;
}

export async function getDashboardData() {
  const tenant = await getCurrentTenant();
  if (!tenant) return { tenant, works: null, workLogs: null, payments: null, drafts: null };

  const client = await createClient();
  const today = getBusinessCalendarDate();
  const [works, workLogs, payments, drafts] = await Promise.allSettled([
    getActiveWorks(client, tenant.id, today),
    getUnvaluedWorkLogs(client, tenant.id),
    getPendingPayments(client, tenant.id, today),
    getPendingDrafts(tenant.id),
  ]);
  return {
    tenant,
    works: resultOrNull("works", works),
    workLogs: resultOrNull("work logs", workLogs),
    payments: resultOrNull("payments", payments),
    drafts: resultOrNull("drafts", drafts),
  };
}
