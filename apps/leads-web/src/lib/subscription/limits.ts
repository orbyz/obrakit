import { createClient } from "@/lib/supabase/server";
import { getCurrentPlan } from "@/lib/subscription/access";
import { getCurrentTenantId } from "@/lib/tenant/context";

export interface PlanLimits {
  activeProjects: number | null;

}

const PLAN_LIMITS: Record<string, PlanLimits> = {
  evaluation: {
    activeProjects: null,
  },
  free: {
    activeProjects: null,
  },
  starter: {
    activeProjects: 3,

  },
  pro: {
    activeProjects: 10,

  },
};

export function getPlanLimits(planSlug: string): PlanLimits | undefined {
  return Object.hasOwn(PLAN_LIMITS, planSlug) ? PLAN_LIMITS[planSlug] : undefined;
}

export async function getCurrentPlanLimits(): Promise<PlanLimits> {
  const plan = await getCurrentPlan();
  return (plan && getPlanLimits(plan.slug)) || { activeProjects: 0 };
}

export async function getActiveProjectsCount(): Promise<number> {
  const tenantId = await getCurrentTenantId();

  if (!tenantId) {
    return 0;
  }

  const supabase = await createClient();

  const { count, error } = await supabase
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenantId)
    .in("status", ["draft", "planned", "in_progress", "paused"]);

  if (error) {
    throw new Error("No se pudo comprobar el límite de obras activas.");
  }

  return count ?? 0;
}

export async function requireProjectCapacity() {
  const limits = await getCurrentPlanLimits();

  if (limits.activeProjects === null) {
    return {
      allowed: true,
      error: null,
    };
  }

  const activeProjects = await getActiveProjectsCount();

  if (activeProjects < limits.activeProjects) {
    return {
      allowed: true,
      error: null,
    };
  }

  return {
    allowed: false,
    error: `Has alcanzado el límite de ${limits.activeProjects} obras activas de tu plan.`,
  };
}
