import { createClient } from "@/lib/supabase/server";
import type { GeneralExpense } from "./model";

const expenseColumns = "id, concept, amount, category, expense_type, expense_date, supplier, due_date, payment_date, payment_method, invoice_number, notes";

type ExpenseRole = "owner" | "admin" | "viewer";

export async function getGeneralExpenseAccess() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;

  const { data, error } = await client.from("tenant_members")
    .select("tenant_id, role")
    .eq("user_id", user.id)
    .maybeSingle<{ tenant_id: string; role: ExpenseRole }>();
  if (error || !data || !["owner", "admin", "viewer"].includes(data.role)) return null;

  return { tenantId: data.tenant_id, canEdit: data.role === "owner" || data.role === "admin" };
}

export async function listGeneralExpenses(tenantId: string, month: string) {
  const client = await createClient();
  const expenses: GeneralExpense[] = [];
  const pageSize = 500;
  const [year, selectedMonth] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, selectedMonth, 0)).getUTCDate();

  let cursor: Pick<GeneralExpense, "expense_date" | "id"> | undefined;
  while (true) {
    let query = client
      .from("general_expenses")
      .select(expenseColumns)
      .eq("tenant_id", tenantId)
      .gte("expense_date", `${month}-01`)
      .lte("expense_date", `${month}-${lastDay}`)
      .order("expense_date", { ascending: false })
      .order("id", { ascending: false })
      .limit(pageSize);
    if (cursor) {
      query = query.or(`expense_date.lt.${cursor.expense_date},and(expense_date.eq.${cursor.expense_date},id.lt.${cursor.id})`);
    }
    const { data, error } = await query.overrideTypes<GeneralExpense[], { merge: false }>();

    if (error || !data) {
      const needsMigration = error && ["42P01", "PGRST205"].includes(error.code);
      return {
        expenses: [],
        error: needsMigration
          ? "Gastos generales todavía no está habilitado en este entorno."
          : "No se pudieron cargar los gastos generales.",
      };
    }
    expenses.push(...data);
    if (data.length < pageSize) return { expenses, error: null };
    cursor = data.at(-1);
  }
}

type ExpenseData = Omit<GeneralExpense, "id" | "amount"> & { amount: string };

export async function saveGeneralExpense(
  tenantId: string,
  id: string,
  isNew: boolean,
  expense: ExpenseData,
) {
  const client = await createClient();
  const table = client.from("general_expenses");
  const mutation = isNew
    ? table.insert({ ...expense, id, tenant_id: tenantId })
    : table.update(expense).eq("id", id).eq("tenant_id", tenantId);

  const { data, error } = await mutation.select("id").single();
  if (isNew && error?.code === "23505") {
    const { data: stored } = await table.select(expenseColumns)
      .eq("id", id).eq("tenant_id", tenantId).maybeSingle<GeneralExpense>();
    return stored !== null && Object.entries(expense).every(([key, value]) => {
      const field = key as keyof ExpenseData;
      return field === "amount" ? Number(stored.amount) === Number(value) : stored[field] === value;
    });
  }
  return !error && Boolean(data);
}

export async function deleteGeneralExpense(tenantId: string, id: string) {
  const client = await createClient();
  const { data, error } = await client
    .from("general_expenses")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select("id")
    .single();

  return !error && Boolean(data);
}
