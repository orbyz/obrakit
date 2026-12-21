export interface EmployeePaymentBalance {
  id: string;
  work_date: string;
  project_name: string | null;
  rate_model: string | null;
  rate_value: number | null;
  cost_cents: number | null;
  paid_cents: number;
}

export interface EmployeePaymentRecord {
  id: string;
  paid_on: string;
  amount_cents: number;
  payment_method: string;
  reference: string;
  notes: string;
  allocations: { amount_cents: number; worklog: { work_date: string } | null }[];
}

export function parsePaymentCents(amount: string) {
  const match = amount.trim().match(/^(\d{1,10})(?:[.,](\d{1,2}))?$/);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : 0;
}

export function getPaymentPlan(rows: EmployeePaymentBalance[], amount: number) {
  const plan: { id: string; cents: number }[] = [];
  let remaining = amount;
  for (const row of rows) {
    if (remaining <= 0) break;
    const cents = Math.min(remaining, (row.cost_cents ?? 0) - row.paid_cents);
    if (cents <= 0) continue;
    plan.push({ id: row.id, cents });
    remaining -= cents;
  }
  return { plan, remaining };
}
