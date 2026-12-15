import type { Employee, EmployeePricingModel } from "@/types";

export function getCurrentEmployeePricing(
  employee: Pick<Employee, "pricing_model" | "hourly_rate" | "coste_hora" | "daily_rate" | "monthly_salary" | "fixed_rate">,
): { model: EmployeePricingModel; value: number } | null {
  const model = employee.pricing_model ?? "hourly";
  const value = {
    hourly: employee.hourly_rate ?? employee.coste_hora,
    daily: employee.daily_rate,
    monthly: employee.monthly_salary,
    fixed: employee.fixed_rate,
  }[model];

  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? { model, value }
    : null;
}
