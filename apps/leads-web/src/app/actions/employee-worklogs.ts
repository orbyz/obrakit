"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentEmployeePricing } from "@/lib/employee-pricing";
import { getCalendarWeekEnd } from "@/lib/formatters/calendar-week";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";

import { requireActiveSubscription } from "@/lib/subscription/access";

import type {
  Employee,
  EmployeeAssignment,
  EmployeePricingModel,
  EmployeeWorkLog,
  EmployeeWorkLogProject,
  EmployeeWorkLogWithProject,
} from "@/types";

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface EmployeeWorkLogActionState {
  error: string | null;
  success: boolean;
}

// ─────────────────────────────────────────────────────────────
// Schemas
// ─────────────────────────────────────────────────────────────

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora no es válida");

const workLogTimeSchema = z.object({
  start_time: timeSchema,
  end_time: timeSchema,
  break_minutes: z.coerce
    .number()
    .int("El descanso debe ser un número entero")
    .min(0, "El descanso no puede ser negativo"),
  notes: z.string().optional(),
});

const employeeWorkLogSchema = workLogTimeSchema.extend({
  assignment_id: z.string().uuid("La asignación no es válida"),
  work_date: z.string().date("La fecha no es válida"),
});

const employeeWorkWeekSchema = workLogTimeSchema.extend({
  assignment_id: z.string().uuid("La asignación no es válida"),
  week_start: z.string().date("La semana no es válida"),
  work_dates: z
    .array(z.string().date("Una fecha seleccionada no es válida"))
    .min(1, "Selecciona al menos un día trabajado"),
});

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function revalidateWorkLogPaths(employeeId: string, projectId: string) {
  revalidatePath(`/empleados/${employeeId}`);
  revalidatePath("/obras");
  revalidatePath(`/obras/${projectId}`);
  revalidatePath("/dashboard");
  revalidatePath("/rentabilidad");
}

function getField(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "");
}

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}



function calculateWorkedMinutes(
  startTime: string,
  endTime: string,
  breakMinutes: number,
): { error: string | null; workedMinutes: number | null } {
  const durationMinutes =
    timeToMinutes(endTime) - timeToMinutes(startTime);

  if (durationMinutes <= 0) {
    return {
      error: "La hora de fin debe ser posterior a la hora de inicio.",
      workedMinutes: null,
    };
  }

  if (breakMinutes >= durationMinutes) {
    return {
      error: "El descanso debe ser menor que la duración de la jornada.",
      workedMinutes: null,
    };
  }

  const workedMinutes = durationMinutes - breakMinutes;

  if (workedMinutes <= 0) {
    return {
      error: "La duración trabajada debe ser mayor que cero.",
      workedMinutes: null,
    };
  }

  return {
    error: null,
    workedMinutes,
  };
}

async function getMyTenantId(): Promise<string | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .eq("user_id", user.id)
    .single();

  return data?.tenant_id ?? null;
}

async function getEmployeePricingSnapshotForTenant(
  tenantId: string,
  employeeId: string,
): Promise<{
  error: string | null;
  snapshot: { model: EmployeePricingModel; value: number } | null;
}> {
  const supabase = await createClient();
  const { data: employeeData, error: employeeError } = await supabase
    .from("employees")
    .select(
      "coste_hora, pricing_model, hourly_rate, daily_rate, monthly_salary, fixed_rate",
    )
    .eq("id", employeeId)
    .eq("tenant_id", tenantId)
    .single();

  if (employeeError || !employeeData) {
    return { error: "No se encontró el empleado", snapshot: null };
  }

  const snapshot = getCurrentEmployeePricing(
    employeeData as Pick<
      Employee,
      | "coste_hora"
      | "daily_rate"
      | "fixed_rate"
      | "hourly_rate"
      | "monthly_salary"
      | "pricing_model"
    >,
  );

  if (!snapshot) {
    return {
      error: "El empleado no tiene una tarifa válida configurada.",
      snapshot: null,
    };
  }

  return { error: null, snapshot };
}

// ─────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────


