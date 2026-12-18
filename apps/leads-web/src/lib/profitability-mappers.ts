import { calculateWorkLogLabourCost, compareLabourWorkLogs } from "@/lib/labour-cost";
import type {
  EmployeeWorkLog,
  Gasto,
  MaterialConsumption,
  Project,
} from "@/types";

import type {
  ProjectCost,
  ProjectFinancialData,
  ProjectRevenue,
} from "@/types/profitability";

export type ProjectBudget = Pick<Project, "approved_budget">;
export type MaterialCostInput = Pick<MaterialConsumption,
  "id" | "material_id" | "material_nombre_snapshot" | "cantidad" | "precio_snapshot" | "importe_total">;
export type LabourCostInput = Pick<EmployeeWorkLog,
  "id" | "employee_id" | "work_date" | "worked_minutes" | "pricing_model_snapshot" | "pricing_value_snapshot">;
export type ExpenseCostInput = Pick<Gasto, "id" | "material" | "importe" | "cantidad">;

function isValidAmount(value: number | null | undefined): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function roundCurrency(value: number): number {
  return Number(value.toFixed(2));
}

export function mapProjectRevenue(
  project: ProjectBudget,
): ProjectRevenue {
  return {
    amount: isValidAmount(project.approved_budget)
      ? project.approved_budget
      : 0,
  };
}

export function mapMaterialConsumptionToProjectCost(
  consumption: MaterialCostInput,
): ProjectCost {
  const quantity = isValidAmount(consumption.cantidad)
    ? consumption.cantidad
    : 0;

  const unitCost = isValidAmount(consumption.precio_snapshot)
    ? consumption.precio_snapshot
    : 0;

  const totalCost = isValidAmount(consumption.importe_total)
    ? consumption.importe_total
    : roundCurrency(quantity * unitCost);

  return {
    category: "material",
    description: consumption.material_nombre_snapshot,
    quantity,
    unitCost,
    totalCost,
    sourceId: consumption.id,
    materialId: consumption.material_id,
  };
}

export function mapEmployeeWorkLogToProjectCost(
  workLog: LabourCostInput,
): ProjectCost | null {
  const cost = calculateWorkLogLabourCost(workLog);
  if (!cost) return null;

  return {
    category: "labor",
    description: "Mano de obra",
    quantity: cost.quantity,
    unitCost: cost.unitCost,
    totalCost: cost.totalCost,
    sourceId: workLog.id,
    employeeId: workLog.employee_id,
    pricingModel: cost.model,
  };
}

export function mapExpenseToProjectCost(
  expense: ExpenseCostInput,
): ProjectCost {
  const totalCost = isValidAmount(expense.importe)
    ? expense.importe
    : 0;

  const quantity =
    isValidAmount(expense.cantidad) && expense.cantidad > 0
      ? expense.cantidad
      : 1;

  const unitCost =
    quantity > 0
      ? roundCurrency(totalCost / quantity)
      : totalCost;

  return {
    category: "expense",
    description: expense.material,
    quantity,
    unitCost,
    totalCost,
    sourceId: expense.id,
    expenseId: expense.id,
  };
}

export function buildProjectFinancialData(
  project: ProjectBudget,
  materialConsumptions: MaterialCostInput[],
  workLogs: LabourCostInput[],
  expenses: ExpenseCostInput[],
): ProjectFinancialData {
  const materialCosts = materialConsumptions.map(
    mapMaterialConsumptionToProjectCost,
  );

  const laborCosts = [...workLogs].sort(compareLabourWorkLogs)
    .map(mapEmployeeWorkLogToProjectCost)
    .filter((cost): cost is ProjectCost => cost !== null);

  const expenseCosts = expenses.map(mapExpenseToProjectCost);

  const hasUncalculatedLaborCost = laborCosts.length !== workLogs.length;

  return {
    revenue: mapProjectRevenue(project),
    costs: [
      ...materialCosts,
      ...laborCosts,
      ...expenseCosts,
    ],
    hasUncalculatedLaborCost,
  };
}
