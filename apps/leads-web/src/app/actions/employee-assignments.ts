"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  CLOSED_PROJECT_STATUSES,
  isProjectClosed,
} from "@/lib/constants/project-status";
import { requireActiveSubscription } from "@/lib/subscription/access";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { EmployeeAssignment, EmployeeAssignmentStatus } from "@/types";

export interface EmployeeAssignmentActionState {
  error: string | null;
  success: boolean;
}

const assignmentStatuses = [
  "planned",
  "active",
  "paused",
  "finished",
  "cancelled",
] as const;

const assignmentStatusSchema = z.enum(assignmentStatuses);

const allowedStatusTransitions: Record<
  EmployeeAssignmentStatus,
  EmployeeAssignmentStatus[]
> = {
  planned: ["active"],
  active: ["paused", "finished"],
  paused: ["active"],
  finished: [],
  cancelled: [],
};

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora no es válida");

const employeeAssignmentSchema = z
  .object({
    employee_id: z.string().uuid("El empleado no es válido"),
    project_id: z.string().uuid("La obra no es válida"),
    role: z.string().trim().min(1, "El rol es obligatorio"),
    status: z.enum(assignmentStatuses),
    start_date: z.string().date("La fecha de inicio no es válida"),
    end_date: z.string().date("La fecha de fin no es válida").or(z.literal("")),
    work_days: z
      .array(z.coerce.number().int().min(1).max(7))
      .min(1, "Selecciona al menos un día laborable"),
    default_start_time: timeSchema.or(z.literal("")),
    default_end_time: timeSchema.or(z.literal("")),
    default_break_minutes: z.coerce
      .number()
      .int("El descanso debe ser un número entero")
      .min(0, "El descanso no puede ser negativo"),
    hourly_rate_snapshot: z
      .string()
      .refine(
        (value) =>
          !value ||
          (Number.isFinite(Number(value)) && Number(value) >= 0),
        "La tarifa por hora no es válida",
      ),
    notes: z.string().optional(),
  })
  .refine(
    (data) => !data.end_date || data.end_date >= data.start_date,
    {
      message: "La fecha de fin no puede ser anterior a la fecha de inicio",
      path: ["end_date"],
    },
  )
  .refine(
    (data) =>
      (!data.default_start_time && !data.default_end_time) ||
      (Boolean(data.default_start_time) && Boolean(data.default_end_time)),
    {
      message: "Indica inicio y fin del horario habitual, o deja ambos vacíos",
      path: ["default_end_time"],
    },
  )
  .refine(
    (data) =>
      !data.default_start_time ||
      !data.default_end_time ||
      data.default_end_time > data.default_start_time,
    {
      message: "La hora de fin debe ser posterior a la hora de inicio",
      path: ["default_end_time"],
    },
  );

async function getMyTenantId(): Promise<string | null> {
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

  return data?.tenant_id ?? null;
}

const closedProjectMessage = "No se pueden crear ni activar asignaciones en una obra cerrada.";

function assignmentWriteError(code: string, fallback: string) {
  if (code === "P2001") return closedProjectMessage;
  if (code === "P2002") return "No se encontró la obra o el empleado de esta asignación.";
  if (code === "55P03") return "La obra se está actualizando. Vuelve a intentarlo.";
  return fallback;
}

async function getAssignmentProjectError(
  admin: ReturnType<typeof createAdminClient>,
  tenantId: string,
  projectId: string,
) {
  const { data: project, error } = await admin
    .from("projects")
    .select("status")
    .eq("tenant_id", tenantId)
    .eq("id", projectId)
    .single();

  if (error || !project) return "No se encontró la obra.";
  return isProjectClosed(project.status) ? closedProjectMessage : null;
}

function revalidateAssignmentPaths(employeeId: string, projectId: string) {
  revalidatePath("/empleados");
  revalidatePath(`/empleados/${employeeId}`);
  revalidatePath("/obras");
  revalidatePath(`/obras/${projectId}`);
}

export async function getEmployeeAssignments(
  tenantId: string,
  employeeId: string,
): Promise<EmployeeAssignment[]> {
  const supabase = await createClient();
  const assignments = await collectById<EmployeeAssignment>((afterId) => {
    let query = supabase.from("employee_assignments")
      .select("*, project:projects(name, status)")
      .eq("tenant_id", tenantId)
      .eq("employee_id", employeeId)
      .eq("project.tenant_id", tenantId)
      .order("id", { ascending: true })
      .limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<EmployeeAssignment[], { merge: false }>();
  });
  return assignments.sort((a, b) => b.start_date.localeCompare(a.start_date) || a.id.localeCompare(b.id));
}

