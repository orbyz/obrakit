"use server";

import { cache } from "react";
import { collectById, idPageSize } from "@/lib/supabase/read-by-id";
import { createClient } from "@/lib/supabase/server";

import { getProjects } from "./projects";
import { getProjectDashboard } from "./project-dashboard";

export interface RentabilidadPorTipo {
  tipo: string;
  cerrados: number;
  facturado: number;
  gastado: number;
  margen: number;
}

export interface ResumenGeneral {
  totalFacturado: number;
  totalGastado: number;
  margenNeto: number;
  leadsCerrados: number;
  tasaCierreGlobal: number;
  obrasConCostesIncompletos: number;
}

export interface RentabilidadPorObra {
  id: string;
  nombre: string;
  facturado: number;
  gastado: number;
  margen: number;
  margenPorcentaje: number;
  hasUncalculatedLaborCost: boolean;
}

interface ProjectProfitabilityContext {
  id: string;
  name: string;
  tenantId: string;
  leadId: string | null;
  revenue: number;
  totalCost: number;
  grossProfit: number;
  margin: number;
  hasUncalculatedLaborCost: boolean;
}

const getProjectsForProfitability = cache(getProjects);

const getCompletedProjects = cache(async () => {
  const projects = await getProjectsForProfitability();

  const completedProjects = projects.filter(
    (project) => project.status === "completed",
  );

  const dashboards = await Promise.all(
    completedProjects.map((project) =>
      getProjectDashboard(project.id),
    ),
  );

  return completedProjects
    .map((project, index) => {
      const dashboard = dashboards[index];

      if (!dashboard) {
        return null;
      }

      return {
        id: project.id,
        name: project.name,
        tenantId: project.tenant_id,
        leadId: project.lead_id,
        revenue: dashboard.profitability.revenue,
        totalCost: dashboard.profitability.totalCost,
        grossProfit: dashboard.profitability.grossProfit,
        margin: dashboard.profitability.margin,
        hasUncalculatedLaborCost:
          dashboard.profitability.hasUncalculatedLaborCost,
      } satisfies ProjectProfitabilityContext;
    })
    .filter(
      (project): project is ProjectProfitabilityContext =>
        project !== null,
    );
});

// ── Resumen general ────────────────────────────────────────────────

export async function getResumenGeneral(): Promise<ResumenGeneral> {
  const [projects, allProjects] = await Promise.all([
    getCompletedProjects(),
    getProjectsForProfitability(),
  ]);

  const totalFacturado = projects.reduce(
    (total, project) => total + project.revenue,
    0,
  );

  const totalGastado = projects.reduce(
    (total, project) => total + project.totalCost,
    0,
  );

  const margenNeto = projects.reduce(
    (total, project) => total + project.grossProfit,
    0,
  );

  const obrasConCostesIncompletos = projects.filter(
    (project) => project.hasUncalculatedLaborCost,
  ).length;

  return {
    totalFacturado,
    totalGastado,
    margenNeto,
    leadsCerrados: projects.length,
    tasaCierreGlobal:
      allProjects.length > 0
        ? Math.round((projects.length / allProjects.length) * 100)
        : 0,
    obrasConCostesIncompletos,
  };
}

// ── Rentabilidad por tipo de obra ──────────────────────────────────

async function getLeadTypesByTenant(projects: readonly ProjectProfitabilityContext[]) {
  const idsByTenant = new Map<string, Set<string>>();
  for (const { tenantId, leadId } of projects) {
    if (!leadId) continue;
    const ids = idsByTenant.get(tenantId) ?? new Set<string>();
    ids.add(leadId);
    idsByTenant.set(tenantId, ids);
  }

  const typesByTenant = new Map<string, Map<string, string>>();
  if (idsByTenant.size === 0) return typesByTenant;

  const supabase = await createClient();
  // Bound the URL length independently of PostgREST's response row cap.
  const maxLeadIdsPerQuery = 100;
  for (const [tenantId, ids] of idsByTenant) {
    const orderedIds = [...ids].sort();
    const types = new Map<string, string>();
    for (let offset = 0; offset < orderedIds.length; offset += maxLeadIdsPerQuery) {
      const chunk = orderedIds.slice(offset, offset + maxLeadIdsPerQuery);
      try {
        const leads = await collectById<{ id: string; tipo_obra: string | null }>((afterId) => {
          let query = supabase.from("leads")
            .select("id, tipo_obra")
            .eq("tenant_id", tenantId)
            .in("id", chunk)
            .order("id", { ascending: true })
            .limit(idPageSize);
          if (afterId !== undefined) query = query.gt("id", afterId);
          return query;
        });
        for (const lead of leads) types.set(lead.id, lead.tipo_obra ?? "otro");
      } catch (error) {
        throw new Error("Could not load lead types for project profitability", { cause: error });
      }
    }
    typesByTenant.set(tenantId, types);
  }
  return typesByTenant;
}

export async function getRentabilidadPorTipo(): Promise<
  RentabilidadPorTipo[]
> {
  const projects = await getCompletedProjects();

  if (projects.length === 0) {
    return [];
  }

  const leadTypes = await getLeadTypesByTenant(projects);

  const tipoMap: Record<
    string,
    {
      cerrados: number;
      facturado: number;
      gastado: number;
    }
  > = {};

  for (const project of projects) {
    const tipo = project.leadId
      ? leadTypes.get(project.tenantId)?.get(project.leadId) ?? "otro"
      : "otro";

    if (!tipoMap[tipo]) {
      tipoMap[tipo] = {
        cerrados: 0,
        facturado: 0,
        gastado: 0,
      };
    }

    tipoMap[tipo].cerrados += 1;
    tipoMap[tipo].facturado += project.revenue;
    tipoMap[tipo].gastado += project.totalCost;
  }

  return Object.entries(tipoMap)
    .map(([tipo, data]) => ({
      tipo,
      cerrados: data.cerrados,
      facturado: data.facturado,
      gastado: data.gastado,
      margen: data.facturado - data.gastado,
    }))
    .sort((a, b) => b.margen - a.margen);
}

// ── Rentabilidad por obra ──────────────────────────────────────────

export async function getRentabilidadPorObra(): Promise<
  RentabilidadPorObra[]
> {
  const projects = await getCompletedProjects();

  return projects
    .map((project) => ({
      id: project.id,
      nombre: project.name,
      facturado: project.revenue,
      gastado: project.totalCost,
      margen: project.grossProfit,
      margenPorcentaje: project.margin,
      hasUncalculatedLaborCost: project.hasUncalculatedLaborCost,
    }))
    .sort((a, b) => b.margen - a.margen);
}