export async function getEmployeeWorkLogs(
  tenantId: string,
  employeeId: string,
  weekStart: string,
  projectId?: string,
): Promise<{ workLogs: EmployeeWorkLogWithProject[]; projects: EmployeeWorkLogProject[] }> {
  const supabase = await createClient();
  const weekEnd = getCalendarWeekEnd(weekStart);
  const [workLogs, projects] = await Promise.all([
    collectById<EmployeeWorkLogWithProject>((afterId) => {
      let query = supabase.from("employee_worklogs")
        .select("*, project:projects(name)")
        .eq("tenant_id", tenantId)
        .eq("project.tenant_id", tenantId)
        .eq("employee_id", employeeId)
        .gte("work_date", weekStart)
        .lte("work_date", weekEnd)
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (projectId) query = query.eq("project_id", projectId);
      if (afterId) query = query.gt("id", afterId);
      return query.overrideTypes<EmployeeWorkLogWithProject[], { merge: false }>();
    }),
    collectById<EmployeeWorkLogProject>((afterId) => {
      let query = supabase.from("projects")
        .select("id, name, employee_worklogs!inner()")
        .eq("tenant_id", tenantId)
        .eq("employee_worklogs.tenant_id", tenantId)
        .eq("employee_worklogs.employee_id", employeeId)
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query;
    }),
  ]);

  workLogs.sort(compareWorkLogs);
  projects.sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { workLogs, projects };
}

function compareWorkLogs(a: EmployeeWorkLog, b: EmployeeWorkLog) {
  return b.work_date.localeCompare(a.work_date) ||
    b.start_time.localeCompare(a.start_time) ||
    a.id.localeCompare(b.id);
}

export async function getEmployeeWorkLogsByProject(
  tenantId: string,
  projectId: string,
): Promise<EmployeeWorkLog[]> {
  const supabase = await createClient();
  const workLogs = await collectById<EmployeeWorkLog>((afterId) => {
    let query = supabase.from("employee_worklogs")
      .select("*")
      .eq("project_id", projectId)
      .eq("tenant_id", tenantId)
      .order("id", { ascending: true })
      .limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<EmployeeWorkLog[], { merge: false }>();
  });

  return workLogs.sort(compareWorkLogs);
}

// ─────────────────────────────────────────────────────────────
// Create
// ─────────────────────────────────────────────────────────────

export async function createEmployeeWorkLogAction(
  _prevState: EmployeeWorkLogActionState,
  formData: FormData,
): Promise<EmployeeWorkLogActionState> {
  const parsed = employeeWorkLogSchema.safeParse({
    assignment_id: getField(formData, "assignment_id"),
    work_date: getField(formData, "work_date"),
    start_time: getField(formData, "start_time"),
    end_time: getField(formData, "end_time"),
    break_minutes: getField(formData, "break_minutes"),
    notes: getField(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      success: false,
    };
  }

  const { error: durationError, workedMinutes } =
    calculateWorkedMinutes(
      parsed.data.start_time,
      parsed.data.end_time,
      parsed.data.break_minutes,
    );

  if (durationError || workedMinutes === null) {
    return {
      error: durationError,
      success: false,
    };
  }

  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return {
      error: "No se encontró el negocio asociado",
      success: false,
    };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }


  const admin = createAdminClient();

  const supabase = await createClient();
  const { data: assignmentData, error: assignmentError } =
    await supabase
      .from("employee_assignments")
      .select("employee_id, project_id, status, project:projects!inner(id)")
      .eq("id", parsed.data.assignment_id)
      .eq("tenant_id", tenantId)
      .eq("project.tenant_id", tenantId)
      .single();

  if (assignmentError || !assignmentData) {
    return {
      error: "No se encontró la asignación",
      success: false,
    };
  }

  const assignment = assignmentData as Pick<
    EmployeeAssignment,
    "employee_id" | "project_id" | "status"
  >;

  if (assignment.status !== "active") {
    return {
      error:
        "Solo se pueden registrar jornadas en asignaciones activas.",
      success: false,
    };
  }

  const { error: pricingError, snapshot: pricingSnapshot } =
    await getEmployeePricingSnapshotForTenant(tenantId, assignment.employee_id);

  if (pricingError || !pricingSnapshot) {
    return {
      error: pricingError,
      success: false,
    };
  }

  const { data: duplicateWorkLogs, error: duplicateError } =
    await admin
      .from("employee_worklogs")
      .select("id")
      .eq("assignment_id", parsed.data.assignment_id)
      .eq("tenant_id", tenantId)
      .eq("work_date", parsed.data.work_date)
      .limit(1);

  if (duplicateError) {
    return {
      error: "Error al comprobar jornadas duplicadas",
      success: false,
    };
  }

  if (duplicateWorkLogs && duplicateWorkLogs.length > 0) {
    return {
      error:
        "Ya existe una jornada para esta asignación en la fecha indicada.",
      success: false,
    };
  }

  const { error } = await admin
    .from("employee_worklogs")
    .insert({
      tenant_id: tenantId,
      assignment_id: parsed.data.assignment_id,
      employee_id: assignment.employee_id,
      project_id: assignment.project_id,
      work_date: parsed.data.work_date,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      break_minutes: parsed.data.break_minutes,
      worked_minutes: workedMinutes,
      pricing_model_snapshot: pricingSnapshot.model,
      pricing_value_snapshot: pricingSnapshot.value,
      notes: parsed.data.notes || null,
    });

  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe una jornada para esta asignación en la fecha indicada." : "No se pudo registrar la jornada.",
      success: false,
    };
  }

  revalidateWorkLogPaths(assignment.employee_id, assignment.project_id);

  return {
    error: null,
    success: true,
  };
}

