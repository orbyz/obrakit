"use server";

// ─────────────────────────────────────────────────────────────
// Imports
// ─────────────────────────────────────────────────────────────

import { getCurrentEmployeeProjectCount } from "./employee-assignments";
import { employeeContactFields, employeeFormSchema, type EmployeeFormField } from "@/lib/employee-form-schema";
import { buildEmployeeDirectory, type DirectoryEmployee } from "@/lib/employee-directory";
import { getCalendarWeekEnd, getCurrentCalendarWeekStart } from "@/lib/formatters/calendar-week";
import { getCurrentTenantId } from "@/lib/tenant/context";
import { createClient } from "@/lib/supabase/server";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import type {
  Employee,
  EmployeePricingModel,
  EstadoEmpleado,
} from "@/types";

import { requireActiveSubscription } from "@/lib/subscription/access";


// ─────────────────────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────────────────────

export interface EmployeeActionState {
  error: string | null;
  success: boolean;
  field?: EmployeeFormField;
}

// ─────────────────────────────────────────────────────────────
// Schemas
// ─────────────────────────────────────────────────────────────



function getPricingValues(
  pricingModel: EmployeePricingModel,
  rates: {
    hourly_rate: number | null;
    daily_rate: number | null;
    monthly_salary: number | null;
    fixed_rate: number | null;
  },
) {
  return {
    pricing_model: pricingModel,
    hourly_rate: pricingModel === "hourly" ? rates.hourly_rate : null,
    daily_rate: pricingModel === "daily" ? rates.daily_rate : null,
    monthly_salary:
      pricingModel === "monthly" ? rates.monthly_salary : null,
    fixed_rate: pricingModel === "fixed" ? rates.fixed_rate : null,
  };
}

function invalidEmployeeForm(issue: { message: string; path: PropertyKey[] }): EmployeeActionState {
  const field = issue.path[0];
  return {
    error: issue.message,
    success: false,
    field: typeof field === "string" && Object.hasOwn(employeeFormSchema.shape, field) ? field as EmployeeFormField : undefined,
  };
}


// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
//

async function getEmployeeWriteContext() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .eq("user_id", user.id)
    .single();

  return data?.tenant_id ? { actorId: user.id, tenantId: data.tenant_id as string } : null;
}

async function writeEmployee(
  operation: "create" | "edit" | "status",
  employeeId: string | null,
  values: Record<string, string | number | null>,
  fallback: string,
): Promise<EmployeeActionState> {
  if (employeeId !== null && !z.string().uuid().safeParse(employeeId).success) {
    return { error: "No se encontró el empleado o no tienes acceso.", success: false };
  }
  const context = await getEmployeeWriteContext();
  if (!context) return { error: "No se encontró el negocio asociado", success: false };

  const { data: id, error } = await createAdminClient().rpc("write_employee", {
    p_actor: context.actorId,
    p_tenant: context.tenantId,
    p_operation: operation,
    p_employee: employeeId,
    p_data: values,
  });
  if (error || typeof id !== "string") {
    const messages: Record<string, string> = {
      P7101: "No se encontró el empleado o no tienes acceso.",
      P7102: "Tu período de prueba ha terminado. Activa una suscripción para continuar.",
      P7103: "Has alcanzado el límite de empleados activos de tu plan.",
      P7104: "No se pudo comprobar el cupo. Vuelve a intentarlo.",
      P7105: "Los datos del empleado no son válidos.",
      "40001": "Hubo una actualización simultánea. Vuelve a intentarlo.",
      "40P01": "Hubo una actualización simultánea. Vuelve a intentarlo.",
    };
    return { error: (error && messages[error.code]) || fallback, success: false };
  }
  if (operation === "create") revalidatePath("/empleados");
  else revalidateEmployeeDirectoryPaths(id, operation === "status");
  return { error: null, success: true };
}

// ─────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────

