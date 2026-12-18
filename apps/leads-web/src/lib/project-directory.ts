import { isProjectClosed } from "@/lib/constants/project-status";
import { calculateProjectProfitability } from "@/lib/profitability";
import {
  buildProjectFinancialData,
  type ExpenseCostInput,
  type LabourCostInput,
  type MaterialCostInput,
} from "@/lib/profitability-mappers";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import { getCurrentTenantId } from "@/lib/tenant/context";
import type { Project } from "@/types";

type DirectoryProject = Pick<Project,
  "id" | "name" | "client_name" | "city" | "address" | "status" |
  "planned_start_date" | "approved_budget" | "created_at">;

export type ProjectDirectoryEntry = DirectoryProject & {
  employeeCount: number;
  totalCost: number;
  hasUncalculatedLaborCost: boolean;
};

function groupByProject<T extends { project_id: string | null }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (!row.project_id) continue;
    const group = groups.get(row.project_id) ?? [];
    group.push(row);
    groups.set(row.project_id, group);
  }
  return groups;
}

export async function getProjectDirectory(status: string, search: string) {
  const tenantId = await getCurrentTenantId();
  if (!tenantId) throw new Error("Could not resolve tenant for project directory");

  const supabase = await createClient();
  const projects = await collectById<DirectoryProject>((afterId) => {
    let query = supabase.from("projects")
      .select("id, name, client_name, city, address, status, planned_start_date, approved_budget, created_at")
      .eq("tenant_id", tenantId).order("id").limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<DirectoryProject[], { merge: false }>();
  });
  const counts = { total: projects.length, in_progress: 0, planned: 0, completed: 0 };
  for (const project of projects) {
    const { status } = project;
    if (status === "in_progress" || status === "planned" || status === "completed") counts[status]++;
  }

  const term = search.toLocaleLowerCase("es-ES");
  const filtered = projects.filter((project) =>
    (status === "all" || status === project.status) &&
    (project.name.toLocaleLowerCase("es-ES").includes(term) ||
      (project.client_name ?? "").toLocaleLowerCase("es-ES").includes(term)),
  ).sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));

  const entries: ProjectDirectoryEntry[] = [];
  const batchSize = 100;
  for (let offset = 0; offset < filtered.length; offset += batchSize) {
    const batch = filtered.slice(offset, offset + batchSize);
    const ids = batch.map(({ id }) => id);
    const openIds = batch.filter(({ status }) => !isProjectClosed(status)).map(({ id }) => id);
    type Assignment = { id: string; project_id: string; employee_id: string };
    type MaterialRow = MaterialCostInput & { project_id: string };
    type WorkLogRow = LabourCostInput & { project_id: string };
    type ExpenseRow = ExpenseCostInput & { project_id: string | null };

    const [assignments, materials, workLogs, expenses] = await Promise.all([
      openIds.length ? collectById<Assignment>((afterId) => {
        let query = supabase.from("employee_assignments").select("id, project_id, employee_id")
          .eq("tenant_id", tenantId).in("project_id", openIds).in("status", ["active", "paused"])
          .order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<Assignment[], { merge: false }>();
      }) : [],
      collectById<MaterialRow>((afterId) => {
        let query = supabase.from("material_consumptions")
          .select("id, project_id, material_id, material_nombre_snapshot, cantidad, precio_snapshot, importe_total")
          .eq("tenant_id", tenantId).in("project_id", ids).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<MaterialRow[], { merge: false }>();
      }),
      collectById<WorkLogRow>((afterId) => {
        let query = supabase.from("employee_worklogs")
          .select("id, project_id, employee_id, work_date, worked_minutes, pricing_model_snapshot, pricing_value_snapshot")
          .eq("tenant_id", tenantId).in("project_id", ids).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<WorkLogRow[], { merge: false }>();
      }),
      collectById<ExpenseRow>((afterId) => {
        let query = supabase.from("gastos").select("id, project_id, material, importe, cantidad")
          .eq("tenant_id", tenantId).in("project_id", ids).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<ExpenseRow[], { merge: false }>();
      }),
    ]);
    const assignmentsByProject = groupByProject(assignments);
    const materialsByProject = groupByProject(materials);
    const workLogsByProject = groupByProject(workLogs);
    const expensesByProject = groupByProject(expenses);

    for (const project of batch) {
      const { id } = project;
      const { totalCost, hasUncalculatedLaborCost } = calculateProjectProfitability(
        buildProjectFinancialData(
          project,
          materialsByProject.get(id) ?? [],
          workLogsByProject.get(id) ?? [],
          expensesByProject.get(id) ?? [],
        ),
      );
      const employeeCount = new Set(assignmentsByProject.get(id)?.map(({ employee_id }) => employee_id)).size;
      entries.push({ ...project, employeeCount, totalCost, hasUncalculatedLaborCost });
    }
  }

  return { counts, entries };
}
