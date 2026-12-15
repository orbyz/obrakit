"use server";

import { calculateWorkLogLabourCost, compareLabourWorkLogs } from "@/lib/labour-cost";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";
import type {
  EmployeePricingModel,
  LabourCostSummary,
  LabourCostWorkLog,
} from "@/types";

interface LabourCostWorkLogRow {
  id: string;
  work_date: string;
  worked_minutes: number;
  pricing_model_snapshot: EmployeePricingModel | null;
  pricing_value_snapshot: number | null;

  project: {
    id: string;
    name: string;
  } | null;
}

function hasValidWorkedMinutes(workedMinutes: unknown): workedMinutes is number {
  return (
    typeof workedMinutes === "number" &&
    Number.isFinite(workedMinutes) &&
    workedMinutes > 0
  );
}


export async function getEmployeeLabourCost(
  tenantId: string,
  employeeId: string,
): Promise<LabourCostSummary | null> {
  const supabase = await createClient();
  let workLogData: LabourCostWorkLogRow[];
  try {
    workLogData = await collectById<LabourCostWorkLogRow>((afterId) => {
      let query = supabase.from("employee_worklogs")
        .select("id, work_date, worked_minutes, pricing_model_snapshot, pricing_value_snapshot, project:projects(id, name)")
        .eq("tenant_id", tenantId)
        .eq("employee_id", employeeId)
        .eq("project.tenant_id", tenantId)
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query.overrideTypes<LabourCostWorkLogRow[], { merge: false }>();
    });
  } catch (error) {
    console.error("Could not load complete employee labour costs", error);
    return null;
  }

  workLogData.sort(compareLabourWorkLogs);
  const worklogs = workLogData
    .filter((workLog) => hasValidWorkedMinutes(workLog.worked_minutes))
    .map<LabourCostWorkLog>((workLog) => {
      const horas = workLog.worked_minutes / 60;
      const coste = calculateWorkLogLabourCost(workLog)?.totalCost ?? null;

      return {
        id: workLog.id,
        fecha: workLog.work_date,
        horas,
        worked_minutes: workLog.worked_minutes,
        coste,
        pricing_model: workLog.pricing_model_snapshot,
        obra: workLog.project
          ? {
              id: workLog.project.id,
              nombre: workLog.project.name,
            }
          : null,
      };
    });
  const totalMinutes = worklogs.reduce(
    (total, workLog) => total + workLog.worked_minutes,
    0,
  );
  const hasUncalculatedCost = worklogs.some((workLog) => workLog.coste === null);

  return {
    total_minutes: totalMinutes,
    total_hours: totalMinutes / 60,
    total_cost: hasUncalculatedCost
      ? null
      : worklogs.reduce((total, workLog) => total + (workLog.coste ?? 0), 0),
    worklogs,
  };
}
