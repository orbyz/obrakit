"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  expenseCategories,
  paymentMethods,
} from "@/lib/general-expenses/model";
import {
  deleteGeneralExpense,
  getGeneralExpenseAccess,
  saveGeneralExpense,
} from "@/lib/general-expenses/repository";
import { requireActiveSubscription } from "@/lib/subscription/access";

const optionalText = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit)
    .transform((value) => value || null);
const date = z.iso.date("Introduce una fecha válida.");
const optionalDate = z
  .union([date, z.literal("")])
  .transform((value) => value || null);
const schema = z.object({
  concept: z.string().trim().min(1, "Introduce el concepto.").max(150),
  amount: z
    .string()
    .trim()
    .regex(
      /^\d{1,10}(?:[.,]\d{1,2})?$/,
      "Introduce un importe con hasta dos decimales.",
    )
    .transform((value) => value.replace(",", "."))
    .refine(
      (value) => Number(value) > 0,
      "El importe debe ser mayor que cero.",
    ),
  category: z.enum(
    Object.keys(expenseCategories) as (keyof typeof expenseCategories)[],
    "Selecciona una categoría.",
  ),
  expense_type: z.enum(["fixed", "variable"]),
  expense_date: date,
  supplier: optionalText(150),
  due_date: optionalDate,
  payment_date: optionalDate,
  payment_method: z
    .union([
      z.enum(Object.keys(paymentMethods) as (keyof typeof paymentMethods)[]),
      z.literal(""),
    ])
    .transform((value) => value || null),
  invoice_number: optionalText(80),
  notes: optionalText(1000),
});

export async function saveGeneralExpenseAction(
  id: string,
  isNew: boolean,
  form: FormData,
) {
  if (!z.uuid().safeParse(id).success || typeof isNew !== "boolean")
    return "El gasto no es válido.";

  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0].message;

  const member = await getGeneralExpenseAccess();
  if (!member?.canEdit) return "No tienes permiso para modificar gastos generales.";

  const access = await requireActiveSubscription();
  if (!access.allowed) return access.error ?? "La suscripción no está activa.";

  if (
    !(await saveGeneralExpense(member.tenantId, id, isNew, {
      ...parsed.data,
      payment_method: parsed.data.payment_date
        ? parsed.data.payment_method
        : null,
    }))
  ) {
    return "No se pudo guardar el gasto. Comprueba que sigue disponible.";
  }

  revalidatePath("/gastos-generales");
  return null;
}

export async function deleteGeneralExpenseAction(id: string) {
  if (!z.uuid().safeParse(id).success) return "El gasto no es válido.";

  const member = await getGeneralExpenseAccess();
  if (!member?.canEdit) return "No tienes permiso para modificar gastos generales.";

  const access = await requireActiveSubscription();
  if (!access.allowed) return access.error ?? "La suscripción no está activa.";

  if (!(await deleteGeneralExpense(member.tenantId, id)))
    return "No se pudo eliminar el gasto.";

  revalidatePath("/gastos-generales");
  return null;
}
