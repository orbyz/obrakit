export const expenseCategories = {
  transport: "Vehículos y transporte",
  rent: "Alquileres y locales",
  utilities: "Suministros",
  communications: "Comunicaciones",
  insurance: "Seguros",
  taxes: "Impuestos y tasas",
  social_security: "Seguridad Social",
  accounting: "Asesoría y gestoría",
  equipment: "Herramientas y equipos",
  software: "Software y suscripciones",
  marketing: "Marketing y publicidad",
  training: "Formación",
  travel: "Dietas y desplazamientos",
  banking: "Gastos bancarios",
  administration: "Personal administrativo",
  other: "Otros",
} as const;

export const paymentMethods = {
  cash: "Efectivo",
  card: "Tarjeta",
  transfer: "Transferencia",
  direct_debit: "Domiciliación",
  other: "Otro",
} as const;

export interface GeneralExpense {
  id: string;
  concept: string;
  amount: number;
  category: keyof typeof expenseCategories;
  expense_type: "fixed" | "variable";
  expense_date: string;
  supplier: string | null;
  due_date: string | null;
  payment_date: string | null;
  payment_method: keyof typeof paymentMethods | null;
  invoice_number: string | null;
  notes: string | null;
}

export function expenseStatus(expense: GeneralExpense, today: string) {
  if (expense.payment_date) return "paid";
  return expense.due_date && expense.due_date < today ? "overdue" : "pending";
}

export function businessDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value;

  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function summarizeGeneralExpenses(expenses: readonly Pick<GeneralExpense, "amount" | "payment_date" | "expense_type">[]) {
  return expenses.reduce((result, expense) => {
    const cents = Math.round(expense.amount * 100);
    result.total += cents;
    if (expense.payment_date) result.paid += cents;
    else result.unpaid += cents;
    if (expense.expense_type === "fixed") result.fixed += cents;
    return result;
  }, { total: 0, paid: 0, unpaid: 0, fixed: 0 });
}
