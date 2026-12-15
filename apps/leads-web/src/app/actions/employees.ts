"use server";

// ─────────────────────────────────────────────────────────────
// Imports
// ─────────────────────────────────────────────────────────────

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
import { requireEmployeeCapacity } from "@/lib/subscription/limits";

// ─────────────────────────────────────────────────────────────
// Tipos
// ─────────────────────────────────────────────────────────────

export interface EmployeeActionState {
  error: string | null;
  success: boolean;
}

// ─────────────────────────────────────────────────────────────
// Schemas
// ─────────────────────────────────────────────────────────────


// Estado inicial siempre "activo"
const optionalRateSchema = z
  .union([
    z.literal(""),
    z.coerce
      .number()
      .finite("El importe debe ser un número válido")
      .min(0, "El importe no puede ser negativo"),
  ])
  .transform((value) => (value === "" ? null : value));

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

const createEmployeeSchema = z.object({
  nombre: z.string().min(2, "El nombre es obligatorio"),
  apellidos: z.string().optional(),
  especialidad: z.string().optional(),
  tipo_contrato: z.enum([
    "empleado",
    "autonomo",
    "temporal",
    "subcontrata",
  ]),
  pricing_model: z.enum(["hourly", "daily", "monthly", "fixed"]),
  hourly_rate: optionalRateSchema,
  daily_rate: optionalRateSchema,
  monthly_salary: optionalRateSchema,
  fixed_rate: optionalRateSchema,
});


// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
//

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

// ─────────────────────────────────────────────────────────────
// Queries
// ─────────────────────────────────────────────────────────────

export async function getEmployees(): Promise<Employee[]> {
  const supabase = await createClient();

  const employees = await collectById<Employee>((afterId) => {
    let query = supabase.from("employees").select("*").order("id", { ascending: true }).limit(idPageSize);
    if (afterId) query = query.gt("id", afterId);
    return query.overrideTypes<Employee[], { merge: false }>();
  });
  return employees.sort((a, b) => a.nombre.localeCompare(b.nombre) || a.id.localeCompare(b.id));
}

export async function getEmployeeById(
  id: string,
): Promise<Employee | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("employees").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Could not load employee", { cause: error });
  return data as Employee | null;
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
  };

  const parsed = createEmployeeSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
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

  const employeeCapacity = await requireEmployeeCapacity();

  if (!employeeCapacity.allowed) {
    return {
      error:
        employeeCapacity.error ??
        "Has alcanzado el límite de empleados activos.",
      success: false,
    };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();

  const { error } = await admin
    .from("employees")
    .insert({
      tenant_id: tenantId,
      created_by: user!.id,

      nombre: parsed.data.nombre,
      apellidos: parsed.data.apellidos || null,
      especialidad: parsed.data.especialidad || null,
      tipo_contrato: parsed.data.tipo_contrato,
      ...getPricingValues(parsed.data.pricing_model, parsed.data),

      estado: "activo",
    });

  if (error) {
    return {
      error: "Error al crear el empleado",
      success: false,
    };
  }

  revalidatePath("/empleados");

  return {
    error: null,
    success: true,
  };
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
  };

  const parsed = createEmployeeSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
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

  const { error } = await admin
    .from("employees")
    .update({
      nombre: parsed.data.nombre,
      apellidos: parsed.data.apellidos || null,
      especialidad: parsed.data.especialidad || null,
      tipo_contrato: parsed.data.tipo_contrato,
      ...getPricingValues(parsed.data.pricing_model, parsed.data),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) {
    return {
      error: "Error al actualizar el empleado",
      success: false,
    };
  }

  revalidatePath("/empleados");
  revalidatePath(`/empleados/${id}`);

  return {
    error: null,
    success: true,
  };
}

export async function deactivateEmployeeAction(
  id: string,
): Promise<EmployeeActionState> {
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

  const { error } = await admin
    .from("employees")
    .update({
      estado: "inactivo",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) {
    return {
      error: "Error al desactivar el empleado",
      success: false,
    };
  }

  revalidatePath("/empleados");

  return {
    error: null,
    success: true,
  };
}

export async function reactivateEmployeeAction(
  id: string,
): Promise<EmployeeActionState> {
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

  const employeeCapacity = await requireEmployeeCapacity();

  if (!employeeCapacity.allowed) {
    return {
      error:
        employeeCapacity.error ??
        "Has alcanzado el límite de empleados activos.",
      success: false,
    };
  }

  const admin = createAdminClient();

  const { error } = await admin
    .from("employees")
    .update({
      estado: "activo",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  if (error) {
    return {
      error: "Error al reactivar el empleado",
      success: false,
    };
  }

  revalidatePath("/empleados");

  return {
    error: null,
    success: true,
  };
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

  if (parsedStatus.data === "activo") {
    const employeeCapacity = await requireEmployeeCapacity();

    if (!employeeCapacity.allowed) {
      return {
        error:
          employeeCapacity.error ??
          "Has alcanzado el límite de empleados activos.",
        success: false,
      };
    }
  }

  const admin = createAdminClient();

  const { error } = await admin
    .from("employees")
    .update({
      estado: parsedStatus.data,
      updated_at: new Date().toISOString(),
    })
    .eq("id", employeeId)
    .eq("tenant_id", tenantId);

  if (error) {
    return {
      error: "Error al actualizar el estado del empleado",
      success: false,
    };
  }

  revalidatePath("/empleados");
  revalidatePath(`/empleados/${employeeId}`);

  return {
    error: null,
    success: true,
  };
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