export async function getEmployeeQuickActionOptions(employeeId: string, action: "assign" | "worklog") {
  const tenantId = await getMyTenantId();
  if (!tenantId || !z.string().uuid().safeParse(employeeId).success) {
    throw new Error("Could not resolve employee context");
  }
  const subscription = await requireActiveSubscription();
  if (!subscription.allowed) return { error: subscription.error ?? "Suscripción no activa." } as const;

  const supabase = await createClient();
  const { data: employee, error } = await supabase.from("employees").select("id")
    .eq("tenant_id", tenantId).eq("id", employeeId).maybeSingle();
  if (error) throw new Error("Could not load employee", { cause: error });
  if (!employee) return { error: "No se encontró el empleado o no tienes acceso." } as const;

  if (action === "assign") {
    return { action, projects: await getProjectsForSelect(tenantId) } as const;
  }
  if (action !== "worklog") throw new Error("Invalid employee quick action");

  const assignments = await collectById<EmployeeAssignment>((afterId) => {
    let query = supabase.from("employee_assignments")
      .select("*, project:projects!inner(name, status)")
      .eq("tenant_id", tenantId).eq("employee_id", employeeId).eq("status", "active")
      .eq("project.tenant_id", tenantId)
      .not("project.status", "in", `(${CLOSED_PROJECT_STATUSES.join(",")})`)
      .order("id", { ascending: true }).limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<EmployeeAssignment[], { merge: false }>();
  });
  return { action, assignments: assignments.sort((a, b) => b.start_date.localeCompare(a.start_date) || a.id.localeCompare(b.id)) } as const;
}

export async function getCurrentEmployeeProjectCount(
  tenantId: string,
  employeeId: string,
): Promise<number | null> {
  const supabase = await createClient();
  try {
    const assignments = await collectById<{ id: string; project_id: string }>((afterId) => {
      let query = supabase.from("employee_assignments")
        .select("id, project_id")
        .eq("tenant_id", tenantId)
        .eq("employee_id", employeeId)
        .in("status", ["active", "paused"])
        .order("id", { ascending: true })
        .limit(idPageSize);
      if (afterId) query = query.gt("id", afterId);
      return query;
    });
    return new Set(assignments.map(({ project_id }) => project_id)).size;
  } catch (error) {
    console.error("Could not load complete current employee assignments", error);
    return null;
  }
}

export async function getProjectsForSelect(tenantId: string): Promise<Array<{ id: string; name: string }>> {
  const supabase = await createClient();
  const projects = await collectById<{ id: string; name: string }>((afterId) => {
    let query = supabase.from("projects")
      .select("id, name")
      .eq("tenant_id", tenantId)
      .not("status", "in", `(${CLOSED_PROJECT_STATUSES.join(",")})`)
      .order("id", { ascending: true })
      .limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query;
  });
  return projects.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export async function getAssignmentById(
  id: string,
): Promise<EmployeeAssignment | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employee_assignments")
    .select("*, project:projects(name, status)")
    .eq("id", id)
    .single();

  if (error || !data) return null;

  return data as EmployeeAssignment;
}