export async function createEmployeeWorkWeekAction(
  _prevState: EmployeeWorkLogActionState,
  formData: FormData,
): Promise<EmployeeWorkLogActionState> {
  const parsed = employeeWorkWeekSchema.safeParse({
    assignment_id: getField(formData, "assignment_id"),
    week_start: getField(formData, "week_start"),
    work_dates: formData.getAll("work_dates"),
    start_time: getField(formData, "start_time"),
    end_time: getField(formData, "end_time"),
    break_minutes: getField(formData, "break_minutes"),
    notes: getField(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      success: false,
    };
  }

  const { error: durationError, workedMinutes } = calculateWorkedMinutes(
    parsed.data.start_time,
    parsed.data.end_time,
    parsed.data.break_minutes,
  );

  if (durationError || workedMinutes === null) {
    return {
      error: durationError,
      success: false,
    };
  }

  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return {
      error: "No se encontró el negocio asociado",
      success: false,
    };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }


  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: assignmentData, error: assignmentError } = await supabase
    .from("employee_assignments")
    .select("employee_id, project_id, status, start_date, end_date, project:projects!inner(id)")
    .eq("id", parsed.data.assignment_id)
    .eq("tenant_id", tenantId)
    .eq("project.tenant_id", tenantId)
    .single();

  if (assignmentError || !assignmentData) {
    return {
      error: "No se encontró la asignación",
      success: false,
    };
  }

  const assignment = assignmentData as Pick<
    EmployeeAssignment,
    "employee_id" | "project_id" | "status" | "start_date" | "end_date"
  >;

  if (assignment.status !== "active") {
    return {
      error: "Solo se pueden registrar jornadas en asignaciones activas.",
      success: false,
    };
  }

  const weekEnd = getCalendarWeekEnd(parsed.data.week_start);
  const selectedDates = Array.from(new Set(parsed.data.work_dates)).sort();
  const assignmentEndDate = assignment.end_date ?? "9999-12-31";
  const outsideWeek = selectedDates.some(
    (date) => date < parsed.data.week_start || date > weekEnd,
  );
  const outsideAssignment = selectedDates.some(
    (date) => date < assignment.start_date || date > assignmentEndDate,
  );

  if (outsideWeek) {
    return {
      error: "Solo puedes confirmar días dentro de la semana seleccionada.",
      success: false,
    };
  }

  if (outsideAssignment) {
    return {
      error: "Las jornadas deben estar dentro del periodo de la asignación.",
      success: false,
    };
  }

  const { error: pricingError, snapshot: pricingSnapshot } =
    await getEmployeePricingSnapshotForTenant(tenantId, assignment.employee_id);

  if (pricingError || !pricingSnapshot) {
    return {
      error: pricingError,
      success: false,
    };
  }

  let existingDates: { id: string; work_date: string }[];
  try {
    existingDates = await collectById((afterId) => {
      let query = admin.from("employee_worklogs")
        .select("id, work_date")
        .eq("assignment_id", parsed.data.assignment_id)
        .eq("tenant_id", tenantId)
        .in("work_date", selectedDates)
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query;
    });
  } catch (error) {
    console.error("Could not check existing work dates", error);
    return { error: "Error al comprobar jornadas duplicadas", success: false };
  }

  const duplicateDates = new Set(existingDates.map(({ work_date }) => work_date));
  const datesToCreate = selectedDates.filter((date) => !duplicateDates.has(date));

  if (datesToCreate.length === 0) {
    return {
      error: "La semana seleccionada ya tenía todas esas jornadas registradas.",
      success: false,
    };
  }

  const { error } = await admin.from("employee_worklogs").insert(
    datesToCreate.map((workDate) => ({
      tenant_id: tenantId,
      assignment_id: parsed.data.assignment_id,
      employee_id: assignment.employee_id,
      project_id: assignment.project_id,
      work_date: workDate,
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      break_minutes: parsed.data.break_minutes,
      worked_minutes: workedMinutes,
      pricing_model_snapshot: pricingSnapshot.model,
      pricing_value_snapshot: pricingSnapshot.value,
      notes: parsed.data.notes || null,
    })),
  );

  if (error) {
    return {
      error: error.code === "23505" ? "Alguna de las jornadas ya está registrada. Revisa las fechas seleccionadas." : "No se pudieron registrar las jornadas.",
      success: false,
    };
  }

  revalidateWorkLogPaths(assignment.employee_id, assignment.project_id);

  return {
    error: null,
    success: true,
  };
}

