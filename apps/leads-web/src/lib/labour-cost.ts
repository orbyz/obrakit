import type { EmployeeWorkLog } from "@/types";

type LabourCostInput = Pick<EmployeeWorkLog, "worked_minutes" | "pricing_model_snapshot" | "pricing_value_snapshot">;

export function compareLabourWorkLogs(
  a: Pick<EmployeeWorkLog, "id" | "work_date">,
  b: Pick<EmployeeWorkLog, "id" | "work_date">,
) {
  return b.work_date.localeCompare(a.work_date) || a.id.localeCompare(b.id);
}

export function calculateWorkLogLabourCost(workLog: LabourCostInput) {
  const { worked_minutes, pricing_model_snapshot: model, pricing_value_snapshot: unitCost } = workLog;
  if (!Number.isFinite(worked_minutes) || worked_minutes <= 0 ||
      typeof unitCost !== "number" || !Number.isFinite(unitCost) || unitCost < 0 ||
      (model !== "hourly" && model !== "daily")) {
    return null;
  }

  const quantity = model === "hourly" ? worked_minutes / 60 : 1;
  return { model, quantity, unitCost, totalCost: quantity * unitCost };
}
