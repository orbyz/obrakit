import { GeneralExpensesClient } from "@/components/general-expenses/GeneralExpensesClient";
import { businessDate } from "@/lib/general-expenses/model";
import { getGeneralExpenseAccess, listGeneralExpenses } from "@/lib/general-expenses/repository";

export default async function GeneralExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const { mes } = await searchParams;
  const today = businessDate();
  const month =
    typeof mes === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)
      ? mes
      : today.slice(0, 7);
  const access = await getGeneralExpenseAccess();
  const { expenses, error } = access
    ? await listGeneralExpenses(access.tenantId, month)
    : { expenses: [], error: "No se encontró la empresa asociada." };

  return (
    <div className="mx-auto max-w-6xl">
      <GeneralExpensesClient
        expenses={expenses}
        error={error}
        month={month}
        today={today}
        canEdit={access?.canEdit ?? false}
      />
    </div>
  );
}
