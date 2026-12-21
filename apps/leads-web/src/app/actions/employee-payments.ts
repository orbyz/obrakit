"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { EmployeePaymentBalance, EmployeePaymentRecord } from "@/lib/employee-payments";
import { parsePaymentCents } from "@/lib/employee-payments";
import { paymentMethods } from "@/lib/general-expenses/model";
import { createAdminClient } from "@/lib/supabase/admin";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";

async function getPaymentAccess() {
  const client = await createClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  const { data } = await client.from("tenant_members").select("tenant_id, role").eq("user_id", user.id).maybeSingle();
  if (!data || !["owner", "admin", "viewer"].includes(data.role)) return null;
  return { client, tenantId: data.tenant_id as string, actorId: user.id, canEdit: data.role !== "viewer" };
}

export async function getEmployeePayments(employeeId: string, from: string, to: string) {
  const access = await getPaymentAccess();
  if (!access || !z.uuid().safeParse(employeeId).success || !z.iso.date().safeParse(from).success || !z.iso.date().safeParse(to).success || from > to) return null;
  const { client, tenantId, canEdit } = access;

  try {
    const [balances, history] = await Promise.all([
      collectById<EmployeePaymentBalance>((afterId) => {
        let query = client.from("employee_worklog_payment_balances")
          .select("id, work_date, project_name, rate_model, rate_value, cost_cents, paid_cents")
          .eq("tenant_id", tenantId).eq("employee_id", employeeId)
          .gte("work_date", from).lte("work_date", to).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<EmployeePaymentBalance[], { merge: false }>();
      }),
      collectById<EmployeePaymentRecord>((afterId) => {
        let query = client.from("employee_payments")
          .select("id, paid_on, amount_cents, payment_method, reference, notes, allocations:employee_payment_allocations(amount_cents, worklog:employee_worklogs(work_date))")
          .eq("tenant_id", tenantId).eq("employee_id", employeeId)
          .gte("paid_on", from).lte("paid_on", to).order("id").limit(idPageSize);
        if (afterId) query = query.gt("id", afterId);
        return query.overrideTypes<EmployeePaymentRecord[], { merge: false }>();
      }),
    ]);
    return {
      balances: balances.sort((a, b) => a.work_date.localeCompare(b.work_date) || a.id.localeCompare(b.id)),
      history: history.sort((a, b) => b.paid_on.localeCompare(a.paid_on) || a.id.localeCompare(b.id)),
      canEdit,
    };
  } catch (error) {
    console.error("Could not load employee payments", error);
    return null;
  }
}

const paymentSchema = z.object({
  id: z.uuid(),
  employeeId: z.uuid(),
  paidOn: z.iso.date(),
  amount: z.string().max(13).transform(parsePaymentCents).refine((value) => value > 0, "Introduce un importe mayor que cero."),
  method: z.enum(Object.keys(paymentMethods) as (keyof typeof paymentMethods)[]),
  reference: z.string().trim().max(150),
  notes: z.string().trim().max(1000),
  selected: z.array(z.uuid()).min(1),
  plan: z.array(z.object({ id: z.uuid(), cents: z.number().int().positive() })).min(1),
});

export async function recordEmployeePayment(input: unknown) {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "Revisa los datos del pago.";
  const access = await getPaymentAccess();
  if (!access?.canEdit) return "No tienes permiso para registrar pagos.";
  const { data } = parsed;
  const { error } = await createAdminClient().rpc("record_employee_payment", {
    p_id: data.id, p_tenant: access.tenantId, p_actor: access.actorId, p_employee: data.employeeId,
    p_paid_on: data.paidOn, p_amount_cents: data.amount, p_method: data.method, p_reference: data.reference,
    p_notes: data.notes, p_selected: data.selected, p_plan: data.plan,
  });
  if (error?.code === "P7201") return "El saldo o el reparto ha cambiado. Cierra el panel y vuelve a cargar la ficha.";
  if (error?.code === "42501") return "No se pudo confirmar el acceso o la suscripción para este pago.";
  if (error) return "No se pudo registrar el pago. Revisa los datos y vuelve a intentarlo.";

  revalidatePath(`/empleados/${data.employeeId}`);
  return null;
}
