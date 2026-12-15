"use server";

import { getGastosByProject } from "./gastos";

import { getEmployeeWorkLogsByProject } from "./employee-worklogs";
import { getMaterialConsumptions } from "./material-consumptions";
import { getProjectById } from "./projects";

import { calculateProjectProfitability } from "@/lib/profitability";
import { buildProjectFinancialData } from "@/lib/profitability-mappers";
import type { Gasto, MaterialConsumption, Project } from "@/types";
import type { ProjectProfitability } from "@/types/profitability";

export interface ProjectDashboard {
  project: Project;
  materialConsumptions: MaterialConsumption[];
  expenses: Gasto[];
  profitability: ProjectProfitability;
}

export async function getProjectDashboard(
  id: string,
): Promise<ProjectDashboard | null> {
  const project = await getProjectById(id);

  if (!project) {
    return null;
  }

  const [
    materialConsumptions,
    workLogs,
    expenses,
  ] = await Promise.all([
    getMaterialConsumptions(id, project.tenant_id),
    getEmployeeWorkLogsByProject(project.tenant_id, id),
    getGastosByProject(id, project.tenant_id),
  ]);

  const financialData = buildProjectFinancialData(
    project,
    materialConsumptions,
    workLogs,
    expenses,
  );

  const profitability =
    calculateProjectProfitability(financialData);

  return { project, materialConsumptions, expenses, profitability };
}