export async function createEmployeeAssignmentAction(
  _prevState: EmployeeAssignmentActionState,
  formData: FormData,
): Promise<EmployeeAssignmentActionState> {
  const getField = (name: string) => String(formData.get(name) ?? "");
  const parsed = employeeAssignmentSchema.safeParse({
    employee_id: getField("employee_id"),
    project_id: getField("project_id"),
    role: getField("role"),
    status: getField("status") || "planned",
    start_date: getField("start_date"),
    end_date: getField("end_date"),
    work_days: formData.getAll("work_days"),
    default_start_time: getField("default_start_time"),
    default_end_time: getField("default_end_time"),
    default_break_minutes: getField("default_break_minutes") || "0",
    hourly_rate_snapshot: getField("hourly_rate_snapshot"),
    notes: getField("notes"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message, success: false };
  }
  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return { error: "No se encontró el negocio asociado", success: false };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }

  const admin = createAdminClient();
  const [projectError, employee] = await Promise.all([
    getAssignmentProjectError(admin, tenantId, parsed.data.project_id),
    admin.from("employees").select("id")
      .eq("tenant_id", tenantId)
      .eq("id", parsed.data.employee_id)
      .single(),
  ]);
  if (projectError) return { error: projectError, success: false };
  if (employee.error || !employee.data) {
    return { error: "No se encontró el empleado.", success: false };
  }

  const endDate = parsed.data.end_date || null;
  const defaultStartTime = parsed.data.default_start_time || null;
  const defaultEndTime = parsed.data.default_end_time || null;

  const occupiesAssignment =
    parsed.data.status === "planned" ||
    parsed.data.status === "active" ||
    parsed.data.status === "paused";

  if (occupiesAssignment) {
    const { data, error } = await admin
      .from("employee_assignments")
      .select("start_date, end_date")
      .eq("tenant_id", tenantId)
      .eq("employee_id", parsed.data.employee_id)
      .eq("project_id", parsed.data.project_id)
      .in("status", ["planned", "active", "paused"]);

    if (error) {
      return {
        error: "Error al comprobar las asignaciones existentes",
        success: false,
      };
    }

    const existingAssignments =
      (data as Pick<
        EmployeeAssignment,
        "start_date" | "end_date"
      >[] | null) ?? [];

    const assignmentEndDate = endDate ?? "9999-12-31";

    const hasOverlap = existingAssignments.some(
      (assignment) =>
        assignment.start_date <= assignmentEndDate &&
        (assignment.end_date === null ||
          assignment.end_date >= parsed.data.start_date),
    );

    if (hasOverlap) {
      return {
        error:
          "El empleado ya tiene una asignación en esta obra durante ese periodo",
        success: false,
      };
    }
  }

  const { error } = await admin.from("employee_assignments").insert({
    tenant_id: tenantId,
    employee_id: parsed.data.employee_id,
    project_id: parsed.data.project_id,
    role: parsed.data.role,
    status: parsed.data.status,
    start_date: parsed.data.start_date,
    end_date: endDate,
    work_days: parsed.data.work_days,
    default_start_time: defaultStartTime,
    default_end_time: defaultEndTime,
    default_break_minutes: parsed.data.default_break_minutes,
    hourly_rate_snapshot: parsed.data.hourly_rate_snapshot
      ? Number(parsed.data.hourly_rate_snapshot)
      : null,
    notes: parsed.data.notes || null,
  });

  if (error) {
    return { error: assignmentWriteError(error.code, "Error al crear la asignación"), success: false };
  }

  revalidateAssignmentPaths(parsed.data.employee_id, parsed.data.project_id);

  return { error: null, success: true };
}

export async function updateEmployeeAssignmentStatusAction(
  id: string,
  status: EmployeeAssignmentStatus,
): Promise<EmployeeAssignmentActionState> {
  const parsedStatus = assignmentStatusSchema.safeParse(status);

  if (!parsedStatus.success) {
    return { error: "El estado de asignación no es válido", success: false };
  }

  const tenantId = await getMyTenantId();

  if (!tenantId) {
    return { error: "No se encontró el negocio asociado", success: false };
  }

  const subscription = await requireActiveSubscription();

  if (!subscription.allowed) {
    return {
      error: subscription.error,
      success: false,
    };
  }

  const admin = createAdminClient();
  const { data, error: assignmentError } = await admin
    .from("employee_assignments")
    .select("employee_id, project_id, status")
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .single();

  if (assignmentError || !data) {
    return { error: "No se encontró la asignación", success: false };
  }

  const assignment = data as Pick<EmployeeAssignment, "employee_id" | "project_id" | "status">;

  if (!allowedStatusTransitions[assignment.status].includes(parsedStatus.data)) {
    return { error: "La transición de estado no es válida", success: false };
  }

  if (parsedStatus.data === "active" || parsedStatus.data === "paused") {
    const projectError = await getAssignmentProjectError(admin, tenantId, assignment.project_id);
    if (projectError) return { error: projectError, success: false };
  }

  const { data: updatedAssignment, error } = await admin
    .from("employee_assignments")
    .update({
      status: parsedStatus.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId)
    .eq("status", assignment.status)
    .select("id")
    .maybeSingle();

  if (error) {
    return { error: assignmentWriteError(error.code, "Error al actualizar la asignación"), success: false };
  }
  if (!updatedAssignment) {
    return { error: "La asignación cambió de estado. Actualiza la página.", success: false };
  }

  revalidateAssignmentPaths(assignment.employee_id, assignment.project_id);

  return { error: null, success: true };
}