export async function getEmployeeDirectory() {
  const tenantId = await getCurrentTenantId();
  if (!tenantId) throw new Error("Could not resolve employee directory tenant");

  const supabase = await createClient();
  const weekStart = getCurrentCalendarWeekStart();
  const weekEnd = getCalendarWeekEnd(weekStart);
  const [employees, assignments, workLogs] = await Promise.all([
    collectById<DirectoryEmployee>((afterId) => {
      let query = supabase.from("employees")
        .select("id, nombre, apellidos, especialidad, estado, tipo_contrato, pricing_model, hourly_rate, daily_rate, monthly_salary, fixed_rate, coste_hora")
        .eq("tenant_id", tenantId).order("id", { ascending: true }).limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query.overrideTypes<DirectoryEmployee[], { merge: false }>();
    }),
    collectById<{ id: string; employee_id: string; project_id: string; project: { name: string } | null }>((afterId) => {
      let query = supabase.from("employee_assignments")
        .select("id, employee_id, project_id, project:projects(name)")
        .eq("tenant_id", tenantId).eq("project.tenant_id", tenantId)
        .in("status", ["active", "paused"]).order("id", { ascending: true }).limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query.overrideTypes<Array<{ id: string; employee_id: string; project_id: string; project: { name: string } | null }>, { merge: false }>();
    }),
    collectById<{ id: string; employee_id: string; worked_minutes: number }>((afterId) => {
      let query = supabase.from("employee_worklogs")
        .select("id, employee_id, worked_minutes").eq("tenant_id", tenantId)
        .gte("work_date", weekStart).lte("work_date", weekEnd)
        .order("id", { ascending: true }).limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query;
    }),
  ]);
  return buildEmployeeDirectory(employees, assignments, workLogs);
}

export async function getEmployees(): Promise<Employee[]> {
  const supabase = await createClient();

  const employees = await collectById<Employee>((afterId) => {
    let query = supabase.from("employees").select("*").order("id", { ascending: true }).limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<Employee[], { merge: false }>();
  });
  return employees.sort((a, b) => a.nombre.localeCompare(b.nombre) || a.id.localeCompare(b.id));
}