// ─────────────────────────────────────────────────────────────
// Update
// ─────────────────────────────────────────────────────────────

export async function updateEmployeeWorkLogAction(
  id: string,
  _prevState: EmployeeWorkLogActionState,
  formData: FormData,
): Promise<EmployeeWorkLogActionState> {
  if (!z.uuid().safeParse(id).success) return { error: "La jornada no es válida.", success: false };

  const parsed = workLogTimeSchema.safeParse({
    start_time: getField(formData, "start_time"),
    end_time: getField(formData, "end_time"),
    break_minutes: getField(formData, "break_minutes"),
    notes: getField(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      success: false,
    };
  }

  const rate = getField(formData, "correct_rate") === "yes"
    ? z.object({
      model: z.enum(["hourly", "daily"], "Selecciona un modelo de tarifa."),
      amount: z.string().trim()
        .regex(/^\d{1,10}(?:[.,]\d{1,2})?$/, "Introduce un importe válido con hasta dos decimales.")
        .transform((value) => Number(value.replace(",", "."))),
      version: z.iso.datetime({ offset: true }),
    }).safeParse({
      model: getField(formData, "agreed_rate_model"),
      amount: getField(formData, "agreed_rate_amount"),
      version: getField(formData, "worklog_version"),
    })
    : null;
  if (rate && !rate.success) return { error: rate.error.issues[0].message, success: false };

  const { error: durationError, workedMinutes } =
    calculateWorkedMinutes(
      parsed.data.start_time,
      parsed.data.end_time,
      parsed.data.break_minutes,
    );

  if (durationError || workedMinutes === null) {
    return {
      error: durationError,
      success: false,
    };
  }

  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return {
      error: "No se encontró el negocio asociado",
      success: false,
    };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }

  const admin = createAdminClient();

  let query = admin
    .from("employee_worklogs")
    .update({
      start_time: parsed.data.start_time,
      end_time: parsed.data.end_time,
      break_minutes: parsed.data.break_minutes,
      worked_minutes: workedMinutes,
      notes: parsed.data.notes || null,
      updated_at: new Date().toISOString(),
      ...(rate?.success && {
        pricing_model_snapshot: rate.data.model,
        pricing_value_snapshot: rate.data.amount,
      }),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);
  if (rate?.success) query = query.eq("updated_at", rate.data.version);
  const { data: workLog, error } = await query.select("employee_id, project_id").maybeSingle();

  if (error) {
    return {
      error: "Error al actualizar la jornada",
      success: false,
    };
  }

  if (!workLog) return {
    error: rate?.success
      ? "La jornada cambió o ya no está disponible. Vuelve a abrirla antes de corregir la tarifa."
      : "No se encontró la jornada",
    success: false,
  };

  revalidateWorkLogPaths(workLog.employee_id, workLog.project_id);
  return {
    error: null,
    success: true,
  };
}

// ─────────────────────────────────────────────────────────────
// Delete
// ─────────────────────────────────────────────────────────────

export async function deleteEmployeeWorkLogAction(
  id: string,
): Promise<EmployeeWorkLogActionState> {
  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return {
      error: "No se encontró el negocio asociado",
      success: false,
    };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }

  const admin = createAdminClient();

  const { data: workLog, error } = await admin
    .from("employee_worklogs")
    .delete()
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .select("employee_id, project_id")
    .maybeSingle();

  if (error) {
    return {
      error: error.code === "23503" ? "Esta jornada tiene pagos asociados y no se puede eliminar." : "Error al eliminar la jornada",
      success: false,
    };
  }

  if (!workLog) return { error: "No se encontró la jornada", success: false };

  revalidateWorkLogPaths(workLog.employee_id, workLog.project_id);

  return {
    error: null,
    success: true,
  };
}