export async function getEmployeeById(id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const tenantId = await getCurrentTenantId();
  if (!tenantId) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("employees")
    .select("id, tenant_id, nombre, apellidos, especialidad, estado, tipo_contrato, fecha_alta, telefono, email, direccion, pricing_model, hourly_rate, daily_rate, monthly_salary, fixed_rate, coste_hora")
    .eq("tenant_id", tenantId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load employee");
  return data as Pick<Employee, "id" | "tenant_id" | "nombre" | "apellidos" | "especialidad" | "estado" | "tipo_contrato" | "fecha_alta" | "telefono" | "email" | "direccion" | "pricing_model" | "hourly_rate" | "daily_rate" | "monthly_salary" | "fixed_rate" | "coste_hora"> | null;
}

function readEmployeeContact(formData: FormData) {
  return Object.fromEntries(employeeContactFields.map((field) => [field, formData.get(field) ?? undefined]));
}

function employeeContactPatch(data: Pick<z.output<typeof employeeFormSchema>, (typeof employeeContactFields)[number]>) {
  const patch: Partial<Pick<Employee, (typeof employeeContactFields)[number]>> = {};
  for (const field of employeeContactFields) {
    const value = data[field];
    if (value !== undefined) patch[field] = value;
  }
  return patch;
}

export async function createEmployeeAction(
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const getField = (name: string) =>
    String(formData.get(name) ?? "");

  const raw = {
    nombre: getField("nombre"),
    apellidos: getField("apellidos"),
    especialidad: getField("especialidad"),
    tipo_contrato: getField("tipo_contrato"),
    pricing_model: getField("pricing_model"),
    hourly_rate: getField("hourly_rate"),
    daily_rate: getField("daily_rate"),
    monthly_salary: getField("monthly_salary"),
    fixed_rate: getField("fixed_rate"),
    ...readEmployeeContact(formData),
  };

  const parsed = employeeFormSchema.safeParse(raw);
  if (!parsed.success) return invalidEmployeeForm(parsed.error.issues[0]);

  return writeEmployee("create", null, {
    nombre: parsed.data.nombre,
    apellidos: parsed.data.apellidos || null,
    especialidad: parsed.data.especialidad || null,
    tipo_contrato: parsed.data.tipo_contrato,
    ...getPricingValues(parsed.data.pricing_model, parsed.data),
    ...employeeContactPatch(parsed.data),
  }, "Error al crear el empleado");
}

export async function getEmployeeEditorData(id: string) {
  const tenantId = await getCurrentTenantId();
  if (!tenantId || !z.string().uuid().safeParse(id).success) return null;
  const subscription = await requireActiveSubscription();
  if (!subscription.allowed) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.from("employees")
    .select("id, nombre, apellidos, telefono, email, direccion, fecha_alta, especialidad, estado, tipo_contrato, pricing_model, hourly_rate, daily_rate, monthly_salary, fixed_rate, coste_hora")
    .eq("tenant_id", tenantId).eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load employee editor data", { cause: error });
  if (!data) return null;

  const employee = data as Pick<Employee, "id" | "nombre" | "apellidos" | "telefono" | "email" | "direccion" | "fecha_alta" | "especialidad" | "estado" | "tipo_contrato" | "pricing_model" | "hourly_rate" | "daily_rate" | "monthly_salary" | "fixed_rate" | "coste_hora">;
  const currentProjectCount = employee.estado === "activo"
    ? await getCurrentEmployeeProjectCount(tenantId, id)
    : null;
  return { ...employee, currentProjectCount };
}

export async function updateEmployeeAction(
  id: string,
  _prevState: EmployeeActionState,
  formData: FormData,
): Promise<EmployeeActionState> {
  const getField = (name: string) =>
    String(formData.get(name) ?? "");

  const raw = {
    nombre: getField("nombre"),
    apellidos: getField("apellidos"),
    especialidad: getField("especialidad"),
    tipo_contrato: getField("tipo_contrato"),
    pricing_model: getField("pricing_model"),
    hourly_rate: getField("hourly_rate"),
    daily_rate: getField("daily_rate"),
    monthly_salary: getField("monthly_salary"),
    fixed_rate: getField("fixed_rate"),
    ...readEmployeeContact(formData),
  };

  const parsed = employeeFormSchema.safeParse(raw);
  if (!parsed.success) return invalidEmployeeForm(parsed.error.issues[0]);

  return writeEmployee("edit", id, {
    nombre: parsed.data.nombre,
    apellidos: parsed.data.apellidos || null,
    especialidad: parsed.data.especialidad || null,
    tipo_contrato: parsed.data.tipo_contrato,
    ...getPricingValues(parsed.data.pricing_model, parsed.data),
    ...employeeContactPatch(parsed.data),
    // An explicit clear must also remove the fallback for legacy hourly rates.
    ...(parsed.data.pricing_model === "hourly" && parsed.data.hourly_rate === null && formData.has("hourly_rate")
      ? { coste_hora: null }
      : {}),
  }, "Error al actualizar el empleado");
}

function revalidateEmployeeDirectoryPaths(id: string, statusChanged: boolean) {
  revalidatePath("/empleados");
  revalidatePath(`/empleados/${id}`);
  revalidatePath("/obras/[id]", "page");
  if (statusChanged) revalidatePath("/dashboard");
}

export async function deactivateEmployeeAction(
  id: string,
): Promise<EmployeeActionState> {
  return writeEmployee("status", id, { estado: "inactivo" }, "Error al desactivar el empleado");
}

export async function reactivateEmployeeAction(
  id: string,
): Promise<EmployeeActionState> {
  return writeEmployee("status", id, { estado: "activo" }, "Error al reactivar el empleado");
}

export async function updateEmployeeStatusAction(
  employeeId: string,
  estado: EstadoEmpleado,
): Promise<EmployeeActionState> {
  const parsedStatus = z
    .enum(["activo", "vacaciones", "baja", "inactivo"])
    .safeParse(estado);

  if (!parsedStatus.success) {
    return {
      error: "El estado del empleado no es válido",
      success: false,
    };
  }

  return writeEmployee("status", employeeId, { estado: parsedStatus.data }, "Error al actualizar el estado del empleado");
}

type ProjectAssignmentRow = {
  id: string;
  created_at: string;
  employee: Pick<Employee, "id" | "nombre" | "apellidos" | "especialidad" | "estado"> | null;
};

export async function getProjectAssignments(tenantId: string, projectId: string) {
  const supabase = await createClient();
  const assignments = await collectById<ProjectAssignmentRow>((afterId) => {
    let query = supabase.from("employee_assignments")
      .select("id, created_at, employee:employees(id, nombre, apellidos, especialidad, estado)")
      .eq("tenant_id", tenantId)
      .eq("project_id", projectId)
      .eq("employee.tenant_id", tenantId)
      .order("id", { ascending: true })
      .limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<ProjectAssignmentRow[], { merge: false }>();
  });
  return assignments.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

// Eligibility for assignments depends on employment status, not on bookings in other projects.
export async function getAvailableEmployees(tenantId: string) {
  const supabase = await createClient();
  const employees = await collectById<Pick<Employee, "id" | "nombre" | "apellidos">>((afterId) => {
    let query = supabase.from("employees")
      .select("id, nombre, apellidos")
      .eq("tenant_id", tenantId)
      .eq("estado", "activo")
      .order("id", { ascending: true })
      .limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query;
  });
  return employees.sort((a, b) => a.nombre.localeCompare(b.nombre) || a.id.localeCompare(b.id));
}
